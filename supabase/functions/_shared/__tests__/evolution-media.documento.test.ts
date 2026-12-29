// Documento recebido pelo WhatsApp: fica guardado inteiro, com o tipo e a extensão certos, e
// nunca cifrado. Quando não fica guardado, a mensagem é marcada e o administrador é avisado.
import { assertEquals, assertMatch, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  documentBytesMatch, documentContentType, documentExtension, documentHint, isWhatsAppEncryptedUrl,
  type MediaFailure, persistBase64Media, persistMediaToStorage,
} from "../evolution-media.ts";
import { businessDay, notStoredMessage, registerNotStoredMedia } from "../media-not-stored.ts";
import type { EvolutionDbClient } from "../evolution-types.ts";

const enc = new TextEncoder();
const bytesDe = (cabecalho: number[] | string, total = 300): Uint8Array => {
  const inicio = typeof cabecalho === "string" ? enc.encode(cabecalho) : new Uint8Array(cabecalho);
  const bytes = new Uint8Array(total).map((_, i) => (i * 37) % 251);
  bytes.set(inicio);
  return bytes;
};
const b64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

interface Enviado { bucket: string; caminho: string; tipo: string; bytes: Uint8Array }
function armazenamento(recusa?: { statusCode: string; message: string }) {
  const enviados: Enviado[] = [];
  const client = {
    storage: {
      from: (bucket: string) => ({
        upload: (caminho: string, bytes: Uint8Array, o: { contentType: string }) => {
          if (recusa) return Promise.resolve({ error: recusa });
          enviados.push({ bucket, caminho, tipo: o.contentType, bytes });
          return Promise.resolve({ error: null });
        },
        getPublicUrl: (caminho: string) => ({ data: { publicUrl: `https://x.supabase.co/storage/v1/object/public/${bucket}/${caminho}` } }),
      }),
    },
  } as unknown as EvolutionDbClient;
  return { client, enviados };
}

const ZIP = [0x50, 0x4B, 0x03, 0x04];
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const CASOS = [
  { nome: "orcamento.pdf", mime: "application/pdf", bytes: bytesDe("%PDF-1.7\n"), ext: "pdf", tipo: "application/pdf" },
  { nome: "contrato.docx", mime: DOCX, bytes: bytesDe(ZIP), ext: "docx", tipo: DOCX },
  { nome: "tabela.xlsx", mime: XLSX, bytes: bytesDe(ZIP), ext: "xlsx", tipo: XLSX },
  { nome: "artes.zip", mime: "application/zip", bytes: bytesDe(ZIP), ext: "zip", tipo: "application/zip" },
  { nome: "logo.cdr", mime: "application/octet-stream", bytes: bytesDe("RIFF"), ext: "cdr", tipo: "application/octet-stream" },
  { nome: "logo.ai", mime: "application/postscript", bytes: bytesDe("%PDF-1.5\n"), ext: "ai", tipo: "application/postscript" },
  { nome: "Orçamento nº 7 – São João (final).PDF", mime: "application/pdf", bytes: bytesDe("%PDF-1.4\n"), ext: "pdf", tipo: "application/pdf" },
];

for (const caso of CASOS) {
  Deno.test(`documento do aviso fica guardado inteiro: ${caso.nome}`, async () => {
    const { client, enviados } = armazenamento();
    // O aviso do WhatsApp traz o conteúdo sem tipo; o tipo e o nome vêm da própria mensagem.
    const url = await persistBase64Media(client, b64(caso.bytes), "", "document", "3EB0AE23/4188", "c1", {
      ...documentHint({ documentMessage: { mimetype: caso.mime, fileName: caso.nome } }),
    });
    assertEquals(enviados.length, 1);
    assertEquals(enviados[0].caminho, `c1/document/3EB0AE234188.${caso.ext}`);
    assertEquals(enviados[0].tipo, caso.tipo);
    assertEquals(enviados[0].bytes, caso.bytes);
    assertStringIncludes(url ?? "", "/whatsapp-media/c1/document/");
  });
}

Deno.test("documento pequeno também é guardado (um txt de poucas letras não é lixo)", async () => {
  const { client, enviados } = armazenamento();
  await persistBase64Media(client, b64(enc.encode("ok")), "", "document", "A1", "c1", { mimetype: "text/plain", fileName: "ok.txt" });
  assertEquals(enviados.map((e) => [e.caminho, e.tipo, e.bytes.length]), [["c1/document/A1.txt", "text/plain", 2]]);
});

Deno.test("nome do cliente nunca vira caminho, e conteúdo ativo vira arquivo comum", () => {
  assertEquals(documentExtension("../../x.pdf/..%2f", "application/pdf"), "pdf");
  assertEquals(documentExtension("sem extensao", "application/pdf"), "pdf");
  assertEquals(documentExtension("arquivo.ção", null), "bin");
  assertEquals(documentExtension(null, null), "bin");
  assertEquals(documentContentType("text/html; charset=utf-8"), "application/octet-stream");
  assertEquals(documentContentType("image/svg+xml"), "application/octet-stream");
  assertEquals(documentContentType("application/pdf; name=x"), "application/pdf");
  assertEquals(documentContentType("lixo"), "application/octet-stream");
});

Deno.test("documento com legenda e dentro de mensagem temporária mantém nome e tipo", () => {
  const doc = { documentMessage: { mimetype: "application/pdf", fileName: "a.pdf" } };
  const esperado = { mimetype: "application/pdf", fileName: "a.pdf" };
  assertEquals(documentHint({ documentWithCaptionMessage: { message: doc } }), esperado);
  assertEquals(documentHint({ ephemeralMessage: { message: { documentWithCaptionMessage: { message: doc } } } }), esperado);
  assertEquals(documentHint({ conversation: "oi" }), {});
});

Deno.test("link do WhatsApp é cifrado: documento não é baixado dele nem guardado", async () => {
  const { client, enviados } = armazenamento();
  const original = globalThis.fetch;
  let baixou = 0;
  globalThis.fetch = () => {
    baixou += 1;
    return Promise.resolve(new Response(bytesDe([0x9A, 0x11, 0x42, 0x07]) as BodyInit, { headers: { "content-type": "application/octet-stream" } }));
  };
  try {
    const failure: MediaFailure = {};
    const url = await persistMediaToStorage(client, "https://mmg.whatsapp.net/v/t62.7119-24/1_n.enc?oe=6950", "document", "A1", "c1", { mimetype: "application/pdf", failure });
    assertEquals([url, baixou, enviados.length, failure.reason], [null, 0, 0, "link_cifrado"]);
  } finally {
    globalThis.fetch = original;
  }
  assertEquals(isWhatsAppEncryptedUrl("https://whatsapp.net.exemplo.com/a"), false);
});

Deno.test("documento baixado por outro link passa pela conferência da assinatura", () => {
  const cifrado = bytesDe([0x9A, 0x11, 0x42, 0x07]);
  for (const ext of ["pdf", "docx", "xlsx", "zip", "cdr", "ai", "doc", "xls"]) assertEquals(documentBytesMatch(cifrado, ext), false, ext);
  for (const caso of CASOS) assertEquals(documentBytesMatch(caso.bytes, caso.ext), true, caso.nome);
  assertEquals(documentBytesMatch(cifrado, "dwg"), true); // formato sem assinatura conhecida não se perde
});

Deno.test("recusa do armazenamento é o motivo que fica, mesmo com outras tentativas depois", async () => {
  const { client } = armazenamento({ statusCode: "415", message: "mime type application/pdf is not supported" });
  const failure: MediaFailure = {};
  await persistBase64Media(client, b64(CASOS[0].bytes), "", "document", "A1", "c1", { failure });
  await persistMediaToStorage(client, "https://mmg.whatsapp.net/v/1.enc", "document", "A1", "c1", { failure });
  assertEquals(failure.reason, "armazenamento_recusou_415");
});

Deno.test("imagem, áudio e vídeo continuam com o mesmo caminho e tipo de antes", async () => {
  const { client, enviados } = armazenamento();
  await persistBase64Media(client, b64(bytesDe([0xFF, 0xD8, 0xFF])), "", "image", "I1", "c1", {});
  await persistBase64Media(client, b64(bytesDe("OggS")), "", "audio", "A1", "c1", {});
  await persistBase64Media(client, b64(bytesDe([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70])), "video/mp4", "video", "V1", "c1", {});
  assertEquals(enviados.map((e) => [e.bucket, e.caminho, e.tipo]), [
    ["whatsapp-media", "c1/image/I1.jpg", "image/jpeg"],
    ["audio-messages", "c1/audio/A1.ogg", "audio/ogg"],
    ["whatsapp-media", "c1/video/V1.mp4", "video/mp4"],
  ]);
});

// ── aviso ────────────────────────────────────────────────────────────────────

interface Linha { [k: string]: unknown }
function banco(mensagem: Linha | null, naoGuardadosHoje: number, avisoJaExiste = false) {
  const chamadas: { tabela: string; op: string; valores?: Linha; filtros: [string, unknown][] }[] = [];
  const from = (tabela: string) => {
    const c = { tabela, op: "select", valores: undefined as Linha | undefined, filtros: [] as [string, unknown][] };
    const resposta = () => {
      if (c.op !== "select") chamadas.push(c);
      if (tabela === "messages" && c.op === "select") return c.filtros.some(([k]) => k === "created_at") ? { count: naoGuardadosHoje, error: null } : { data: mensagem, error: null };
      if (tabela === "user_roles") return { data: [{ user_id: "adm1" }, { user_id: "adm2" }], error: null };
      if (tabela === "notifications" && c.op === "insert") return { error: avisoJaExiste ? { code: "23505" } : null };
      return { data: null, error: null };
    };
    const q: Record<string, unknown> = {
      select: () => q,
      eq: (k: string, v: unknown) => { c.filtros.push([k, v]); return q; },
      gte: (k: string, v: unknown) => { c.filtros.push([k, v]); return q; },
      not: (k: string, op: string, v: unknown) => { c.filtros.push([`not ${k} ${op}`, v]); return q; },
      update: (v: Linha) => { c.op = "update"; c.valores = v; return q; },
      insert: (v: Linha) => { c.op = "insert"; c.valores = v; return q; },
      maybeSingle: () => q,
      then: (ok: (v: unknown) => unknown, erro: (e: unknown) => unknown) => Promise.resolve(resposta()).then(ok, erro),
    };
    return q;
  };
  return { client: { from } as unknown as EvolutionDbClient, chamadas };
}
const PERDIDA = { connectionId: "con1", externalId: "E1", sender: "contact" as const, messageType: "document", reason: "armazenamento_recusou_415" };
const AGORA = new Date("2026-12-28T01:30:00Z"); // 27/12, 22h30 no horário da empresa

Deno.test("arquivo não guardado marca a mensagem, sem apagar o que já havia, e avisa cada administrador", async () => {
  const { client, chamadas } = banco({ id: "m1", media_url: "https://mmg.whatsapp.net/v/1.enc", media_meta: { outra: 1 } }, 3);
  await registerNotStoredMedia(client, PERDIDA, AGORA);
  assertEquals(chamadas[0], {
    tabela: "messages", op: "update", filtros: [["id", "m1"]],
    valores: { media_meta: { outra: 1, arquivo: { status: "nao_guardado", motivo: "armazenamento_recusou_415", em: AGORA.toISOString() } } },
  });
  const avisos = chamadas.filter((c) => c.tabela === "notifications");
  assertEquals(avisos.map((a) => [a.op, a.valores?.user_id, a.valores?.dedupe_key]), [
    ["insert", "adm1", "media-not-stored:2026-12-27"],
    ["insert", "adm2", "media-not-stored:2026-12-27"],
  ]);
  assertMatch(String(avisos[0].valores?.message), /^Hoje, 3 arquivos/);
});

Deno.test("no mesmo dia só a contagem muda: não nasce outro aviso", async () => {
  const { client, chamadas } = banco({ id: "m1", media_url: null, media_meta: null }, 9, true);
  await registerNotStoredMedia(client, PERDIDA, AGORA);
  const atualizados = chamadas.filter((c) => c.tabela === "notifications" && c.op === "update");
  assertEquals(atualizados.length, 2);
  assertEquals(atualizados[0].valores, { message: notStoredMessage(9), metadata: { day: "2026-12-27", count: 9 } });
  assertEquals(Object.keys(atualizados[0].valores ?? {}).includes("is_read"), false);
});

Deno.test("reenvio do aviso não marca mensagem que já tem o arquivo", async () => {
  const { client, chamadas } = banco({ id: "m1", media_url: "https://x.supabase.co/storage/v1/object/public/whatsapp-media/c1/a.pdf", media_meta: null }, 0);
  await registerNotStoredMedia(client, PERDIDA, AGORA);
  assertEquals(chamadas.length, 0);
});

Deno.test("falha ao avisar não derruba o recebimento da mensagem", async () => {
  const client = { from: () => { throw new Error("fora do ar"); } } as unknown as EvolutionDbClient;
  await registerNotStoredMedia(client, PERDIDA, AGORA);
});

Deno.test("o dia é o da empresa e o texto não traz nome, telefone nem conteúdo", () => {
  assertEquals(businessDay(AGORA), { day: "2026-12-27", startIso: "2026-12-27T03:00:00.000Z" });
  assertMatch(notStoredMessage(1), /^Hoje, 1 arquivo /);
});
