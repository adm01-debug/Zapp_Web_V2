/**
 * IA-062 — histórico do período buscado no servidor.
 *
 * Antes a análise "dos últimos 30 dias" via só as mensagens carregadas na tela.
 * Estes testes provam a leitura no banco (paginação, teto, ordem, tetos de
 * contexto, mascaramento, erro propagado) e o contrato do schema (corpo sem
 * `messages` só quando o servidor tem como buscar).
 */
import { assert, assertEquals, assertFalse, assertRejects } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { conteudoDoTurno, loadPeriodMessages, resolvePeriodSince } from "../ai-conversation-pipeline.ts";
import { AiConversationAnalysisSchema, CONTEXT_LIMITS } from "../schemas.ts";

const CONTATO = "33333333-3333-4333-8333-333333333333";
const DESDE = "2026-11-01T03:00:00.000Z";

type Row = { id: string; sender: string; content: string; message_type: string; created_at: string };
type Call = { table: string; filters: Array<[string, ...unknown[]]>; range?: [number, number] };

/** Linhas do mais NOVO para o mais antigo (como o banco devolve com `order desc`). */
function linhas(n: number, conteudo: (i: number) => string = (i) => `msg ${i}`): Row[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `m${i}`,
    sender: i % 2 === 0 ? "contact" : "agent",
    content: conteudo(i),
    message_type: "text",
    created_at: new Date(Date.UTC(2026, 10, 30) - i * 60_000).toISOString(),
  }));
}

function clienteFalso(rows: Row[], erro?: { message: string }) {
  const calls: Call[] = [];
  const client = {
    from(table: string) {
      const call: Call = { table, filters: [] };
      calls.push(call);
      const q = {
        select: (...a: unknown[]) => { call.filters.push(["select", ...a]); return q; },
        eq: (...a: unknown[]) => { call.filters.push(["eq", ...a]); return q; },
        gte: (...a: unknown[]) => { call.filters.push(["gte", ...a]); return q; },
        or: (...a: unknown[]) => { call.filters.push(["or", ...a]); return q; },
        in: (...a: unknown[]) => { call.filters.push(["in", ...a]); return q; },
        order: (...a: unknown[]) => { call.filters.push(["order", ...a]); return q; },
        range: (from: number, to: number) => {
          call.range = [from, to];
          return Promise.resolve(erro ? { data: null, error: erro } : { data: rows.slice(from, to + 1), error: null });
        },
      };
      return q;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

Deno.test("pagina de 100 em 100 até o teto de 200 e devolve em ordem cronológica", async () => {
  const { client, calls } = clienteFalso(linhas(350));
  const turns = await loadPeriodMessages(client, CONTATO, DESDE);
  assertEquals(turns.length, 200);
  assertEquals(calls.map((c) => c.range), [[0, 99], [100, 199]]);
  // A mais antiga das 200 mais novas vem primeiro; a mais nova por último.
  assertEquals(turns[0].content, "msg 199");
  assertEquals(turns[199].content, "msg 0");
  assert(Date.parse(turns[0].created_at!) < Date.parse(turns[199].created_at!));
});

Deno.test("consulta filtra contato, corte, apagadas e remetente, do mais novo ao mais antigo", async () => {
  const { client, calls } = clienteFalso(linhas(7));
  const turns = await loadPeriodMessages(client, CONTATO, DESDE);
  assertEquals(turns.length, 7);
  assertEquals(calls.length, 1, "página incompleta encerra a paginação");
  const f = calls[0].filters;
  assertEquals(calls[0].table, "messages");
  assert(f.some(([op, col, v]) => op === "eq" && col === "contact_id" && v === CONTATO));
  assert(f.some(([op, col, v]) => op === "gte" && col === "created_at" && v === DESDE));
  assert(f.some(([op, v]) => op === "or" && v === "is_deleted.is.null,is_deleted.eq.false"));
  assert(f.some(([op, col]) => op === "in" && col === "sender"));
  assert(f.some(([op, col, opts]) => op === "order" && col === "created_at" && (opts as { ascending: boolean }).ascending === false));
});

Deno.test("trunca cada mensagem e descarta as mais ANTIGAS acima do teto agregado", async () => {
  const grande = "x".repeat(CONTEXT_LIMITS.maxSingleMessageChars + 500);
  const { client } = clienteFalso(linhas(30, () => grande));
  const turns = await loadPeriodMessages(client, CONTATO, DESDE);
  const cabem = Math.floor(CONTEXT_LIMITS.maxTotalChars / CONTEXT_LIMITS.maxSingleMessageChars);
  assertEquals(turns.length, cabem);
  assert(turns.every((t) => t.content!.length === CONTEXT_LIMITS.maxSingleMessageChars));
  const total = turns.reduce((s, t) => s + t.content!.length, 0);
  assert(total <= CONTEXT_LIMITS.maxTotalChars);
  // Ficaram as mais novas: a última devolvida é a mais nova do banco.
  assertEquals(turns[turns.length - 1].created_at, linhas(1)[0].created_at);
});

Deno.test("mascara CPF e cartão antes de devolver", async () => {
  const { client } = clienteFalso(linhas(5, (i) => (i === 0 ? "cpf 123.456.789-09 cartão 4111 1111 1111 1111" : "ok")));
  const turns = await loadPeriodMessages(client, CONTATO, DESDE);
  const ultima = turns[turns.length - 1].content!;
  assertFalse(ultima.includes("123.456.789-09"));
  assertFalse(ultima.includes("4111 1111 1111 1111"));
  assert(ultima.includes("**** **** **** ****"));
});

Deno.test("erro do banco é lançado, nunca vira lista vazia", async () => {
  const { client } = clienteFalso([], { message: "permission denied" });
  await assertRejects(() => loadPeriodMessages(client, CONTATO, DESDE), Error, "permission denied");
});

Deno.test("resolvePeriodSince usa o corte do cliente e cai para agora - dias quando inválido", () => {
  const agora = new Date("2026-12-01T15:00:00.000Z");
  assertEquals(resolvePeriodSince(7, "2026-11-24T03:00:00.000Z", agora), "2026-11-24T03:00:00.000Z");
  assertEquals(resolvePeriodSince(7, undefined, agora), "2026-11-24T15:00:00.000Z");
  assertEquals(resolvePeriodSince(7, "lixo", agora), "2026-11-24T15:00:00.000Z");
  // Mais de um ano atrás não é aceito do cliente.
  assertEquals(resolvePeriodSince(7, "2020-01-01T00:00:00.000Z", agora), "2026-11-24T15:00:00.000Z");
});

Deno.test("schema: sem messages é aceito só com contactId + periodDays", () => {
  assert(AiConversationAnalysisSchema.safeParse({ contactId: CONTATO, periodDays: 30, periodStart: DESDE }).success);
  assertFalse(AiConversationAnalysisSchema.safeParse({ contactId: CONTATO }).success);
  assertFalse(AiConversationAnalysisSchema.safeParse({ periodDays: 30 }).success);
  assertFalse(AiConversationAnalysisSchema.safeParse({ messages: [{}, {}] }).success);
  assert(AiConversationAnalysisSchema.safeParse({ messages: [{}, {}, {}, {}, {}] }).success);
  assertFalse(AiConversationAnalysisSchema.safeParse({ contactId: CONTATO, periodDays: 30, periodStart: "ontem" }).success);
});

Deno.test("IA-139: o recorte do periodo leva transcricao, nome de documento e legenda ao enriquecimento", async () => {
  const rows: Row[] = [
    { id: "m3", sender: "agent", content: "segue", message_type: "text", created_at: "2026-12-01T10:03:00.000Z" },
    { id: "m2", sender: "contact", content: "[audio]", message_type: "audio", created_at: "2026-12-01T10:02:00.000Z" },
    { id: "m1", sender: "contact", content: "[Documento]", message_type: "document", created_at: "2026-12-01T10:01:00.000Z" },
    { id: "m0", sender: "contact", content: "[Imagem]", message_type: "image", created_at: "2026-12-01T10:00:00.000Z" },
  ] as unknown as Row[];
  const midia: Record<string, { transcription: string | null; media_filename: string | null; caption: string | null }> = {
    m2: { transcription: "quero o pedido 4471 para sexta", media_filename: null, caption: null },
    m1: { transcription: null, media_filename: "pedido-4471.pdf", caption: null },
    m0: { transcription: null, media_filename: null, caption: "foto da peca pronta" },
  };
  const comMidia = rows.map((r) => ({
    ...r,
    ...(midia[r.id] ?? { transcription: null, media_filename: null, caption: null }),
  }));
  const { client, calls } = clienteFalso(comMidia as unknown as Row[]);
  const turns = await loadPeriodMessages(client, CONTATO, DESDE);
  const selecao = String(calls[0].filters[0][1]);
  for (const coluna of ["transcription", "caption", "media_filename"]) {
    assert(selecao.includes(coluna), `a consulta precisa ler ${coluna}`);
  }
  const porId = new Map(turns.map((t) => [t.id, t.content!]));
  assert(porId.get("m2")!.includes("quero o pedido 4471"));
  assert(porId.get("m1")!.includes("pedido-4471.pdf"));
  assert(porId.get("m0")!.includes("foto da peca pronta"));
  assertEquals(porId.get("m3"), "segue", "texto puro passa inalterado");
});

Deno.test("IA-139: sem midia gravada o turno volta ao content original (sem inventar texto)", () => {
  assertEquals(conteudoDoTurno({ content: "[audio]", message_type: "audio", transcription: null }), "[audio]");
  assertEquals(conteudoDoTurno({ content: "[Documento]", message_type: "document", media_filename: "  " }), "[Documento]");
  assertEquals(conteudoDoTurno({ content: "[Imagem]", message_type: "image", caption: null }), "[Imagem]");
  assertEquals(conteudoDoTurno({ content: "oi", message_type: "text" }), "oi");
});
