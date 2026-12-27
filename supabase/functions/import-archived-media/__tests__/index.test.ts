// Recuperação de mídia a partir da cópia: só entra o que falta, só com a assinatura certa, e o
// arquivo só é ligado à mensagem depois de relido e conferido. Banco e Storage em memória.
import { assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createHash } from "node:crypto";
import { cabecalhosAssinados } from "../../_shared/promo-tarefas/assinatura.ts";
import { type ArchivedMessage, digestStream, handleImportArchivedMedia, type ImportPorts } from "../index.ts";

const AGORA = new Date("2026-12-28T13:00:00Z");
const SEGREDO = "segredo-de-teste";
const ID = "11111111-1111-4111-8111-111111111111";
const LINK = "https://mmg.whatsapp.net/v/1_n.enc?oe=1";
const PDF = new TextEncoder().encode("%PDF-1.7\n" + "x".repeat(5000));
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const fluxo = (b: Uint8Array) => new Blob([b as BlobPart]).stream() as ReadableStream<Uint8Array>;

function mundo(mensagem: Partial<ArchivedMessage> = {}) {
  const row: ArchivedMessage = {
    id: ID, contact_id: "c1", message_type: "document", external_id: "3EB0/A1", media_url: LINK, is_deleted: false,
    media_meta: { outra: 1, arquivo: { status: "nao_guardado" } }, ...mensagem,
  };
  const arquivos = new Map<string, { dados: Uint8Array; tipo: string }>();
  const estado = { row: row as ArchivedMessage & Record<string, unknown>, gravacoes: 0, trocaNoMeio: false };
  const recebidas: Record<string, unknown>[] = [];
  const ports: ImportPorts = {
    importMessage: (m) => {
      const antes = recebidas.some((r) => r.source_id === m.source_id);
      if (!antes) recebidas.push({ ...m });
      return Promise.resolve({ message_id: ID, outcome: antes ? "ja_importada" : "recuperada" });
    },
    loadMessage: (id) => Promise.resolve(id === ID ? { ...estado.row } : null),
    findObject: (b, p) => {
      const a = arquivos.get(`${b}/${p}`);
      return Promise.resolve(a ? { size: a.dados.length, contentType: a.tipo } : null);
    },
    createUpload: (b, p) => Promise.resolve(`${b}/${p}`),
    digestObject: (b, p) => digestStream(fluxo(arquivos.get(`${b}/${p}`)!.dados)),
    publicUrl: (b, p) => `https://x.supabase.co/storage/v1/object/public/${b}/${p}`,
    updateMessage: (lida, valores) => {
      if (estado.trocaNoMeio) estado.row.media_url = "https://x.supabase.co/storage/v1/object/public/whatsapp-media/c1/outro.pdf";
      if (estado.row.media_url !== lida.media_url) return Promise.resolve(false);
      Object.assign(estado.row, valores);
      estado.gravacoes += 1;
      return Promise.resolve(true);
    },
  };
  const chama = async (corpo: Record<string, unknown>, opcoes: { segredo?: string; secrets?: string[]; quando?: Date } = {}) => {
    const body = JSON.stringify(corpo);
    const headers = await cabecalhosAssinados(opcoes.segredo ?? SEGREDO, body, (opcoes.quando ?? AGORA).getTime());
    const res = await handleImportArchivedMedia(new Request("https://x/f", { method: "POST", body, headers }), {
      ports, now: AGORA, secrets: opcoes.secrets ?? [SEGREDO],
    });
    return { codigo: res.status, ...(await res.json()) as { status?: string; upload_url?: string; content_type?: string } };
  };
  return { estado, arquivos, chama, recebidas };
}
const pedido = (action: string, dados: Uint8Array = PDF, resto: Record<string, unknown> = {}) => ({
  action, message_id: ID, source: "whaticket", source_id: "abc-1", sha256: sha(dados), bytes: dados.length,
  file_name: "Orçamento final.PDF", mimetype: "application/pdf", ...resto,
});

Deno.test("prepara, recebe, confere e liga: o link original e o resto dos metadados ficam", async () => {
  const { estado, arquivos, chama } = mundo();
  const preparo = await chama(pedido("prepare"));
  assertEquals([preparo.codigo, preparo.status, preparo.content_type], [200, "enviar", "application/pdf"]);
  assertMatch(preparo.upload_url!, /^whatsapp-media\/c1\/document\/3EB0A1-[0-9a-f]{16}\.pdf$/);
  assertEquals(estado.gravacoes, 0);
  arquivos.set(preparo.upload_url!, { dados: PDF, tipo: "application/pdf" });
  assertEquals((await chama(pedido("confirm"))).status, "recuperado");
  assertMatch(estado.row.media_url!, /\/storage\/v1\/object\/public\/whatsapp-media\/c1\/document\/3EB0A1-/);
  assertEquals(estado.row.media_size, PDF.length);
  assertEquals(estado.row.media_meta, {
    outra: 1,
    recuperacao: { status: "recuperado", origem: "whaticket", origem_id: "abc-1", sha256: sha(PDF), em: AGORA.toISOString(), link_original: LINK },
  });
});

Deno.test("rodar de novo não duplica nem troca nada", async () => {
  const { estado, arquivos, chama } = mundo();
  const preparo = await chama(pedido("prepare"));
  arquivos.set(preparo.upload_url!, { dados: PDF, tipo: "application/pdf" });
  assertEquals((await chama(pedido("prepare"))).status, "ja_enviado"); // caiu depois do envio: continua daqui
  await chama(pedido("confirm"));
  for (const acao of ["prepare", "confirm"]) assertEquals((await chama(pedido(acao))).status, "ja_guardado");
  assertEquals((await chama({ action: "record", message_id: ID, source: "whaticket", result: "erro" })).status, "ja_guardado");
  assertEquals([estado.gravacoes, arquivos.size], [1, 1]);
});

Deno.test("arquivo trocado, cortado, cifrado ou com outro tipo não é ligado à mensagem", async () => {
  const outro = PDF.slice(); outro[3000] = 0;
  const cifrado = new Uint8Array(5009).fill(0x9a);
  const casos: [Uint8Array, string, Uint8Array, string][] = [
    [PDF, "application/pdf", outro, "assinatura_diferente"],
    [PDF, "application/pdf", PDF.slice(0, 900), "tamanho_diferente"],
    [PDF, "text/html", PDF, "tipo_diferente"],
    [cifrado, "application/pdf", cifrado, "formato_diferente"],
  ];
  for (const [anunciado, tipo, enviado, esperado] of casos) {
    const { estado, arquivos, chama } = mundo();
    const preparo = await chama(pedido("prepare", anunciado));
    arquivos.set(preparo.upload_url!, { dados: enviado, tipo });
    const fim = await chama(pedido("confirm", anunciado));
    assertEquals([fim.codigo, fim.status, estado.gravacoes, estado.row.media_url], [409, esperado, 0, LINK]);
  }
  const { chama } = mundo();
  assertEquals((await chama(pedido("confirm"))).status, "arquivo_ausente");
});

Deno.test("se outro caminho guardou antes, o dele fica", async () => {
  const { estado, arquivos, chama } = mundo();
  const preparo = await chama(pedido("prepare"));
  arquivos.set(preparo.upload_url!, { dados: PDF, tipo: "application/pdf" });
  estado.trocaNoMeio = true;
  assertEquals((await chama(pedido("confirm"))).status, "mudou_no_caminho");
  assertMatch(estado.row.media_url!, /outro\.pdf$/);
});

Deno.test("sem segredo está desligada; assinatura errada ou velha é recusada", async () => {
  const { estado, chama } = mundo();
  assertEquals((await chama(pedido("prepare"), { secrets: [] })).codigo, 503);
  assertEquals((await chama(pedido("prepare"), { segredo: "outro" })).codigo, 401);
  assertEquals((await chama(pedido("prepare"), { quando: new Date(AGORA.getTime() - 10 * 60_000) })).codigo, 401);
  assertEquals(estado.gravacoes, 0);
});

Deno.test("não mexe em mensagem apagada, de texto, sem contato ou inexistente", async () => {
  assertEquals((await mundo({ is_deleted: true }).chama(pedido("prepare"))).status, "apagada");
  assertEquals((await mundo({ message_type: "text" }).chama(pedido("prepare"))).status, "tipo_recusado");
  assertEquals((await mundo({ contact_id: null }).chama(pedido("prepare"))).status, "tipo_recusado");
  assertEquals((await mundo().chama(pedido("prepare", PDF, { message_id: ID.replace("1", "2") }))).codigo, 404);
});

Deno.test("mídia sem endereço também volta; áudio vai para a pasta de áudio", async () => {
  const ogg = new TextEncoder().encode("OggS" + "x".repeat(200));
  const { estado, arquivos, chama } = mundo({ message_type: "audio", media_url: null, media_meta: null });
  const corpo = { file_name: "a.ogg", mimetype: null };
  const preparo = await chama(pedido("prepare", ogg, corpo));
  assertMatch(preparo.upload_url!, /^audio-messages\/c1\/audio\/3EB0A1-[0-9a-f]{16}\.ogg$/);
  arquivos.set(preparo.upload_url!, { dados: ogg, tipo: "audio/ogg" });
  assertEquals((await chama(pedido("confirm", ogg, corpo))).status, "recuperado");
  assertEquals((estado.row.media_meta?.recuperacao as { link_original: unknown }).link_original, null);
});

Deno.test("resultado sem arquivo fica registrado sem apagar o que havia", async () => {
  const { estado, chama } = mundo();
  assertEquals((await chama({ action: "record", message_id: ID, source: "whaticket", result: "em_duvida" })).status, "registrado");
  assertEquals(estado.row.media_url, LINK);
  assertEquals(estado.row.media_meta, {
    outra: 1, arquivo: { status: "nao_guardado" }, recuperacao: { status: "em_duvida", origem: "whaticket", em: AGORA.toISOString() },
  });
});

Deno.test("nome com caminho ou página ativa não vira caminho nem tipo", async () => {
  const { chama } = mundo();
  const preparo = await chama(pedido("prepare", PDF, { file_name: "../../x/pagina.html", mimetype: "text/html" }));
  assertMatch(preparo.upload_url!, /^whatsapp-media\/c1\/document\/3EB0A1-[0-9a-f]{16}\.html$/);
  assertEquals(preparo.content_type, "application/octet-stream");
});

Deno.test("mensagem que faltava entra com a data original e devolve o id para o anexo", async () => {
  const { chama, recebidas, estado } = mundo();
  const mensagem = {
    action: "message", source: "whaticket", source_id: "w-1", connection_id: ID, phone: "5511988887777", name: "Maria",
    content: "bom dia", message_type: "text", created_at: "2026-12-22T18:30:00.000Z",
  };
  const primeira = await chama(mensagem) as { status?: string; message_id?: string; codigo: number };
  assertEquals([primeira.codigo, primeira.status, primeira.message_id], [200, "recuperada", ID]);
  assertEquals((await chama(mensagem)).status, "ja_importada");
  const { action: _a, ...gravada } = mensagem;
  assertEquals(recebidas, [gravada]);
  assertEquals(estado.gravacoes, 0);
  for (const ruim of [{ phone: "120363@g.us" }, { created_at: "ontem" }, { message_type: "sticker" }, { content: " " }, { extra: 1 }]) {
    assertEquals((await chama({ ...mensagem, source_id: "w-2", ...ruim })).codigo, 422);
  }
  assertEquals(recebidas.length, 1);
});
