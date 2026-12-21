import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseMessageContent } from "../evolution-media.ts";
import { conteudoParaIA } from "../conteudo-para-ia.ts";
import { loadPeriodMessages } from "../ai-conversation-pipeline.ts";

/**
 * IA-139 — anexos no contexto da análise.
 *
 * Cobre as duas pontas que faltavam: o webhook passa a ter legenda e nome do
 * arquivo disponíveis (`parseMessageContent`) e o recorte por período
 * (`loadPeriodMessages`) usa o mesmo enriquecimento que a tela usava.
 */

Deno.test("IA-139: imagem recebida entrega legenda fora do content", () => {
  const parsed = parseMessageContent(
    { imageMessage: { url: "https://cdn/x.enc", caption: "camiseta azul" } },
    {},
  );
  assertEquals(parsed.messageType, "image");
  assertEquals(parsed.content, "camiseta azul");
  assertEquals(parsed.caption, "camiseta azul");
  assertEquals(parsed.mediaFilename, null);
});

Deno.test("IA-139: documento recebido entrega nome e legenda", () => {
  const parsed = parseMessageContent(
    { documentMessage: { url: "https://cdn/y.enc", fileName: "pedido-123.pdf", caption: "segue o pedido" } },
    {},
  );
  assertEquals(parsed.messageType, "document");
  assertEquals(parsed.mediaFilename, "pedido-123.pdf");
  assertEquals(parsed.caption, "segue o pedido");
});

Deno.test("IA-139: documento sem legenda mantém o nome no content", () => {
  const parsed = parseMessageContent({ documentMessage: { fileName: "nota.pdf" } }, {});
  assertEquals(parsed.content, "nota.pdf");
  assertEquals(parsed.caption, null);
  assertEquals(parsed.mediaFilename, "nota.pdf");
});

Deno.test("IA-139: texto puro não ganha legenda nem arquivo", () => {
  const parsed = parseMessageContent({ conversation: "bom dia" }, {});
  assertEquals(parsed.caption, null);
  assertEquals(parsed.mediaFilename, null);
});

Deno.test("IA-139: áudio com transcrição vira 'Áudio transcrito'", () => {
  const enrich = conteudoParaIA({
    message_type: "audio",
    content: "[Áudio]",
    transcription: "quero 50 camisetas",
  });
  assertEquals(enrich, "Áudio transcrito: quero 50 camisetas");
});

Deno.test("IA-139: áudio sem transcrição fica como está", () => {
  assertEquals(conteudoParaIA({ message_type: "audio", content: "[Áudio]" }), "[Áudio]");
});

Deno.test("IA-139: documento vira 'Documento <nome>: <legenda>'", () => {
  const enrich = conteudoParaIA({
    message_type: "document",
    content: "[Documento]",
    media_filename: "pedido-123.pdf",
    caption: "segue o pedido",
  });
  assertEquals(enrich, "Documento pedido-123.pdf: segue o pedido");
});

Deno.test("IA-139: documento só com nome não repete o nome como legenda", () => {
  const enrich = conteudoParaIA({
    message_type: "document",
    content: "pedido-123.pdf",
    media_filename: "pedido-123.pdf",
    caption: "pedido-123.pdf",
  });
  assertEquals(enrich, "Documento pedido-123.pdf");
});

Deno.test("IA-139: imagem com legenda vira 'Imagem com legenda'", () => {
  const enrich = conteudoParaIA({ message_type: "image", content: "[Imagem]", caption: "camiseta azul" });
  assertEquals(enrich, "Imagem com legenda: camiseta azul");
});

Deno.test("IA-139: texto continua inalterado", () => {
  assertEquals(conteudoParaIA({ message_type: "text", content: "bom dia" }), "bom dia");
});

/** Client mínimo que devolve as páginas de `messages` já montadas. */
function clientComMensagens(rows: Array<Record<string, unknown>>) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    gte: () => chain,
    or: () => chain,
    in: () => chain,
    order: () => chain,
    range: (from: number, to: number) => Promise.resolve({ data: rows.slice(from, to + 1), error: null }),
  };
  return { from: () => chain } as never;
}

Deno.test("IA-139: recorte por período enriquece o áudio com a transcrição", async () => {
  const rows = [{
    id: "m1",
    sender: "contact",
    content: "[Áudio]",
    message_type: "audio",
    transcription: "quero 50 camisetas",
    created_at: "2026-12-18T10:00:00Z",
  }];
  const turns = await loadPeriodMessages(clientComMensagens(rows), "c1", "2026-12-01T00:00:00Z");
  assertEquals(turns.length, 1);
  assertEquals(turns[0].content, "Áudio transcrito: quero 50 camisetas");
});

Deno.test("IA-139: recorte por período mantém a conversa que já caiba no teto", async () => {
  const grande = "x".repeat(5000);
  const rows = [
    ...Array.from({ length: 23 }, (_, i) => ({
      id: `g${i}`,
      sender: "contact",
      content: grande,
      message_type: "text",
      created_at: `2026-12-18T1${i % 10}:00:00Z`,
    })),
    { id: "g22", sender: "contact", content: "z".repeat(4000), message_type: "text", created_at: "2026-12-18T09:30:00Z" },
    {
      id: "m1",
      sender: "contact",
      content: "curto",
      message_type: "document",
      media_filename: "arquivo.pdf",
      caption: "y".repeat(3000),
      created_at: "2026-12-18T09:00:00Z",
    },
  ];
  const turns = await loadPeriodMessages(clientComMensagens(rows), "c1", "2026-12-01T00:00:00Z");
  assertEquals(turns.length, 25);
  assertEquals(turns[0].content, "curto");
  assertEquals(turns[1].content, "z".repeat(4000));
});