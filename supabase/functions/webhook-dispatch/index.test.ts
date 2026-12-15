import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import {
  RETRY_DELAYS_MS,
  dispatchPendingWebhooks,
  handleWebhookDispatchRequest,
  isAuthorized,
  nextAttemptAt,
  signPayload,
  type DeliveryRow,
  type DispatchClient,
} from "./index.ts";

const NOW_MS = 1_766_000_000_000;

function row(over: Partial<DeliveryRow> = {}): DeliveryRow {
  return {
    delivery_id: "d1",
    subscription_id: "s1",
    integration_client_id: "c1",
    url: "https://assinante.exemplo.com/zapp",
    event_type: "message.sent",
    payload: { event: "message.sent", message_id: "m1" },
    attempts: 1,
    claim_token: "tok-1",
    ...over,
  };
}

function fakeClient(rows: DeliveryRow[]) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const client: DispatchClient = {
    rpc(fn, args = {}) {
      calls.push({ fn, args });
      if (fn === "webhook_claim_deliveries") return Promise.resolve({ data: rows, error: null });
      return Promise.resolve({ data: null, error: null });
    },
  };
  const completions = () => calls.filter((c) => c.fn === "webhook_complete_delivery").map((c) => c.args);
  return { client, calls, completions };
}

async function verifySignature(secret: string, timestamp: number, body: string, header: string) {
  const hex = header.replace(/^sha256=/, "");
  const bytes = new Uint8Array(hex.match(/.{2}/g)!.map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify("HMAC", key, bytes, new TextEncoder().encode(`${timestamp}.${body}`));
}

Deno.test("nextAttemptAt segue a escada de retry e para depois da ultima tentativa", () => {
  assertEquals(RETRY_DELAYS_MS.map((_, i) => nextAttemptAt(i + 1, NOW_MS)?.getTime()), [
    NOW_MS + 10_000,
    NOW_MS + 60_000,
    NOW_MS + 300_000,
    NOW_MS + 1_800_000,
    NOW_MS + 7_200_000,
  ]);
  assertEquals(nextAttemptAt(RETRY_DELAYS_MS.length + 1, NOW_MS), null);
  assertEquals(nextAttemptAt(99, NOW_MS), null);
});

Deno.test("signPayload e HMAC verificavel de `${timestamp}.${body}`", async () => {
  const header = await signPayload("segredo-forte", 1_766_000_000, '{"a":1}');
  assertEquals(header.startsWith("sha256="), true);
  assertEquals(header.length, "sha256=".length + 64);
  assertEquals(await verifySignature("segredo-forte", 1_766_000_000, '{"a":1}', header), true);

  // assinatura viva: muda corpo, timestamp ou segredo -> nao verifica
  assertEquals(await verifySignature("segredo-forte", 1_766_000_000, '{"a":2}', header), false);
  assertEquals(await verifySignature("segredo-forte", 1_766_000_001, '{"a":1}', header), false);
  assertEquals(await verifySignature("outro-segredo", 1_766_000_000, '{"a":1}', header), false);

  // determinismo (mesma entrada = mesma assinatura)
  assertEquals(await signPayload("segredo-forte", 1_766_000_000, '{"a":1}'), header);
});

Deno.test("2xx marca delivered com os headers de contrato", async () => {
  const { client, completions } = fakeClient([row()]);
  let captured: { url: string; init: RequestInit } | null = null;
  const fetchImpl = (url: string | URL | Request, init?: RequestInit) => {
    captured = { url: String(url), init: init ?? {} };
    return Promise.resolve(new Response(null, { status: 204 }));
  };

  const result = await dispatchPendingWebhooks({
    client,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    now: () => NOW_MS,
    secretResolver: () => Promise.resolve("segredo-forte"),
  });

  assertEquals(result, { claimed: 1, delivered: 1, retried: 0, failed: 0 });
  assertEquals(completions()[0].p_success, true);
  assertEquals(completions()[0].p_error, null);
  assertEquals(completions()[0].p_retry_at, null);

  const headers = captured!.init.headers as Record<string, string>;
  assertEquals(headers["X-Zapp-Event"], "message.sent");
  assertEquals(headers["X-Zapp-Delivery"], "d1");
  assertEquals(headers["X-Zapp-Timestamp"], "1766000000");
  assertEquals(
    await verifySignature("segredo-forte", 1_766_000_000, captured!.init.body as string, headers["X-Zapp-Signature"]),
    true,
  );
});

Deno.test("5xx agenda nova tentativa e conta a falha", async () => {
  const { client, completions } = fakeClient([row({ attempts: 2 })]);
  const result = await dispatchPendingWebhooks({
    client,
    fetchImpl: (() => Promise.resolve(new Response(null, { status: 503 }))) as unknown as typeof fetch,
    now: () => NOW_MS,
    secretResolver: () => Promise.resolve("segredo-forte"),
  });

  assertEquals(result, { claimed: 1, delivered: 0, retried: 1, failed: 0 });
  const args = completions()[0];
  assertEquals(args.p_success, false);
  assertEquals(args.p_error, "http_503");
  assertEquals(args.p_status_code, 503);
  assertEquals(args.p_retry_at, new Date(NOW_MS + 60_000).toISOString());
});

Deno.test("4xx do assinante e falha permanente (nao insiste), 408/429 insistem", async () => {
  for (const [status, esperado] of [[400, "failed"], [404, "failed"], [408, "retried"], [429, "retried"]] as const) {
    const { client, completions } = fakeClient([row()]);
    const result = await dispatchPendingWebhooks({
      client,
      fetchImpl: (() => Promise.resolve(new Response(null, { status }))) as unknown as typeof fetch,
      now: () => NOW_MS,
      secretResolver: () => Promise.resolve("segredo-forte"),
    });
    assertEquals(result[esperado], 1, `status ${status} deveria ser ${esperado}`);
    assertEquals(completions()[0].p_retry_at === null, esperado === "failed");
  }
});

Deno.test("exaurir as tentativas vira dead letter", async () => {
  const { client, completions } = fakeClient([row({ attempts: RETRY_DELAYS_MS.length + 1 })]);
  const result = await dispatchPendingWebhooks({
    client,
    fetchImpl: (() => Promise.resolve(new Response(null, { status: 500 }))) as unknown as typeof fetch,
    now: () => NOW_MS,
    secretResolver: () => Promise.resolve("segredo-forte"),
  });
  assertEquals(result.failed, 1);
  assertEquals(completions()[0].p_retry_at, null);
});

Deno.test("assinatura removida e segredo ausente nao entregam e saem da fila", async () => {
  const semUrl = fakeClient([row({ url: null })]);
  let chamou = false;
  const fetchImpl = (() => {
    chamou = true;
    return Promise.resolve(new Response(null, { status: 200 }));
  }) as unknown as typeof fetch;

  const r1 = await dispatchPendingWebhooks({
    client: semUrl.client,
    fetchImpl,
    now: () => NOW_MS,
    secretResolver: () => Promise.resolve("segredo-forte"),
  });
  assertEquals(r1.failed, 1);
  assertEquals(semUrl.completions()[0].p_error, "subscription_unavailable");

  const semSegredo = fakeClient([row()]);
  const r2 = await dispatchPendingWebhooks({
    client: semSegredo.client,
    fetchImpl,
    now: () => NOW_MS,
    secretResolver: () => Promise.resolve(null),
  });
  assertEquals(r2.failed, 1);
  assertEquals(semSegredo.completions()[0].p_error, "signing_secret_unavailable");
  assertEquals(chamou, false);
});

Deno.test("erro de rede agenda retry em vez de desistir", async () => {
  const { client, completions } = fakeClient([row()]);
  const result = await dispatchPendingWebhooks({
    client,
    fetchImpl: (() => Promise.reject(new TypeError("fetch failed"))) as unknown as typeof fetch,
    now: () => NOW_MS,
    secretResolver: () => Promise.resolve("segredo-forte"),
  });
  assertEquals(result.retried, 1);
  assertEquals(completions()[0].p_error, "TypeError");
  assertEquals(completions()[0].p_retry_at, new Date(NOW_MS + 10_000).toISOString());
});

Deno.test("falha do claim interrompe o ciclo (nao entrega as cegas)", async () => {
  const client: DispatchClient = {
    rpc: () => Promise.resolve({ data: null, error: { message: "permission denied" } }),
  };
  await assertRejects(
    () => dispatchPendingWebhooks({ client, now: () => NOW_MS, secretResolver: () => Promise.resolve("x") }),
    Error,
    "claim_failed",
  );
});


Deno.test("isAuthorized exige cron secret ou service_role", () => {
  const originalCron = Deno.env.get("ZAPP_WEBHOOK_CRON_SECRET");
  const originalKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  try {
    Deno.env.delete("ZAPP_WEBHOOK_CRON_SECRET");
    Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
    assertEquals(isAuthorized(new Request("https://x/y", { method: "POST" })), false);
    assertEquals(isAuthorized(new Request("https://x/y", { method: "POST", headers: { "x-cron-secret": "q" } })), false);

    Deno.env.set("ZAPP_WEBHOOK_CRON_SECRET", "cron-segredo");
    Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-segredo");
    const authorize = (headers: Record<string, string>) =>
      isAuthorized(new Request("https://x/y", { method: "POST", headers }));
    assertEquals(authorize({ "x-cron-secret": "cron-segredo" }), true);
    assertEquals(authorize({ "x-cron-secret": "errado" }), false);
    assertEquals(authorize({ authorization: "Bearer service-segredo" }), true);
    assertEquals(authorize({ authorization: "Bearer outro" }), false);
  } finally {
    if (originalCron === undefined) Deno.env.delete("ZAPP_WEBHOOK_CRON_SECRET");
    else Deno.env.set("ZAPP_WEBHOOK_CRON_SECRET", originalCron);
    if (originalKey === undefined) Deno.env.delete("SUPABASE_SERVICE_ROLE_KEY");
    else Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", originalKey);
  }
});

Deno.test("handler recusa metodo errado e chamada sem credencial", async () => {
  const originalCron = Deno.env.get("ZAPP_WEBHOOK_CRON_SECRET");
  try {
    Deno.env.delete("ZAPP_WEBHOOK_CRON_SECRET");
    const get = await handleWebhookDispatchRequest(new Request("https://x/y", { method: "GET" }));
    assertEquals(get.status, 405);

    const semAuth = await handleWebhookDispatchRequest(new Request("https://x/y", { method: "POST" }));
    assertEquals(semAuth.status, 401);
    await semAuth.body?.cancel();
  } finally {
    if (originalCron === undefined) Deno.env.delete("ZAPP_WEBHOOK_CRON_SECRET");
    else Deno.env.set("ZAPP_WEBHOOK_CRON_SECRET", originalCron);
  }
});
