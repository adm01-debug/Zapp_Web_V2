// IA-054 — a cota diária da guarda conta AÇÕES, não linhas de log.
//
// Defeito: `enforceAiGuards` contava LINHAS de `ai_usage_logs` (HEAD com
// count=exact). Tentativa, retry e fallback do mesmo `request_id` queimavam
// várias unidades da cota por um único clique.
//
// Estes testes rodam a guarda REAL contra um PostgREST falso (`globalThis.fetch`
// stubado, mesmo padrão de `ai-conversation-analysis/limite-por-usuario.test.ts`)
// e provam:
//   (a) 4 linhas de 2 ações com cota 2 → 429;
//   (b) 4 linhas da MESMA ação com cota 2 → passa;
//   (c) a consulta exclui no servidor os status sem chamada ao provedor;
//   (d) erro na consulta mantém o fail-open (decisão pendente da IA-054);
//   (e) janela truncada no limite de leitura → tratada como estourada.
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read \
//   supabase/functions/_shared/__tests__/ai-guards-quota-por-acao.test.ts

import { assert, assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { enforceAiGuards } from "../ai-guards.ts";

type Linha = { id: string; status: string; request_id: string | null; job_id: string | null };

function stubEnv(): () => void {
  const prevUrl = Deno.env.get("SUPABASE_URL");
  const prevKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  Deno.env.set("SUPABASE_URL", "https://projeto-teste.supabase.co");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-role-key-de-teste");
  return () => {
    if (prevUrl === undefined) Deno.env.delete("SUPABASE_URL");
    else Deno.env.set("SUPABASE_URL", prevUrl);
    if (prevKey === undefined) Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
    else Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", prevKey);
  };
}

/** PostgREST falso: flag LIGADA, contador compartilhado em 0, cota responde `uso`. */
function stubFetch(uso: Response | (() => Response)): { urls: string[]; restaurar: () => void } {
  const urls: string[] = [];
  const original = globalThis.fetch;
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    urls.push(url);
    if (url.includes("/rest/v1/feature_flags")) return Promise.resolve(json(null));
    if (url.includes("/rpc/ai_rate_limit_hit")) return Promise.resolve(json(0));
    if (url.includes("/rest/v1/ai_usage_logs")) {
      return Promise.resolve(typeof uso === "function" ? uso() : uso.clone());
    }
    return Promise.resolve(json([]));
  }) as typeof fetch;
  return { urls, restaurar: () => { globalThis.fetch = original; } };
}

const linhas = (body: Linha[]) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

const req = () => new Request("https://exemplo.test/functions/v1/ai-proxy", { method: "POST" });

async function guarda(userId: string, dailyQuota: number) {
  return await enforceAiGuards({ functionName: "ai-proxy", userId, req: req(), perUserPerMinute: 1000, dailyQuota });
}

Deno.test("IA-054 guarda: 4 linhas de 2 ações com cota 2 → 429", async () => {
  const restaurarEnv = stubEnv();
  const stub = stubFetch(linhas([
    { id: "1", status: "error", request_id: "r-a", job_id: null },
    { id: "2", status: "fallback", request_id: "r-a", job_id: null },
    { id: "3", status: "error", request_id: "r-b", job_id: null },
    { id: "4", status: "success", request_id: "r-b", job_id: null },
  ]));
  try {
    const res = await guarda("11111111-1111-4111-8111-111111111111", 2);
    assert(res instanceof Response, "2 ações com cota 2 têm de bloquear");
    assertEquals(res!.status, 429);
    assertStringIncludes(await res!.text(), "Cota diária de IA excedida (2/dia)");
  } finally {
    stub.restaurar();
    restaurarEnv();
  }
});

Deno.test("IA-054 guarda: 4 linhas da MESMA ação com cota 2 → passa (retry não queima cota)", async () => {
  const restaurarEnv = stubEnv();
  const stub = stubFetch(linhas([
    { id: "1", status: "error", request_id: "r-x", job_id: null },
    { id: "2", status: "error", request_id: "r-x", job_id: null },
    { id: "3", status: "error", request_id: "r-x", job_id: null },
    { id: "4", status: "fallback", request_id: "r-x", job_id: null },
  ]));
  try {
    const res = await guarda("22222222-2222-4222-8222-222222222222", 2);
    assertEquals(res, null, "uma ação só consome 1 da cota, por mais tentativas que tenha");
  } finally {
    stub.restaurar();
    restaurarEnv();
  }
});

Deno.test("IA-054 guarda: consulta lê linhas e exclui no servidor os status sem chamada", async () => {
  const restaurarEnv = stubEnv();
  const stub = stubFetch(linhas([]));
  try {
    assertEquals(await guarda("33333333-3333-4333-8333-333333333333", 2), null);
    const url = decodeURIComponent(stub.urls.find((u) => u.includes("/rest/v1/ai_usage_logs")) ?? "");
    assertStringIncludes(url, "select=id,status,request_id,job_id");
    assertStringIncludes(url, "status=not.in.(denied,skipped,rate_limited,budget_denied,circuit_open)");
    assertStringIncludes(url, "limit=10", "limite de leitura = cota × 5");
  } finally {
    stub.restaurar();
    restaurarEnv();
  }
});

Deno.test("IA-054 guarda: erro na consulta mantém fail-open (decisão pendente)", async () => {
  const restaurarEnv = stubEnv();
  const stub = stubFetch(() =>
    new Response(JSON.stringify({ code: "PGRST000", message: "indisponivel" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    })
  );
  try {
    assertEquals(await guarda("44444444-4444-4444-8444-444444444444", 1), null);
  } finally {
    stub.restaurar();
    restaurarEnv();
  }
});

Deno.test("IA-054 guarda: janela truncada no limite de leitura é tratada como estourada", async () => {
  const restaurarEnv = stubEnv();
  // cota 2 → limite de leitura 10: 10 linhas de UMA ação contam 1, mas a
  // leitura bateu o teto e o resto da janela é desconhecido.
  const dez = Array.from({ length: 10 }, (_, i) => ({
    id: String(i),
    status: "error",
    request_id: "r-loop",
    job_id: null,
  }));
  const stub = stubFetch(linhas(dez));
  try {
    const res = await guarda("55555555-5555-4555-8555-555555555555", 2);
    assert(res instanceof Response, "sem como contar o resto da janela, bloqueia (conservador)");
    assertEquals(res!.status, 429);
  } finally {
    stub.restaurar();
    restaurarEnv();
  }
});
