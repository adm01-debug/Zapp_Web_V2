// IA-054 — a cota diária da guarda conta AÇÕES, só com campos do servidor.
//
// Regra: contagem EXATA no servidor (HEAD + Prefer count=exact, sem baixar
// linhas — não depende de max_rows) das linhas do usuário no dia que (a) tiveram
// chamada ao provedor (exclui denied/skipped/rate_limited/budget_denied/
// circuit_open) e (b) não são retry da fila (attempt > 1). `request_id` vem do
// header do cliente e NÃO agrupa: repetir o mesmo uuid não pode zerar a cota.
//
// Estes testes rodam a guarda REAL contra um PostgREST falso (`globalThis.fetch`
// stubado) que APLICA os filtros da URL a um conjunto de linhas em memória e
// responde a contagem no Content-Range — se a guarda esquecer um filtro, a
// contagem sai errada e o teste falha.
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read \
//   supabase/functions/_shared/__tests__/ai-guards-quota-por-acao.test.ts

import { assert, assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { enforceAiGuards } from "../ai-guards.ts";

type Linha = { status: string; request_id: string | null; attempt: number | null };

const USER = "11111111-1111-4111-8111-111111111111";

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

/** Avalia os filtros PostgREST que a guarda usa sobre uma linha. */
function passaNosFiltros(params: URLSearchParams, linha: Linha): boolean {
  for (const [col, filtro] of params.entries()) {
    if (col === "select") continue;
    if (col === "user_id" || col === "function_name" || col === "created_at") continue; // todas do usuário/dia
    if (col === "status") {
      const m = /^not\.in\.\((.*)\)$/.exec(filtro);
      if (!m) throw new Error(`filtro de status inesperado: ${filtro}`);
      if (m[1].split(",").includes(linha.status)) return false;
      continue;
    }
    if (col === "or") {
      const m = /^\((.*)\)$/.exec(filtro);
      if (!m) throw new Error(`or inesperado: ${filtro}`);
      const algum = m[1].split(",").some((cond) => {
        const [c, op, v] = cond.split(".");
        if (c !== "attempt") throw new Error(`or em coluna inesperada: ${cond}`);
        if (op === "is" && v === "null") return linha.attempt === null;
        if (op === "lte") return linha.attempt !== null && linha.attempt <= Number(v);
        throw new Error(`operador inesperado: ${cond}`);
      });
      if (!algum) return false;
      continue;
    }
    throw new Error(`filtro não suportado pelo stub (guarda mudou?): ${col}=${filtro}`);
  }
  return true;
}

type Captura = { url: string; method: string; prefer: string | null };

/** PostgREST falso: flag LIGADA, contador compartilhado em 0, cota contada sobre `linhas`. */
function stubFetch(linhas: Linha[] | "erro"): { capturas: Captura[]; restaurar: () => void } {
  const capturas: Captura[] = [];
  const original = globalThis.fetch;
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const method = (input instanceof Request ? input.method : init?.method) ?? "GET";
    const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
    if (url.includes("/rest/v1/feature_flags")) return Promise.resolve(json(null));
    if (url.includes("/rpc/ai_rate_limit_hit")) return Promise.resolve(json(0));
    if (url.includes("/rest/v1/ai_usage_logs")) {
      capturas.push({ url, method, prefer: headers.get("prefer") });
      if (linhas === "erro") {
        return Promise.resolve(
          new Response(JSON.stringify({ code: "PGRST000", message: "indisponivel" }), {
            status: 503,
            headers: { "content-type": "application/json" },
          }),
        );
      }
      const params = new URL(url).searchParams;
      const total = linhas.filter((l) => passaNosFiltros(params, l)).length;
      return Promise.resolve(new Response(null, { status: 200, headers: { "content-range": `*/${total}` } }));
    }
    return Promise.resolve(json([]));
  }) as typeof fetch;
  return { capturas, restaurar: () => { globalThis.fetch = original; } };
}

const req = () => new Request("https://exemplo.test/functions/v1/ai-proxy", { method: "POST" });

async function comCota(linhas: Linha[] | "erro", dailyQuota: number) {
  const restaurarEnv = stubEnv();
  const stub = stubFetch(linhas);
  try {
    const res = await enforceAiGuards({ functionName: "ai-proxy", userId: USER, req: req(), perUserPerMinute: 1000, dailyQuota });
    return { res, capturas: stub.capturas };
  } finally {
    stub.restaurar();
    restaurarEnv();
  }
}

const vezes = (n: number, l: Linha) => Array.from({ length: n }, () => ({ ...l }));

Deno.test("IA-054 guarda: mesmo request_id em chamadas distintas conta N ações (header do cliente não agrupa)", async () => {
  const { res } = await comCota(vezes(3, { status: "success", request_id: "r-repetido", attempt: null }), 3);
  assert(res instanceof Response, "3 chamadas com o mesmo uuid têm de consumir 3 da cota");
  assertEquals(res!.status, 429);
  assertStringIncludes(await res!.text(), "Cota diária de IA excedida (3/dia)");
});

Deno.test("IA-054 guarda: retry da fila (attempt > 1) não consome cota", async () => {
  const { res } = await comCota([
    { status: "error", request_id: null, attempt: 1 },
    { status: "error", request_id: null, attempt: 2 },
    { status: "success", request_id: null, attempt: 3 },
  ], 2);
  assertEquals(res, null, "1 ação com 2 retries = 1 da cota");
});

Deno.test("IA-054 guarda: status sem chamada ao provedor não consomem cota", async () => {
  const negadas = ["denied", "skipped", "rate_limited", "budget_denied", "circuit_open"].map(
    (status) => ({ status, request_id: null, attempt: null }),
  );
  const { res } = await comCota([...negadas, { status: "success", request_id: null, attempt: null }], 2);
  assertEquals(res, null, "só a linha success conta: 1 < 2");
  const { res: estourou } = await comCota([
    ...negadas,
    { status: "error", request_id: null, attempt: null },
    { status: "request_error", request_id: null, attempt: 1 },
  ], 2);
  assertEquals(estourou?.status, 429, "error e request_error chamaram o provedor: contam");
});

Deno.test("IA-054 guarda: contagem exata via HEAD, sem ler linhas (não depende de max_rows)", async () => {
  // 2000 ações > max_rows padrão (1000): a contagem tem de vir do servidor.
  const { res, capturas } = await comCota(vezes(2000, { status: "success", request_id: null, attempt: null }), 1500);
  assertEquals(res?.status, 429);
  assertEquals(capturas.length, 1);
  assertEquals(capturas[0].method, "HEAD");
  assertStringIncludes(capturas[0].prefer ?? "", "count=exact");
  const url = decodeURIComponent(capturas[0].url);
  assertStringIncludes(url, "select=id");
  assert(!url.includes("limit="), "nenhuma leitura limitada por linhas");
  assert(!url.includes("request_id"), "request_id (do cliente) não entra na conta");
  assertStringIncludes(url, "status=not.in.(denied,skipped,rate_limited,budget_denied,circuit_open)");
  assertStringIncludes(url, "or=(attempt.is.null,attempt.lte.1)");
});

Deno.test("REV-RL guarda: erro na consulta da cota FECHA (503), não libera a chamada", async () => {
  const { res } = await comCota("erro", 1);
  assert(res instanceof Response, "sem leitura da cota não se libera chamada paga");
  assertEquals(res!.status, 503);
  assertStringIncludes(await res!.text(), "Internal server error");
});

Deno.test("REV-RL guarda: contador compartilhado indisponível FECHA (503), não cai no pré-filtro", async () => {
  const original = globalThis.fetch;
  const restaurarEnv = stubEnv();
  globalThis.fetch = ((input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/rest/v1/feature_flags")) {
      return Promise.resolve(new Response("null", { status: 200, headers: { "content-type": "application/json" } }));
    }
    if (url.includes("/rpc/ai_rate_limit_hit")) {
      return Promise.resolve(
        new Response(JSON.stringify({ code: "PGRST000", message: "indisponivel" }), {
          status: 503,
          headers: { "content-type": "application/json" },
        }),
      );
    }
    return Promise.resolve(new Response(null, { status: 200, headers: { "content-range": "*/0" } }));
  }) as typeof fetch;
  try {
    const res = await enforceAiGuards({ functionName: "ai-proxy", userId: USER, req: req(), perUserPerMinute: 1000 });
    assert(res instanceof Response, "sem contador compartilhado não se libera tráfego ilimitado ao provedor");
    assertEquals(res!.status, 503);
    assertStringIncludes(await res!.text(), "Internal server error");
  } finally {
    globalThis.fetch = original;
    restaurarEnv();
  }
});
