// Histórico de QR (public.qr_attempts): o helper grava uma linha por tentativa,
// trunca a mensagem no limite da coluna e NUNCA lança (o pareamento não pode
// cair por causa de observabilidade).
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env supabase/functions/_shared/__tests__/qr-attempts.test.ts
import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import {
  QR_ERROR_MESSAGE_MAX,
  qrErrorMessage,
  recordQrAttempt,
  recordQrAttemptForInstance,
  type QrAttemptsDb,
} from "../qr-attempts.ts";

function fakeDb(opts: { connectionId?: string | null; insertError?: unknown; throws?: boolean } = {}) {
  const inserts: Array<{ table: string; row: Record<string, unknown> }> = [];
  const db: QrAttemptsDb = {
    from: (table: string) => ({
      insert: (row: unknown) => {
        if (opts.throws) throw new Error("rede caiu");
        inserts.push({ table, row: row as Record<string, unknown> });
        return Promise.resolve({ error: opts.insertError ?? null });
      },
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: opts.connectionId ? { id: opts.connectionId } : null, error: null }),
        }),
      }),
    }),
  };
  return { db, inserts };
}

Deno.test("pending/connected/expired gravam só connection_id + status (sem error_message)", async () => {
  const { db, inserts } = fakeDb();
  await recordQrAttempt(db, "c1", "pending");
  await recordQrAttempt(db, "c1", "connected");
  await recordQrAttempt(db, "c1", "expired", "ignorada fora de error");
  assertEquals(inserts.map((i) => i.row), [
    { connection_id: "c1", status: "pending" },
    { connection_id: "c1", status: "connected" },
    { connection_id: "c1", status: "expired" },
  ]);
  assertEquals(inserts[0].table, "qr_attempts");
});

Deno.test("error grava a mensagem truncada em 500 e nunca vazia", async () => {
  const { db, inserts } = fakeDb();
  await recordQrAttempt(db, "c1", "error", "x".repeat(900));
  await recordQrAttempt(db, "c1", "error");
  assertEquals((inserts[0].row.error_message as string).length, QR_ERROR_MESSAGE_MAX);
  assertEquals(inserts[1].row.error_message, "Falha ao gerar o QR Code.");
});

Deno.test("nunca lança: erro do banco e exceção de rede são engolidos", async () => {
  await recordQrAttempt(fakeDb({ insertError: { message: "rls" } }).db, "c1", "pending");
  await recordQrAttempt(fakeDb({ throws: true }).db, "c1", "pending");
  await recordQrAttemptForInstance(fakeDb({ connectionId: "c1", throws: true }).db, "PRINCIPAL", "pending");
});

Deno.test("por instância: resolve a conexão; instância desconhecida não grava nada", async () => {
  const achou = fakeDb({ connectionId: "c9" });
  await recordQrAttemptForInstance(achou.db, "PRINCIPAL", "error", qrErrorMessage("go_unreachable"));
  assertEquals(achou.inserts.length, 1);
  assertEquals(achou.inserts[0].row.connection_id, "c9");

  const semConexao = fakeDb({ connectionId: null });
  await recordQrAttemptForInstance(semConexao.db, "FANTASMA", "pending");
  assertEquals(semConexao.inserts, []);
});

Deno.test("qrErrorMessage: código conhecido tem frase fixa; desconhecido cai no genérico", () => {
  assertEquals(qrErrorMessage("instance_token_invalid"), "A credencial da instância foi recusada pelo servidor WhatsApp.");
  assertEquals(qrErrorMessage("qualquer_coisa"), "Falha ao gerar o QR Code.");
});
