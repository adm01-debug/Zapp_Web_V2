// IA-016 / IA-017 — política de destino e vínculo credencial ↔ host no dispatch
// central (`generateWithRouting`).
//
// O que se fixa:
//   - endpoint fora da política (http, IP literal, host interno) vira falha de
//     CONFIGURAÇÃO (500, ok:false) ANTES de qualquer fetch ao provedor;
//   - a chave da allowlist só sai para o host do próprio provedor: OPENAI_API_KEY
//     com endpoint em outro host é recusada sem fetch, também no custom_webhook;
//   - a mensagem registrada não repete a URL cadastrada.
//
// Sem rede real: `globalThis.fetch` responde ao PostgREST e conta o resto.
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read \
//   supabase/functions/_shared/__tests__/ai-generate-egress.test.ts

import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { generateWithRouting } from "../ai-generate.ts";
import { setAiHostResolverForContracts } from "../ai-provider-egress.ts";
// IA-016 — o adaptador do provedor sai por `validatedAiFetch`, que resolve o DNS do
// endpoint (anti-rebinding). Este contrato roda com `--allow-net=127.0.0.1` (sem DNS
// público) e o endpoint do provedor aqui é dublado, então a resolução é FIXADA num IP
// público. A política de egress continua aplicada: o endereço ainda passa por
// `isBlockedIpAddress`; só a consulta DNS deixa de depender da rede do CI.
setAiHostResolverForContracts(() => Promise.resolve(["93.184.216.34"] as const));

const SUPABASE_URL = "https://projeto-teste.supabase.co";

function provedor(tipo: string, endpoint: string, secret: string | null = "OPENAI_API_KEY") {
  return {
    id: "a1111111-b222-4333-8444-555555555551",
    name: "Provedor Teste",
    provider_type: tipo,
    api_endpoint: endpoint,
    api_key_secret_name: secret,
    model: "modelo-teste",
    system_prompt: null,
    config: null,
    is_active: true,
    is_default: true,
    use_for: ["tagging"],
  };
}

interface Cenario {
  chamadasProvedor: string[];
  logs: Array<Record<string, unknown>>;
  restaurar: () => void;
}

function montar(linha: Record<string, unknown>): Cenario {
  const envAnterior: Record<string, string | undefined> = {};
  const envs = {
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: "service-role-key-de-teste",
    OPENAI_API_KEY: "chave-de-teste",
  };
  for (const [nome, valor] of Object.entries(envs)) {
    envAnterior[nome] = Deno.env.get(nome);
    Deno.env.set(nome, valor);
  }
  const chamadasProvedor: string[] = [];
  const logs: Array<Record<string, unknown>> = [];
  const original = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const metodo = init?.method ?? "GET";
    const json = (corpo: unknown, status = 200) =>
      Promise.resolve(new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } }));
    if (!url.startsWith(SUPABASE_URL)) {
      chamadasProvedor.push(url);
      return json({ choices: [{ message: { content: "ok" } }] });
    }
    if (url.includes("/rest/v1/ai_providers")) return json([linha]);
    if (url.includes("/rest/v1/rpc/ai_rate_limit_hit")) return json(1);
    if (url.includes("/rest/v1/feature_flags")) return json(null);
    if (url.includes("/rest/v1/ai_usage_logs")) {
      if (metodo === "GET") return json([]);
      const corpo = init?.body ? JSON.parse(String(init.body)) : null;
      logs.push(Array.isArray(corpo) ? corpo[0] : corpo);
      return json([], 201);
    }
    return json(null);
  }) as typeof fetch;
  return {
    chamadasProvedor,
    logs,
    restaurar: () => {
      globalThis.fetch = original;
      for (const [nome, valor] of Object.entries(envAnterior)) {
        if (valor === undefined) Deno.env.delete(nome);
        else Deno.env.set(nome, valor);
      }
    },
  };
}

function gerar() {
  return generateWithRouting({
    purpose: "tagging",
    functionName: "ai-egress-teste",
    userId: null,
    messages: [{ role: "user", content: "oi" }],
    budgetTokens: 0,
  });
}

async function deveRecusarSemFetch(linha: Record<string, unknown>, motivo: string) {
  const cenario = montar(linha);
  try {
    const resultado = await gerar();
    assertEquals(resultado.ok, false);
    assertEquals(resultado.response.status, 500);
    assertEquals(cenario.chamadasProvedor, [], "nenhum fetch pode sair ao provedor");
    const erro = cenario.logs.map((l) => String(l?.error_message ?? "")).join(" | ");
    assert(erro.includes(motivo), `motivo esperado "${motivo}" no log: ${erro}`);
    assert(!erro.includes(String(linha.api_endpoint)), "o log não pode repetir a URL cadastrada");
  } finally {
    cenario.restaurar();
  }
}

Deno.test("IA-016: endpoint http/IP/interno é falha de configuração sem fetch", async () => {
  for (const endpoint of [
    "http://api.openai.com/v1/chat/completions",
    "https://10.0.0.1/v1/chat/completions",
    "https://ia.internal/v1/chat/completions",
  ]) {
    await deveRecusarSemFetch(provedor("openai_compatible", endpoint), "Endpoint inválido");
    await deveRecusarSemFetch(provedor("custom_webhook", endpoint), "Endpoint inválido");
  }
});

Deno.test("IA-017: OPENAI_API_KEY para outro host é recusada sem fetch (openai_compatible e custom_webhook)", async () => {
  for (const tipo of ["openai_compatible", "custom_webhook"]) {
    for (const endpoint of [
      "https://evil.example.com/v1/chat/completions",
      "https://api.openai.com.evil.com/v1/chat/completions",
    ]) {
      await deveRecusarSemFetch(provedor(tipo, endpoint), "secret não pode ser enviado a este host");
    }
  }
});

Deno.test("IA-017: par certo (OPENAI_API_KEY → api.openai.com) segue para o provedor", async () => {
  const cenario = montar(provedor("openai_compatible", "https://api.openai.com/v1/chat/completions"));
  try {
    const resultado = await gerar();
    assertEquals(resultado.ok, true);
    assertEquals(cenario.chamadasProvedor, ["https://api.openai.com/v1/chat/completions"]);
  } finally {
    cenario.restaurar();
  }
});

Deno.test("IA-017: custom_webhook SEM secret continua aceito em host próprio", async () => {
  const cenario = montar(provedor("custom_webhook", "https://webhook.cliente.example/ia", null));
  try {
    const resultado = await gerar();
    assertEquals(resultado.ok, true);
    assertEquals(cenario.chamadasProvedor, ["https://webhook.cliente.example/ia"]);
  } finally {
    cenario.restaurar();
  }
});
