/**
 * IA-139 (item 2) - o webhook precisa guardar nome do arquivo e legenda da midia.
 *
 * `parseMessageContent` devolve so `content`, e em documento o `content` e o NOME
 * do arquivo. A legenda ("segue o boleto de janeiro") se perdia: a analise do
 * periodo (`conteudoDoTurno`) le `caption`/`media_filename` da mensagem gravada.
 * Fixtures sinteticas no formato v2/Baileys.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseMessageContent } from "../evolution-media.ts";

const parse = (message: Record<string, unknown>) => parseMessageContent(message, {});

Deno.test("IA-139: documento com legenda preserva nome do arquivo E legenda", () => {
  const r = parse({
    documentMessage: { fileName: "boleto-janeiro.pdf", caption: "segue o boleto de janeiro", mimetype: "application/pdf" },
  });
  assertEquals(r.messageType, "document");
  assertEquals(r.content, "boleto-janeiro.pdf");
  assertEquals(r.mediaFilename, "boleto-janeiro.pdf");
  assertEquals(r.caption, "segue o boleto de janeiro");
});

Deno.test("IA-139: documento com legenda e sem fileName nao perde a legenda", () => {
  const r = parse({ documentMessage: { caption: "contrato assinado" } });
  assertEquals(r.messageType, "document");
  assertEquals(r.content, "contrato assinado");
  assertEquals(r.caption, "contrato assinado");
  assertEquals(r.mediaFilename, null);
});

Deno.test("IA-139: imagem com legenda leva caption e mediaFilename", () => {
  const r = parse({ imageMessage: { caption: "foto do produto", fileName: "produto.jpg", url: "https://cdn/x.enc" } });
  assertEquals(r.messageType, "image");
  assertEquals(r.content, "foto do produto");
  assertEquals(r.caption, "foto do produto");
  assertEquals(r.mediaFilename, "produto.jpg");
});

Deno.test("IA-139: documentWithCaptionMessage (v2) leva nome e legenda do interno", () => {
  const r = parse({
    documentWithCaptionMessage: { message: { documentMessage: { fileName: "nf.pdf", caption: "nota fiscal" } } },
  });
  assertEquals(r.messageType, "document");
  assertEquals(r.mediaFilename, "nf.pdf");
  assertEquals(r.caption, "nota fiscal");
});

Deno.test("IA-139: audio e texto continuam sem os campos de midia", () => {
  const audio = parse({ audioMessage: { url: "https://cdn/a.enc" } });
  assertEquals(audio.messageType, "audio");
  assertEquals(audio.caption, null);
  assertEquals(audio.mediaFilename, null);
  const texto = parse({ conversation: "bom dia" });
  assertEquals(texto, { content: "bom dia", messageType: "text", mediaUrl: null, caption: null, mediaFilename: null });
});
