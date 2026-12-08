// t_883f4fbd — a prova de orçamento/rate limit (scripts/qa/prova-orcamento-rate-limit.sh)
// correlaciona o consumo ao run mandando `x-ai-request-id: <uuid>` em cada chamada e
// lendo `ai_usage_logs` com `request_id=eq.<uuid>`. O defeito: este handler chamava
// `generateWithRouting` SEM `requestId`, então a linha saía com request_id NULL e a
// leitura correlacionada devolvia 0 linhas ("consumo nao registrado").
//
// Estes testes chamam o handler REAL (`handleClassifyAudioMeme`) com um Request real.
// A rede é substituída na fronteira (`globalThis.fetch`), então autenticação
// (`/auth/v1/user`), guardas (`ai_rate_limit_hit` + count de ai_usage_logs), roteador
// (`ai_providers`), circuito (ledger), reserva/liquidação de orçamento (RPCs),
// provedor e o insert em `ai_usage_logs` rodam pelo código de produção — o que se
// observa é a linha exata que o PostgREST receberia, não um mock do registrador.
//
// Run: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read \
//   --allow-net=127.0.0.1 supabase/functions/classify-audio-meme/index.test.ts

import { assert, assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { setAiHostResolverForContracts } from "../_shared/ai-provider-egress.ts";

// IA-016 — o adaptador do provedor sai por `validatedAiFetch`, que resolve o DNS do
// endpoint (anti-rebinding). Este contrato roda com `--allow-net=127.0.0.1` (sem DNS
// público) e o endpoint do provedor aqui é dublado, então a resolução é FIXADA num IP
// público. A política de egress continua aplicada: o endereço ainda passa por
// `isBlockedIpAddress`; só a consulta DNS deixa de depender da rede do CI.
setAiHostResolverForContracts(() => Promise.resolve(["93.184.216.34"] as const));

type Handler = (req: Request) => Promise<Response>;

// O index exporta o handler, mas registra `Deno.serve` no nível do módulo (os
// contratos vitest capturam o handler assim). Um import estático abriria a porta
// do servidor; aqui `Deno.serve` é trocado por um dublê ANTES do import e o
// handler REAL registrado é o que os testes chamam.
const DenoMutavel = Deno as unknown as { serve: (h: Handler) => unknown };
let handlerRegistrado: Handler | null = null;

async function handleClassifyAudioMeme(req: Request): Promise<Response> {
  if (!handlerRegistrado) {
    const original = DenoMutavel.serve;
    DenoMutavel.serve = (h) => {
      handlerRegistrado = h;
    };
    try {
      await import("./index.ts");
    } finally {
      DenoMutavel.serve = original;
    }
    if (!handlerRegistrado) {
      throw new Error("index.ts nao registrou handler via Deno.serve — o bootstrap mudou?");
    }
  }
  return handlerRegistrado(req);
}

const FUNCTION_NAME = "classify-audio-meme";
const RUN_ID = "9f4c1e2a-1b3d-4c5e-8a7b-0d1e2f3a4b5c";
const USER_ID = "11111111-2222-4333-8444-555555555555";
const PROVIDER_ID = "926d3eec-3324-47a8-872f-fd369bd187ac";
const SECRET_NAME = "OPENAI_API_KEY";
const PROVIDER_ENDPOINT = "https://api.openai.com/v1/chat/completions";

/** Linha de `ai_providers` que resolve 'tagging' (texto) pelo caminho de finalidade. */
const PROVIDER_ROW = {
  id: PROVIDER_ID,
  name: "Provedor de Teste",
  provider_type: "openai_compatible",
  api_endpoint: PROVIDER_ENDPOINT,
  api_key_secret_name: SECRET_NAME,
  model: "modelo-de-teste",
  system_prompt: null,
  config: {},
  is_active: true,
  is_default: true,
  use_for: ["tagging"],
};

const RESPOSTA_PROVEDOR = {
  choices: [{ message: { content: "risada" } }],
  usage: { prompt_tokens: 12, completion_tokens: 3 },
  model: "modelo-de-teste",
};

type Captura = { metodo: string; url: string; corpo: unknown };

/** IA-025: o que o provedor responde em `content` (cada teste pode trocar). */
let conteudoDoProvedor: string = "risada";

/** Fixa as credenciais do ambiente (sem rede real) e devolve o restaurador. */
function stubEnv(): () => void {
  const valores: Record<string, string> = {
    SUPABASE_URL: "https://projeto-teste.supabase.co",
    SUPABASE_ANON_KEY: "anon-key-de-teste",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-key-de-teste",
    [SECRET_NAME]: "segredo-do-provedor-de-teste",
  };
  const anteriores = new Map<string, string | undefined>();
  for (const [chave, valor] of Object.entries(valores)) {
    anteriores.set(chave, Deno.env.get(chave));
    Deno.env.set(chave, valor);
  }
  return () => {
    for (const [chave, valor] of anteriores) {
      if (valor === undefined) Deno.env.delete(chave);
      else Deno.env.set(chave, valor);
    }
  };
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Substitui `globalThis.fetch` por um roteador que responde como o Supabase e o
 * provedor responderiam. Cada chamada é capturada — a asserção é sobre o corpo do
 * POST em `/rest/v1/ai_usage_logs`. Rota não mapeada responde 500 para o teste
 * denunciar caminho novo (em vez de mascarar como sucesso).
 */
function stubFetch(): { capturas: Captura[]; restaurar: () => void } {
  const capturas: Captura[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const metodo = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    let corpo: unknown = null;
    try {
      corpo = init?.body ? JSON.parse(String(init.body)) : null;
    } catch {
      corpo = init?.body ?? null;
    }
    capturas.push({ metodo, url, corpo });

    if (url.includes("/auth/v1/user")) {
      return Promise.resolve(json({ id: USER_ID }));
    }
    // R2-AUTH-022: `requireAuth` consulta a política de rede (RPC service_role)
    // antes de liberar o handler; o stub responde "allow" no caminho feliz.
    if (url.includes("/rest/v1/rpc/resolve_network_policy")) {
      return Promise.resolve(json([
        { allowed: true, reason: null, rate_limit_max_requests: 30, rate_limit_window_seconds: 60 },
      ]));
    }
    if (url.includes("/rest/v1/rpc/ai_rate_limit_hit")) {
      return Promise.resolve(json(1));
    }
    if (url.includes("/rest/v1/rpc/ai_budget_reserve")) {
      return Promise.resolve(json([{ id: "reserva-teste", allowed: true, used_tokens: 0, limit_tokens: 200000 }]));
    }
    if (url.includes("/rest/v1/rpc/ai_budget_settle") || url.includes("/rest/v1/rpc/ai_budget_release")) {
      return Promise.resolve(json(null));
    }
    if (url.includes("/rest/v1/ai_providers")) {
      return Promise.resolve(json([PROVIDER_ROW]));
    }
    // R2-AUTH-004: `requireAuth` lê `profiles.is_active` por `user_id` (igualdade
    // exata) antes de liberar o handler; o stub responde "ativo" no caminho feliz.
    if (url.includes("/rest/v1/profiles") && url.includes("select=is_active")) {
      return Promise.resolve(json({ is_active: true }));
    }
    if (url.includes("/rest/v1/profiles")) {
      return Promise.resolve(json({ id: "66666666-7777-4888-8999-000000000000" }));
    }
    if (url.includes("/rest/v1/ai_usage_logs")) {
      if (metodo === "HEAD") {
        // Cota diária (count exato): nenhuma linha hoje → admitido.
        return Promise.resolve(new Response(null, { status: 200, headers: { "content-range": "*/0" } }));
      }
      if (metodo === "GET") {
        // Ledger do circuito: sem falhas → circuito fechado, chamada admitida.
        return Promise.resolve(json([]));
      }
      // POST: o insert do registrador — o alvo da asserção.
      return Promise.resolve(json(null, 201));
    }
    if (url === PROVIDER_ENDPOINT) {
      return Promise.resolve(json({ ...RESPOSTA_PROVEDOR, choices: [{ message: { content: conteudoDoProvedor } }] }));
    }
    return Promise.resolve(json({ error: `rota nao mapeada no teste: ${metodo} ${url}` }, 500));
  }) as typeof fetch;
  return { capturas, restaurar: () => { globalThis.fetch = original; } };
}

function makeRequest(body: unknown, requestId?: string): Request {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: "Bearer jwt-do-usuario-de-teste",
  };
  if (requestId !== undefined) headers["x-ai-request-id"] = requestId;
  return new Request(`https://edge.test/${FUNCTION_NAME}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

/** A linha que o insert mandou a `ai_usage_logs` para ESTA função (falha se nenhuma). */
function linhaDeConsumo(capturas: Captura[]): Record<string, unknown> {
  const linhas = capturas
    .filter((c) => c.metodo === "POST" && c.url.includes("/rest/v1/ai_usage_logs"))
    .map((c) => c.corpo as Record<string, unknown> | Record<string, unknown>[])
    .map((corpo) => (Array.isArray(corpo) ? corpo[0] : corpo))
    .filter((linha): linha is Record<string, unknown> => typeof linha === "object" && linha !== null);
  const linha = linhas.find((l) => l.function_name === FUNCTION_NAME);
  assert(
    linha !== undefined,
    `nenhuma linha de ${FUNCTION_NAME} foi inserida em ai_usage_logs — a chamada ficou sem trilha`,
  );
  return linha;
}

const ENTRADA_VALIDA = { file_name: "risada-maluca.mp3" };

Deno.test("t_883f4fbd: header x-ai-request-id válido chega a ai_usage_logs.request_id", async () => {
  const restaurarEnv = stubEnv();
  const { capturas, restaurar } = stubFetch();
  try {
    const res = await handleClassifyAudioMeme(makeRequest(ENTRADA_VALIDA, RUN_ID));
    assertEquals(res.status, 200, `esperava 200, veio ${res.status}`);
    const corpo = await res.json();
    assertEquals(corpo.category, "risada");

    const linha = linhaDeConsumo(capturas);
    assertEquals(
      linha.request_id,
      RUN_ID,
      "o id do run não atravessou o handler → roteador → registrador: a prova lê 0 linhas para este run",
    );
  } finally {
    restaurar();
    restaurarEnv();
  }
});

Deno.test("t_883f4fbd: sem o header, request_id grava NULL — nunca um id inventado", async () => {
  const restaurarEnv = stubEnv();
  const { capturas, restaurar } = stubFetch();
  try {
    const res = await handleClassifyAudioMeme(makeRequest(ENTRADA_VALIDA));
    assertEquals(res.status, 200);

    const linha = linhaDeConsumo(capturas);
    assert(
      "request_id" in linha,
      "a linha de consumo não traz a coluna request_id — o registrador deveria gravar NULL declarado",
    );
    assertEquals(linha.request_id, null, "sem header não há correlação — nada pode ser inventado");
  } finally {
    restaurar();
    restaurarEnv();
  }
});

Deno.test("t_883f4fbd: header que não é uuid grava NULL — PII/valor livre não atravessa", async () => {
  const restaurarEnv = stubEnv();
  const { capturas, restaurar } = stubFetch();
  try {
    const res = await handleClassifyAudioMeme(makeRequest(ENTRADA_VALIDA, "cliente@empresa.com.br"));
    assertEquals(res.status, 200);

    const linha = linhaDeConsumo(capturas);
    assertEquals(
      linha.request_id,
      null,
      "um e-mail virou request_id: o campo é uuid opaco, nunca dado pessoal",
    );
  } finally {
    restaurar();
    restaurarEnv();
  }
});

// IA-025 — saída do classificador validada: resposta vazia ou categoria fora da
// lista NÃO vira `outros` como conclusão. Sai `basis: 'none'` (o front já trata
// como falha), `state: 'low_confidence'` e o motivo em `error_code`.
for (const [caso, conteudo, esperado] of [
  ["resposta vazia", "", "EMPTY_RESPONSE"],
  ["categoria inventada", "xyz", "INVALID_CATEGORY"],
] as const) {
  Deno.test(`IA-025: ${caso} → basis none, state low_confidence, ${esperado}`, async () => {
    const restaurarEnv = stubEnv();
    const { restaurar } = stubFetch();
    conteudoDoProvedor = conteudo;
    try {
      const res = await handleClassifyAudioMeme(makeRequest(ENTRADA_VALIDA));
      assertEquals(res.status, 200);
      assertEquals(await res.json(), {
        category: "outros",
        basis: "none",
        degraded: true,
        state: "low_confidence",
        error_code: esperado,
      });
    } finally {
      conteudoDoProvedor = "risada";
      restaurar();
      restaurarEnv();
    }
  });
}

Deno.test("IA-025: categoria válida → state ok, basis metadata", async () => {
  const restaurarEnv = stubEnv();
  const { restaurar } = stubFetch();
  try {
    const res = await handleClassifyAudioMeme(makeRequest(ENTRADA_VALIDA));
    assertEquals(await res.json(), { category: "risada", basis: "metadata", state: "ok", degraded: false });
  } finally {
    restaurar();
    restaurarEnv();
  }
});
