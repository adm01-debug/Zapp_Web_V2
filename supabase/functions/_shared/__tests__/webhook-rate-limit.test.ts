// M-E30 — limite por IP nos webhooks públicos (verify_jwt=false).
//
// elevenlabs-webhook, gmail-webhook, whatsapp-webhook (POST) e sync-call-records
// passam por `enforceRateLimit` ANTES de ler o corpo, verificar assinatura/OIDC
// ou tocar banco/provedor. Estes testes chamam os handlers REAIS com o limiter
// persistente (`consume_rate_limit`) respondido por um fetch falso:
//   - negado -> 429 + Retry-After: 60, sem nenhum efeito além da consulta;
//   - liberado -> o fluxo segue até o gate de autenticidade (401 sem credencial).
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/webhook-rate-limit.test.ts

import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { resetRateLimitServiceClient } from "../validation.ts";
import { handleElevenLabsWebhook } from "../../elevenlabs-webhook/index.ts";
import { handleGmailWebhook } from "../../gmail-webhook/index.ts";
import { handleWhatsappWebhook } from "../../whatsapp-webhook/index.ts";
import { handleSyncCallRecords } from "../../sync-call-records/index.ts";

const ENV = {
  SUPABASE_URL: "https://stub.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "stub-service-key",
  GMAIL_OIDC_AUDIENCE: "https://stub.supabase.co/functions/v1/gmail-webhook",
  GMAIL_OIDC_EMAIL: "pubsub@stub.iam.gserviceaccount.com",
  WHATSAPP_APP_SECRET: "segredo-de-teste",
  BITRIX_WEBHOOK_URL: "https://bitrix.stub/rest/1/abc",
  SYNC_CALLS_SHARED_SECRET: "segredo-dedicado-do-n8n-de-teste",
  // Onda 0 (G0 jurídico) desliga o Bitrix24 por padrão. Aqui se prova o limiter,
  // que roda ANTES do desligamento: com `false` o fluxo normal continua alcançável.
  BITRIX_INTEGRACAO_DESATIVADA: "false",
};

interface Chamada {
  url: string;
  body: string;
}

/** Fetch falso: responde o limiter com `allowed` e grava toda URL tocada. */
function stubFetch(allowed: boolean) {
  const original = globalThis.fetch;
  const calls: Chamada[] = [];
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const body = init?.body ? String(init.body) : input instanceof Request ? await input.clone().text() : "";
    calls.push({ url, body });
    if (url.includes("/rest/v1/rpc/consume_rate_limit")) {
      return new Response(JSON.stringify([{ allowed, remaining: allowed ? 10 : 0 }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (url.includes("/rest/v1/rate_limit_logs")) {
      return new Response(null, { status: 201 });
    }
    return new Response(JSON.stringify({ error: "rota nao stubada" }), { status: 599 });
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

async function comLimiter(allowed: boolean, fn: (calls: Chamada[]) => Promise<void>) {
  const anteriores = new Map<string, string | undefined>();
  for (const [k, v] of Object.entries(ENV)) {
    anteriores.set(k, Deno.env.get(k));
    Deno.env.set(k, v);
  }
  // O client service-role do limiter fica em cache no módulo: recria com o
  // fetch falso deste teste e descarta no fim.
  resetRateLimitServiceClient();
  const stub = stubFetch(allowed);
  try {
    await fn(stub.calls);
    // deixa o registro fire-and-forget da negação (rate_limit_logs) terminar
    await new Promise((r) => setTimeout(r, 20));
  } finally {
    stub.restore();
    resetRateLimitServiceClient();
    for (const [k, v] of anteriores) {
      if (v === undefined) Deno.env.delete(k); else Deno.env.set(k, v);
    }
  }
}

const rpcDoLimiter = (calls: Chamada[]) =>
  calls.filter((c) => c.url.includes("/rest/v1/rpc/consume_rate_limit"));
const efeitos = (calls: Chamada[]) =>
  calls.filter((c) => !c.url.includes("/rest/v1/rpc/consume_rate_limit") && !c.url.includes("/rest/v1/rate_limit_logs"));

function assertLimiterConsultado(calls: Chamada[], prefixo: string, ip: string, max: number) {
  const rpc = rpcDoLimiter(calls);
  assertEquals(rpc.length, 1, "o limiter persistente deve ser consultado uma vez");
  const args = JSON.parse(rpc[0].body) as { p_key: string; p_max: number; p_window_seconds: number };
  assertEquals(args.p_key, `${prefixo}:${ip}`);
  assertEquals(args.p_max, max);
  assertEquals(args.p_window_seconds, 60);
}

async function assert429(res: Response) {
  assertEquals(res.status, 429);
  assertEquals(res.headers.get("Retry-After"), "60");
  assertEquals(await res.json(), { error: "Too many requests" });
}

const post = (url: string, ip: string, headers: Record<string, string> = {}, body = "{}") =>
  new Request(url, { method: "POST", headers: { "x-forwarded-for": ip, ...headers }, body });

// ---------------------------------------------------------------------------
// elevenlabs-webhook — 120/min
// ---------------------------------------------------------------------------

Deno.test("elevenlabs-webhook: limiter negando -> 429 antes de verificar a assinatura", async () => {
  await comLimiter(false, async (calls) => {
    let verificou = 0;
    const res = await handleElevenLabsWebhook(post("http://localhost/functions/v1/elevenlabs-webhook", "198.51.100.11"), {
      webhookSecret: "segredo",
      verifySignature: () => { verificou++; return Promise.resolve({ ok: true } as never); },
      supabase: { from: () => { throw new Error("não pode tocar o banco"); } },
    });
    await assert429(res);
    assertEquals(verificou, 0, "a assinatura não pode ser verificada com o limite estourado");
    assertLimiterConsultado(calls, "elevenlabs-webhook", "198.51.100.11", 120);
    assertEquals(efeitos(calls).length, 0);
  });
});

Deno.test("elevenlabs-webhook: limiter liberando -> segue até o gate da assinatura (401)", async () => {
  await comLimiter(true, async (calls) => {
    let verificou = 0;
    const res = await handleElevenLabsWebhook(post("http://localhost/functions/v1/elevenlabs-webhook", "198.51.100.12"), {
      webhookSecret: "segredo",
      verifySignature: () => { verificou++; return Promise.resolve({ ok: false, reason: "missing_signature" } as never); },
    });
    assertEquals(res.status, 401);
    await res.body?.cancel();
    assertEquals(verificou, 1);
    assertLimiterConsultado(calls, "elevenlabs-webhook", "198.51.100.12", 120);
  });
});

// ---------------------------------------------------------------------------
// gmail-webhook — 300/min
// ---------------------------------------------------------------------------

Deno.test("gmail-webhook: limiter negando -> 429 antes do OIDC (nenhum JWKS buscado)", async () => {
  await comLimiter(false, async (calls) => {
    const res = await handleGmailWebhook(post("http://localhost/functions/v1/gmail-webhook", "198.51.100.21", {
      authorization: "Bearer qualquer.coisa.aqui",
    }));
    await assert429(res);
    assertLimiterConsultado(calls, "gmail-webhook", "198.51.100.21", 300);
    assertEquals(efeitos(calls).length, 0, `nada além do limiter: ${efeitos(calls).map((c) => c.url).join(",")}`);
  });
});

Deno.test("gmail-webhook: limiter liberando -> segue até o gate OIDC (401 sem Bearer)", async () => {
  await comLimiter(true, async (calls) => {
    const res = await handleGmailWebhook(post("http://localhost/functions/v1/gmail-webhook", "198.51.100.22"));
    assertEquals(res.status, 401);
    await res.body?.cancel();
    assertLimiterConsultado(calls, "gmail-webhook", "198.51.100.22", 300);
  });
});

// ---------------------------------------------------------------------------
// whatsapp-webhook — 600/min no POST; GET de verificação da Meta sem limite
// ---------------------------------------------------------------------------

Deno.test("whatsapp-webhook: limiter negando -> 429 no POST antes do HMAC e do banco", async () => {
  await comLimiter(false, async (calls) => {
    const res = await handleWhatsappWebhook(post("http://localhost/functions/v1/whatsapp-webhook", "198.51.100.31", {
      "x-hub-signature-256": "sha256=00",
    }));
    await assert429(res);
    assertLimiterConsultado(calls, "whatsapp-webhook", "198.51.100.31", 600);
    assertEquals(efeitos(calls).length, 0);
  });
});

Deno.test("whatsapp-webhook: GET de verificação da Meta não passa pelo limiter", async () => {
  await comLimiter(false, async (calls) => {
    const url = new URL("http://localhost/functions/v1/whatsapp-webhook");
    url.searchParams.set("hub.mode", "subscribe");
    url.searchParams.set("hub.verify_token", "errado");
    const res = await handleWhatsappWebhook(new Request(url, { headers: { "x-forwarded-for": "198.51.100.32" } }));
    assertEquals(res.status, 403);
    await res.body?.cancel();
    assertEquals(rpcDoLimiter(calls).length, 0);
  });
});

Deno.test("whatsapp-webhook: limiter liberando -> segue até o gate HMAC (401 sem assinatura)", async () => {
  await comLimiter(true, async (calls) => {
    const res = await handleWhatsappWebhook(post("http://localhost/functions/v1/whatsapp-webhook", "198.51.100.33"));
    assertEquals(res.status, 401);
    await res.body?.cancel();
    assertLimiterConsultado(calls, "whatsapp-webhook", "198.51.100.33", 600);
  });
});

// ---------------------------------------------------------------------------
// sync-call-records — 30/min
// ---------------------------------------------------------------------------

Deno.test("sync-call-records: limiter negando -> 429 mesmo com Bearer válido, sem chamar o Bitrix", async () => {
  await comLimiter(false, async (calls) => {
    const res = await handleSyncCallRecords(post("http://localhost/functions/v1/sync-call-records", "198.51.100.41", {
      authorization: `Bearer ${ENV.SYNC_CALLS_SHARED_SECRET}`,
    }));
    await assert429(res);
    assertLimiterConsultado(calls, "sync-call-records", "198.51.100.41", 30);
    assert(!calls.some((c) => c.url.includes("bitrix.stub")), "o Bitrix não pode ser chamado");
    assertEquals(efeitos(calls).length, 0);
  });
});

Deno.test("sync-call-records (A-056): a service_role NAO e mais senha de entrada -> 401", async () => {
  await comLimiter(true, async (calls) => {
    const res = await handleSyncCallRecords(post("http://localhost/functions/v1/sync-call-records", "198.51.100.43", {
      authorization: `Bearer ${ENV.SUPABASE_SERVICE_ROLE_KEY}`,
    }));
    assertEquals(res.status, 401);
    await res.body?.cancel();
    assert(!calls.some((c) => c.url.includes("bitrix.stub")), "o Bitrix nao pode ser chamado");
    assertEquals(efeitos(calls).length, 0);
  });
});

Deno.test("sync-call-records (A-056): o segredo dedicado passa do gate do Bearer", async () => {
  await comLimiter(true, async () => {
    const res = await handleSyncCallRecords(post("http://localhost/functions/v1/sync-call-records", "198.51.100.44", {
      authorization: `Bearer ${ENV.SYNC_CALLS_SHARED_SECRET}`,
    }));
    // Sem a chave de teste, o 410 de "integração desativada" (onda 0) já prova que o
    // gate do Bearer foi vencido; com a chave, o fluxo normal não pode dar 401.
    assert(res.status !== 401, `esperava passar do gate, veio ${res.status}`);
    await res.body?.cancel();
  });
});

Deno.test("sync-call-records (onda 0): sem a chave de religação, a integração responde 410 antes do limiter", async () => {
  const original = Deno.env.get("BITRIX_INTEGRACAO_DESATIVADA");
  Deno.env.delete("BITRIX_INTEGRACAO_DESATIVADA");
  const stub = stubFetch(true);
  try {
    const res = await handleSyncCallRecords(post("http://localhost/functions/v1/sync-call-records", "198.51.100.45"));
    assertEquals(res.status, 410);
    await res.body?.cancel();
    assertEquals(stub.calls.length, 0, "desligada não consulta limiter nem Bitrix");
  } finally {
    stub.restore();
    if (original !== undefined) Deno.env.set("BITRIX_INTEGRACAO_DESATIVADA", original);
  }
});

Deno.test("sync-call-records: limiter liberando -> segue até o gate do Bearer (401 sem token)", async () => {
  await comLimiter(true, async (calls) => {
    const res = await handleSyncCallRecords(post("http://localhost/functions/v1/sync-call-records", "198.51.100.42"));
    assertEquals(res.status, 401);
    await res.body?.cancel();
    assertLimiterConsultado(calls, "sync-call-records", "198.51.100.42", 30);
  });
});
