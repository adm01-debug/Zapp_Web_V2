// Histórico de QR no webhook: o pareamento concluído (qr_pending -> connected)
// grava UMA linha 'connected' em qr_attempts; evento que não é pareamento (já
// conectado, desconectado normal) não grava nada.
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env supabase/functions/_shared/__tests__/evolution-webhook-qr-attempts.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleConnectionUpdate } from "../evolution-webhook-handlers.ts";
import type { EvolutionDbClient } from "../evolution-types.ts";

function mockDb(prevStatus: string, connectionId = "conn-qr-1") {
  const qrAttempts: Array<Record<string, unknown>> = [];
  const builder = (table: string) => {
    // deno-lint-ignore no-explicit-any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const chain: any = {
      select: () => chain,
      update: () => chain,
      in: () => chain,
      eq: () => chain,
      gte: () => chain,
      limit: () => chain,
      insert: (row: Record<string, unknown>) => {
        if (table === "qr_attempts") qrAttempts.push(row);
        return Promise.resolve({ data: null, error: null });
      },
      single: () =>
        Promise.resolve({ data: { id: connectionId, status: prevStatus, phone_number: "5511999990000" }, error: null }),
      maybeSingle: () => Promise.resolve({ data: { id: connectionId }, error: null }),
      then: (resolve: (v: unknown) => unknown) => resolve({ data: null, error: null }),
    };
    return chain;
  };
  return {
    qrAttempts,
    client: { from: (t: string) => builder(t), rpc: () => Promise.resolve({ data: null, error: null }) } as unknown as EvolutionDbClient,
  };
}

Deno.test("qr_pending -> open: grava tentativa 'connected' para a conexão", async () => {
  const m = mockDb("qr_pending");
  await handleConnectionUpdate(m.client, "inst-1", { state: "open", jid: "5511999990000@s.whatsapp.net" });
  assertEquals(m.qrAttempts, [{ connection_id: "conn-qr-1", status: "connected" }]);
});

Deno.test("open repetido com a conexão já conectada: não duplica o histórico", async () => {
  const m = mockDb("connected");
  await handleConnectionUpdate(m.client, "inst-1", { state: "open", jid: "5511999990000@s.whatsapp.net" });
  assertEquals(m.qrAttempts, []);
});

Deno.test("reconexão de conexão desconectada (sem QR em curso): não grava tentativa", async () => {
  const m = mockDb("disconnected");
  await handleConnectionUpdate(m.client, "inst-1", { state: "open", jid: "5511999990000@s.whatsapp.net" });
  assertEquals(m.qrAttempts, []);
});
