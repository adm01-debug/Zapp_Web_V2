import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { dbTimeoutFetch } from "../db-timeout-fetch.ts";
import { noticeOutage, outageMessage } from "../outage-notice.ts";

const AGORA = new Date("2026-12-22T19:17:04Z");
function banco(ultima: string | null, opcoes: { erroAoAvisar?: string; pessoas?: string[] } = {}) {
  const avisos: Record<string, unknown>[] = [];
  const from = (tabela: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "order", "limit"]) q[m] = () => q;
    q.maybeSingle = () => Promise.resolve({ data: ultima ? { checked_at: ultima } : null, error: null });
    q.in = () => Promise.resolve({ data: (opcoes.pessoas ?? ["a", "b", "a"]).map((user_id) => ({ user_id })), error: null });
    q.insert = (v: Record<string, unknown>) => {
      if (opcoes.erroAoAvisar) return Promise.resolve({ error: { code: opcoes.erroAoAvisar } });
      avisos.push(v);
      return Promise.resolve({ error: null });
    };
    assertEquals(["connection_health_logs", "user_roles", "notifications"].includes(tabela), true);
    return q;
  };
  return { avisos, client: { from } as unknown as SupabaseClient };
}

Deno.test("a queda de 22/12 teria sido avisada na primeira checagem depois dela, uma vez por pessoa", async () => {
  const { avisos, client } = banco("2026-12-22T18:17:03Z");
  assertEquals(await noticeOutage(client, AGORA), 2);
  assertEquals(avisos.map((a) => [a.user_id, a.dedupe_key]), [["a", "zapp-outage:2026-12-22T18:17:03.000Z"], ["b", "zapp-outage:2026-12-22T18:17:03.000Z"]]);
  assertEquals(outageMessage(Date.parse("2026-12-22T18:17:03Z"), AGORA.getTime()),
    "O Zapp ficou sem responder em 22/12, por volta das 15:17, por cerca de 60 minutos. Mensagens de clientes desse período podem não ter entrado: confira no celular da empresa.");
});

Deno.test("checagem no horário, atraso curto, primeira vez e rotina parada há dias não viram aviso", async () => {
  for (const ultima of ["2026-12-22T19:12:04Z", "2026-12-22T19:02:04Z", null, "2026-12-18T10:00:00Z"]) {
    const { avisos, client } = banco(ultima);
    assertEquals([await noticeOutage(client, AGORA), avisos.length], [0, 0]);
  }
});

Deno.test("aviso já dado conta como avisado; aviso que não grava é sinalizado", async () => {
  assertEquals(await noticeOutage(banco("2026-12-22T18:17:03Z", { erroAoAvisar: "23505" }).client, AGORA), 2);
  assertEquals(await noticeOutage(banco("2026-12-22T18:17:03Z", { erroAoAvisar: "53300" }).client, AGORA), -1);
  assertEquals(await noticeOutage(banco("2026-12-22T18:17:03Z", { pessoas: [] }).client, AGORA), -1);
});

Deno.test("consulta ao banco que não responde falha no prazo; arquivo e tempo real não têm prazo", async () => {
  const visto: [string, boolean][] = [];
  const presa: typeof fetch = (input, init) => new Promise((ok, erro) => {
    visto.push([new URL(String(input)).pathname, !!init?.signal]);
    if (!init?.signal) return ok(new Response("ok"));
    init.signal.addEventListener("abort", () => erro(init.signal!.reason), { once: true });
  });
  const f = dbTimeoutFetch(30, presa);
  await assertRejects(() => f("https://x.supabase.co/rest/v1/rpc/ingest_inbound_message", { method: "POST" }), DOMException);
  await f("https://x.supabase.co/storage/v1/object/whatsapp-media/a");
  await f(new URL("https://x.supabase.co/realtime/v1/api/broadcast"));
  assertEquals(visto, [["/rest/v1/rpc/ingest_inbound_message", true], ["/storage/v1/object/whatsapp-media/a", false], ["/realtime/v1/api/broadcast", false]]);
  const chamador = new AbortController(); chamador.abort(new Error("quem chamou desistiu"));
  await assertRejects(() => dbTimeoutFetch(10_000, (_i, init) => Promise.reject(init!.signal!.reason))("https://x.supabase.co/rest/v1/a", { signal: chamador.signal }), Error, "desistiu");
});
