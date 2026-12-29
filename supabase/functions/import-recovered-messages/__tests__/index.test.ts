// Recuperação de mensagem: rodada registrada, comparação só por assinatura, conta que fecha e aviso que
// alguém recebe. Banco em memória; as regras do banco têm prova própria no banco de teste.
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { cabecalhosAssinados } from "../../_shared/promo-tarefas/assinatura.ts";
import { type FinishReport, handleImportRecoveredMessages, RecoveryRefused, type RecoveryPorts } from "../index.ts";
import { matchConversation, type StoredItem, textHash } from "../match.ts";

const AGORA = new Date("2026-12-28T13:00:00Z");
const SEGREDO = "segredo-das-mensagens";
const RODADA = "11111111-1111-4111-8111-111111111111";
const HORA = Date.parse("2026-12-22T18:30:00Z");
const quando = (segundos: number) => new Date(HORA + segundos * 1000).toISOString();
const copia = (id: string, s: number, tipo = "text", texto = "", has_file = false) =>
  ({ source_id: id, created_at: quando(s), message_type: tipo, text_hash: textHash(texto), has_file });
const nosso = (id: string, s: number, tipo = "text", content = "", media_url: string | null = null): StoredItem =>
  ({ id, created_at: quando(s), message_type: tipo, content, media_url });
const GUARDADO = "https://x.supabase.co/storage/v1/object/public/whatsapp-media/c1/a.pdf";
const falta = (source_id: string, paired_ids: string[] = []) => ({ source_id, paired_ids });

function mundo() {
  const estado = {
    noZapp: [] as StoredItem[], janela: [] as string[], recebidas: [] as Record<string, unknown>[], avisos: [] as { chave: string; texto: string }[],
    relatorio: null as FinishReport | null, gravadasNoBanco: 0, admins: 1, recusa: null as RecoveryRefused | null, inicio: null as unknown,
  };
  const ports: RecoveryPorts = {
    start: (i) => { if (estado.recusa) return Promise.reject(estado.recusa); estado.inicio = i; return Promise.resolve(RODADA); },
    loadRun: (id) => Promise.resolve(id === RODADA ? { source: "whaticket", started_at: AGORA.toISOString(), report: estado.relatorio } : null),
    conversationMessages: (_p, de, ate) => { estado.janela.push(de, ate); return Promise.resolve(estado.noZapp); },
    importMessage: (m) => {
      if (estado.recusa) return Promise.reject(estado.recusa);
      estado.recebidas.push(m); estado.gravadasNoBanco += 1;
      return Promise.resolve({ message_id: RODADA, outcome: "recuperada" });
    },
    finish: (_id, r) => { const closed = !estado.relatorio; estado.relatorio ??= r; return Promise.resolve({ closed, recovered: estado.gravadasNoBanco }); },
    notifyAdmins: (chave, texto) => { if (estado.admins > 0) estado.avisos.push({ chave, texto }); return Promise.resolve(estado.admins); },
  };
  const chama = async (
    corpo: Record<string, unknown>,
    opcoes: { segredo?: string; secrets?: string[] } = {},
  ): Promise<{ codigo: number; status?: string; [campo: string]: unknown }> => {
    const body = JSON.stringify(corpo);
    const headers = await cabecalhosAssinados(opcoes.segredo ?? SEGREDO, body, AGORA.getTime());
    const res = await handleImportRecoveredMessages(new Request("https://x/f", { method: "POST", body, headers }), { ports, now: AGORA, secrets: opcoes.secrets ?? [SEGREDO] });
    return { codigo: res.status, ...(await res.json()) as Record<string, unknown> };
  };
  return { estado, chama };
}
const INICIO = { action: "start", source: "whaticket", source_phone: "551140000000", from: quando(-86400), to: quando(0), max_messages: 200 };
const MENSAGEM = { action: "message", run_id: RODADA, source_id: "w-1", phone: "5511988887777", name: "Maria", content: "bom dia", message_type: "text", created_at: quando(0) };
const FIM = { action: "finish", run_id: RODADA, total: 900, present: 900, missing: 0, not_checked: 0, recovered: 0, already: 0, pending: 0 };

Deno.test("comparação: acha o que falta e não acusa o que só chegou com outra hora ou outro jeito", () => {
  assertEquals(matchConversation(
    [copia("igual", 0, "text", "Bom dia"), copia("atrasada", 400, "text", "Segue o PEDIDO"), copia("falta", 500, "text", "oi"),
      copia("editada", 900, "text", "texto antigo"), copia("produto", 1200, "text", "Caneca")],
    [nosso("a", 1, "text", "bom  dia"), nosso("b", -300, "text", "segue o pedido"), nosso("d", 902, "text", "texto novo"), nosso("e", 1201, "image", "[Imagem]", GUARDADO)],
  ), { missing: [falta("falta", ["a", "b", "d", "e"])], missing_doubtful: [], without_file: [], doubtful: 0 });
});

Deno.test("comparação: dos dois 'ok', falta o que não tem par no horário, e o outro vai junto como já casado", () => {
  const copias = [copia("10h00", 0, "text", "ok"), copia("10h20", 1200, "text", "ok")];
  assertEquals(matchConversation(copias, [nosso("z", 1201, "text", "ok")]).missing, [falta("10h00", ["z"])]);
  assertEquals(matchConversation(copias, [nosso("z", 1, "text", "ok")]).missing, [falta("10h20", ["z"])]);
  assertEquals(matchConversation(copias, [nosso("y", 0, "text", "ok"), nosso("z", 1200, "text", "ok")]).missing, []);
});

Deno.test("comparação: quando as duas estão no Zapp, nenhuma é dada como perdida por causa da ordem", () => {
  // A cópia marca 0 e 20 min; o Zapp, 11 e 45. O par mais próximo (20 com 11) deixaria a primeira sem nenhum.
  const copias = [copia("a", 0, "text", "ok"), copia("b", 1200, "text", "ok")];
  assertEquals(matchConversation(copias, [nosso("x", 660, "text", "ok"), nosso("y", 2700, "text", "ok")]).missing, []);
});

Deno.test("comparação: falta uma foto no meio de outras: vai para dúvida, nunca é adivinhada", () => {
  const fotos = [0, 2, 4].map((s) => copia(`f${s}`, s, "image", "", true));
  const com = (...segundos: number[]) => matchConversation(fotos, segundos.map((s) => nosso(`z${s}`, s, "image", "[Imagem]", GUARDADO)));
  for (const r of [com(0, 4), com(0, 2), com(1, 3), com(3)]) assertEquals([r.missing.length, r.missing_doubtful.length > 0], [0, true]);
  // Nenhuma chegou, ou a vizinha é reconhecida pelo nome: não há o que adivinhar.
  assertEquals([com().missing.length, com().missing_doubtful.length], [3, 0]);
  const docs = matchConversation([copia("a", 0, "document", "a.pdf"), copia("b", 2, "document", "b.pdf")], [nosso("z", 1, "document", "b.pdf")]);
  assertEquals([docs.missing.map((m) => m.source_id), docs.missing_doubtful], [["a"], []]);
});

Deno.test("comparação: 3.000 iguais seguidas não derrubam a conferência", () => {
  const copias = Array.from({ length: 3000 }, (_, i) => copia(`c${i}`, i, "text", "ok"));
  const r = matchConversation(copias, copias.slice(1).map((c, i) => ({ ...nosso(`n${i}`, 0, "text", "ok"), created_at: c.created_at })));
  assertEquals([r.missing.length, r.missing_doubtful.length], [0, 1]);
});

Deno.test("comparação: o mesmo texto repetido em segundos pode ser a cópia em dobro: uma pessoa decide", () => {
  const r = (s: number) => matchConversation([copia("a", 0, "text", "ok"), copia("b", s, "text", "ok")], [nosso("z", 0, "text", "ok")]);
  assertEquals([r(1).missing, r(1).missing_doubtful], [[], [falta("b", ["z"])]]);
  assertEquals([r(60).missing, r(60).missing_doubtful], [[falta("b", ["z"])], []]);
});

Deno.test("comparação: 450 iguais em sequência, com duas faltando, faltam exatamente duas", () => {
  const copias = Array.from({ length: 450 }, (_, i) => copia(`c${i}`, i * 40, "text", "ok"));
  const nossas = copias.filter((_, i) => i !== 100 && i !== 399).map((c, i) => ({ ...nosso(`n${i}`, 0, "text", "ok"), created_at: c.created_at }));
  assertEquals(matchConversation(copias, nossas).missing.map((m) => m.source_id), ["c100", "c399"]);
});

Deno.test("comparação: arquivo que falta só é apontado quando há uma candidata; em rajada, uma pessoa decide", () => {
  const link = "https://mmg.whatsapp.net/1";
  assertEquals(matchConversation([copia("d", 0, "document", "a.pdf", true)], [nosso("m", 0, "document", "a.pdf", link)]),
    { missing: [], missing_doubtful: [], without_file: [{ source_id: "d", message_id: "m" }], doubtful: 0 });
  assertEquals(matchConversation([copia("d", 0, "document", "a.pdf", true)], [nosso("m", 0, "document", "a.pdf", GUARDADO)]).without_file, []);
  const rajada = matchConversation([copia("i1", 0, "image", "", true), copia("i2", 2, "image", "", true)],
    [nosso("m1", 0, "image", "[Imagem]", null), nosso("m2", 2, "image", "[Imagem]", GUARDADO)]);
  assertEquals([rajada.missing, rajada.without_file, rajada.doubtful], [[], [], 1]);
});

Deno.test("rodada inteira: abre, compara, grava e fecha a conta", async () => {
  const { estado, chama } = mundo();
  assertEquals(await chama(INICIO), { codigo: 200, status: "aberta", run_id: RODADA });
  estado.noZapp.push(nosso(RODADA, 0, "text", "ok"));
  const comparada = await chama({ action: "check", run_id: RODADA, phone: "5511988887777", items: [copia("1", 0, "text", "ok"), copia("2", 60, "text", "ok")] });
  assertEquals(comparada, { codigo: 200, status: "comparado", missing: [falta("2", [RODADA])], missing_doubtful: [], without_file: [], doubtful: 0 });
  assertEquals(estado.janela, [quando(-1800), quando(60 + 1800)]);
  assertEquals((await chama({ ...MENSAGEM, source_id: "2", paired_ids: [RODADA] })).status, "recuperada");
  assertEquals(estado.recebidas[0].paired_ids, [RODADA]);
  assertEquals((await chama({ ...FIM, total: 2, present: 1, missing: 1, recovered: 1 })).status, "avisado");
  assertEquals(estado.avisos, [{ chave: `message-recovery:${RODADA}`, texto: "1 mensagem de cliente não tinha chegado ao Zapp: 1 recuperada na hora original, 0 já haviam entrado, 0 ainda faltam." }]);
  assertEquals((await chama({ action: "check", run_id: RODADA, phone: "5511988887777", items: [copia("1", 0)] })).status, "rodada_encerrada");
});

Deno.test("relatório que não soma é recusado", async () => {
  const { estado, chama } = mundo();
  for (const ruim of [{ total: 901 }, { missing: 3, total: 903 }, { not_checked: 5 }, { recovered: 1 }]) assertEquals((await chama({ ...FIM, ...ruim })).codigo, 422);
  assertEquals(estado.relatorio === null, true);
});

Deno.test("só o dia inteiro conferido e certo fica sem aviso", async () => {
  const caso = async (r: Record<string, unknown>): Promise<(string | null | undefined)[]> => { const m = mundo(); const status = (await m.chama({ ...FIM, ...r })).status; return [status, m.estado.avisos[0]?.texto ?? null]; };
  assertEquals(await caso({}), ["nada_a_avisar", null]);
  assertEquals(await caso({ total: 0, present: 0 }), ["avisado", "A conferência de mensagens não encontrou nada para conferir."]);
  assertEquals(await caso({ total: 903, not_checked: 3 }), ["avisado", "3 mensagens não puderam ser conferidas."]);
  assertEquals(await caso({ total: 0, present: 0, problem: "a cópia não está em dia" }), ["avisado_com_problema", "A conferência de mensagens não terminou: a cópia não está em dia."]);
  assertEquals(await caso({ total: 905, missing: 5, already: 2, pending: 3 }), ["avisado", "5 mensagens de cliente não tinham chegado ao Zapp: 0 recuperadas na hora original, 2 já haviam entrado, 3 ainda faltam."]);
});

Deno.test("relatório que diz mais do que o banco gravou vira problema", async () => {
  const { estado, chama } = mundo();
  assertEquals((await chama({ ...FIM, total: 902, missing: 2, recovered: 2 })).status, "avisado_com_problema");
  assertEquals(estado.avisos[0].texto.includes("diz 2 recuperadas e o banco gravou 0"), true);
});

Deno.test("sem ninguém para avisar, a rodada termina em erro", async () => {
  const { estado, chama } = mundo();
  estado.admins = 0;
  assertEquals((await chama({ ...FIM, total: 901, missing: 1, pending: 1 })).codigo, 500);
});

Deno.test("recusas do banco chegam com nome e sem repetir", async () => {
  const { estado, chama } = mundo();
  estado.recusa = new RecoveryRefused("teto_da_rodada", 409, "x");
  assertEquals(await chama(MENSAGEM), { codigo: 409, status: "teto_da_rodada" });
  assertEquals((await chama(INICIO)).codigo, 409);
  assertEquals((await chama({ ...MENSAGEM, run_id: RODADA.replace("1", "2") })).status, "rodada_inexistente");
});

Deno.test("rodada que nem abriu também avisa alguém", async () => {
  const { estado, chama } = mundo();
  assertEquals((await chama({ action: "alert", problem: "a cópia não está em dia" })).status, "avisado_com_problema");
  assertEquals(estado.avisos[0].texto, "A conferência de mensagens não começou: a cópia não está em dia.");
  estado.admins = 0;
  assertEquals((await chama({ action: "alert", problem: "x" })).codigo, 500);
});

Deno.test("segredo próprio: o da mídia não serve, e sem segredo está desligada", async () => {
  const { estado, chama } = mundo();
  assertEquals((await chama(MENSAGEM, { segredo: "segredo-da-midia" })).codigo, 401);
  assertEquals((await chama(MENSAGEM, { secrets: [] })).codigo, 503);
  assertEquals(estado.recebidas.length, 0);
});

Deno.test("pedido fora do contrato é recusado antes do banco", async () => {
  const { estado, chama } = mundo();
  for (const ruim of [{ phone: "120363@g.us" }, { created_at: "ontem" }, { message_type: "sticker" }, { content: " " }, { extra: 1 }, { paired_ids: ["x"] }]) {
    assertEquals((await chama({ ...MENSAGEM, ...ruim })).codigo, 422);
  }
  assertEquals((await chama({ ...INICIO, max_messages: 5000 })).codigo, 422);
  assertEquals(estado.recebidas.length, 0);
});
