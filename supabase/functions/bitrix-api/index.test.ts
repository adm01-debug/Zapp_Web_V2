// Onda 0 da remoção do Bitrix24 — a edge fica publicada, mas desligada.
//
// O que estes testes travam: (1) o preflight CORS continua respondendo com a
// origem validada; (2) qualquer outra chamada (POST com JWT e corpo válido, GET)
// responde 410 sem tocar no Bitrix nem no Supabase — nenhum fetch sai da edge.
//
// Run with:
//   deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/bitrix-api/index.test.ts

import { handleBitrixApi } from "./index.ts";

const ORIGIN = "https://zapp-web-v2.vercel.app";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function blockFetch() {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = ((input: RequestInfo | URL) => {
    calls.push(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    return Promise.reject(new Error("a edge desativada não pode fazer fetch"));
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = original; } };
}

Deno.test("Bitrix desativado: OPTIONS segue respondendo o preflight CORS", async () => {
  const response = await handleBitrixApi(new Request("https://edge.test/bitrix-api", {
    method: "OPTIONS",
    headers: { Origin: ORIGIN },
  }));
  assert(response.status === 200, `esperava 200, veio ${response.status}`);
  assert(response.headers.get("Access-Control-Allow-Origin") === ORIGIN, "origem permitida não foi preservada");
});

Deno.test("Bitrix desativado: POST autenticado responde 410 sem chamar provedor nem banco", async () => {
  const fetchStub = blockFetch();
  try {
    const response = await handleBitrixApi(new Request("https://edge.test/bitrix-api", {
      method: "POST",
      headers: { Origin: ORIGIN, authorization: "Bearer test-jwt", "content-type": "application/json" },
      body: JSON.stringify({ action: "list", entityType: "lead" }),
    }));
    assert(response.status === 410, `esperava 410, veio ${response.status}`);
    assert(response.headers.get("Access-Control-Allow-Origin") === ORIGIN, "410 sem CORS validado");
    const body = await response.json();
    assert(body.error === "Integração Bitrix24 desativada", `corpo inesperado: ${JSON.stringify(body)}`);
    assert(fetchStub.calls.length === 0, `fetch inesperado: ${fetchStub.calls.join(",")}`);
  } finally {
    fetchStub.restore();
  }
});

Deno.test("Bitrix desativado: GET também responde 410", async () => {
  const response = await handleBitrixApi(new Request("https://edge.test/bitrix-api", { method: "GET" }));
  assert(response.status === 410, `esperava 410, veio ${response.status}`);
  await response.body?.cancel();
});
