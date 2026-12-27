// Anexo grande em fluxo: o que chega ao Storage é o arquivo que o cliente mandou, inteiro e conferido,
// ou nada. O arquivo de teste é cifrado aqui do jeito que o WhatsApp cifra.
import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createCipheriv, createHash, createHmac, hkdfSync } from "node:crypto";
import { decryptMedia, findEncryptedMedia, LARGE_MEDIA_MAX_BYTES, LargeMediaError, storeLargeMedia, UPLOAD_PART_BYTES } from "../whatsapp-large-media.ts";

const CHAVE = new Uint8Array(32).map((_, i) => i * 7 + 1);
const b64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
const sha = (bytes: Uint8Array) => new Uint8Array(createHash("sha256").update(bytes).digest());

function cifra(claro: Uint8Array, proposito = "WhatsApp Document Keys"): Uint8Array {
  const k = new Uint8Array(hkdfSync("sha256", CHAVE, new Uint8Array(0), proposito, 112));
  const c = createCipheriv("aes-256-cbc", k.subarray(16, 48), k.subarray(0, 16));
  const corpo = new Uint8Array([...[c.update(claro), c.final()]].reduce((n, p) => n + p.length, 0));
  const d = createCipheriv("aes-256-cbc", k.subarray(16, 48), k.subarray(0, 16));
  const a = d.update(claro);
  corpo.set(a);
  corpo.set(d.final(), a.length);
  const mac = createHmac("sha256", k.subarray(48, 80)).update(k.subarray(0, 16)).update(corpo).digest().subarray(0, 10);
  const tudo = new Uint8Array(corpo.length + 10);
  tudo.set(corpo);
  tudo.set(mac, corpo.length);
  return tudo;
}
const arquivo = (tamanho: number) => { const b = new Uint8Array(tamanho); for (let i = 0; i < tamanho; i += 1) b[i] = (i * 31 + (i >> 8)) & 255; return b; };
/** Pedaços de tamanhos escolhidos; o último leva o resto. */
async function* emCortes(bytes: Uint8Array, cortes: number[]) { let i = 0; for (const c of [...cortes, bytes.length]) { if (i < bytes.length) yield bytes.slice(i, i + c); i += c; } }
async function* emPedacos(bytes: Uint8Array, tamanho: number) { for (let i = 0; i < bytes.length; i += tamanho) yield bytes.slice(i, i + tamanho); }
const mensagem = (claro: Uint8Array, resto: Record<string, unknown> = {}) => ({
  documentMessage: { URL: "https://mmg.whatsapp.net/v/x.enc", mediaKey: b64(CHAVE), fileSHA256: b64(sha(claro)), fileLength: claro.length, mimetype: "application/pdf", ...resto },
});

/** Storage com envio em partes: só existe objeto quando o último pedaço chega. */
function mundo(cifrado: Uint8Array, opcoes: { criar?: number; local?: string; parte?: number } = {}) {
  const estado = { pedidos: [] as string[], partes: [] as number[], total: 0, meta: {} as Record<string, string>, objeto: null as Uint8Array | null };
  let recebido = new Uint8Array(0);
  const fetcher = ((alvo: string | URL, init: RequestInit = {}) => {
    const cab = new Headers(init.headers);
    estado.pedidos.push(`${init.method} ${new URL(alvo).host} ${cab.get("authorization")}`);
    if (init.method === "POST") {
      if (opcoes.criar) return Promise.resolve(new Response("", { status: opcoes.criar }));
      estado.total = Number(cab.get("upload-length"));
      estado.meta = Object.fromEntries((cab.get("upload-metadata") ?? "").split(",").map((p) => p.split(" ")).map(([n, v]) => [n, atob(v)]));
      return Promise.resolve(new Response("", { status: 201, headers: { location: opcoes.local ?? "/storage/v1/upload/resumable/abc" } }));
    }
    const corpo = init.body as Uint8Array;
    if (opcoes.parte) return Promise.resolve(new Response("", { status: opcoes.parte }));
    assertEquals(Number(cab.get("upload-offset")), recebido.length);
    const junto = new Uint8Array(recebido.length + corpo.length);
    junto.set(recebido);
    junto.set(corpo, recebido.length);
    recebido = junto;
    estado.partes.push(corpo.length);
    if (recebido.length === estado.total) estado.objeto = recebido;
    return Promise.resolve(new Response(null, { status: 204 }));
  }) as typeof fetch;
  const deps = {
    fetcher, supabaseUrl: "https://p.supabase.co", serviceKey: "chave",
    egress: { fetcher: () => Promise.resolve(new Response(ReadableStream.from(emPedacos(cifrado, 65_521)))) },
  };
  return { estado, deps };
}
const ALVO = { bucket: "whatsapp-media", path: "c1/document/A1.pdf", contentType: "application/pdf" };
const motivo = async (p: Promise<unknown>) => (await assertRejects(() => p, LargeMediaError)).message;

Deno.test("decifra igual, onde quer que o pedaço corte, e em todos os tipos", async () => {
  for (const tamanho of [1, 15, 16, 17, 5000]) {
    const claro = arquivo(tamanho);
    for (const [tipo, proposito] of [["document", "WhatsApp Document Keys"], ["video", "WhatsApp Video Keys"], ["image", "WhatsApp Image Keys"], ["audio", "WhatsApp Audio Keys"]]) {
      for (const corte of [1, 9, 10, 16, 4096]) {
        const partes: Uint8Array[] = [];
        for await (const p of decryptMedia(emPedacos(cifra(claro, proposito), corte), { mediaKey: CHAVE, sha256: sha(claro) }, tipo)) partes.push(p);
        assertEquals(sha(new Uint8Array(await new Blob(partes as BlobPart[]).arrayBuffer())), sha(claro), `${tipo} ${tamanho}/${corte}`);
      }
    }
  }
});

Deno.test("guarda o arquivo inteiro em partes de 6 MB, só com a chave do nosso Storage", async () => {
  const claro = arquivo(UPLOAD_PART_BYTES * 2 + 123);
  const { estado, deps } = mundo(cifra(claro));
  assertEquals(await storeLargeMedia(mensagem(claro), "document", ALVO, deps), claro.length);
  assertEquals(estado.partes, [UPLOAD_PART_BYTES, UPLOAD_PART_BYTES, 123]);
  assertEquals(sha(estado.objeto!), sha(claro));
  assertEquals(estado.meta, { bucketName: "whatsapp-media", objectName: "c1/document/A1.pdf", contentType: "application/pdf", cacheControl: "31536000" });
  assertEquals(new Set(estado.pedidos.map((p) => p.split(" ").slice(1).join(" "))), new Set(["p.supabase.co Bearer chave"]));
});

Deno.test("arquivo que termina exato no pedaço também só fecha depois de conferido", async () => {
  const claro = arquivo(UPLOAD_PART_BYTES);
  const bom = mundo(cifra(claro));
  await storeLargeMedia(mensagem(claro), "document", ALVO, bom.deps);
  assertEquals([bom.estado.partes, bom.estado.objeto?.length], [[UPLOAD_PART_BYTES], UPLOAD_PART_BYTES]);
  const trocado = cifra(claro);
  trocado[trocado.length - 1] ^= 1;
  const ruim = mundo(trocado);
  assertEquals(await motivo(storeLargeMedia(mensagem(claro), "document", ALVO, ruim.deps)), "conteudo_nao_confere");
  assertEquals(ruim.estado.objeto, null);
});

Deno.test("arquivo alterado, cortado, de outra chave ou de outro tamanho nunca vira objeto", async () => {
  const claro = arquivo(UPLOAD_PART_BYTES + 50);
  const casos: [string, Uint8Array, Record<string, unknown>][] = [
    ["conteudo_nao_confere", (() => { const c = cifra(claro); c[100] ^= 1; return c; })(), {}],
    ["conteudo_nao_confere", cifra(claro).slice(0, -20), {}],
    ["conteudo_nao_confere", new Uint8Array(3), {}],
    ["conteudo_nao_confere", cifra(claro), { mediaKey: b64(new Uint8Array(32)) }],
    ["conteudo_nao_confere", cifra(claro), { fileSHA256: b64(new Uint8Array(32)) }],
    ["tamanho_nao_confere", cifra(claro), { fileLength: claro.length - 1 }],
    ["tamanho_nao_confere", cifra(claro), { fileLength: claro.length + 1 }],
  ];
  for (const [esperado, cifrado, resto] of casos) {
    const { estado, deps } = mundo(cifrado);
    assertEquals(await motivo(storeLargeMedia(mensagem(claro, resto), "document", ALVO, deps)), esperado);
    assertEquals(estado.objeto, null);
  }
});

Deno.test("arquivo maior que o declarado, com a rede cortando no fim da parte: nem assim vira objeto", async () => {
  const claro = arquivo(UPLOAD_PART_BYTES + 1_000_000);
  const cifrado = cifra(claro);
  const { estado, deps } = mundo(cifrado);
  deps.egress = { fetcher: () => Promise.resolve(new Response(ReadableStream.from(emCortes(cifrado, [UPLOAD_PART_BYTES + 26])))) };
  assertEquals(await motivo(storeLargeMedia(mensagem(claro, { fileLength: UPLOAD_PART_BYTES }), "document", ALVO, deps)), "tamanho_nao_confere");
  assertEquals([estado.partes, estado.objeto], [[], null]);
});

Deno.test("aceita chave, assinatura e tamanho nas formas em que o servidor pode mandar", () => {
  const claro = arquivo(10);
  const indices = (b: Uint8Array) => Object.fromEntries(Array.from(b, (v, i) => [String(i), v]));
  const buffer = (b: Uint8Array) => ({ type: "Buffer", data: Array.from(b) });
  const casos: [Record<string, unknown>, number][] = [
    [{ mediaKey: indices(CHAVE), fileSHA256: undefined, fileSha256: indices(sha(claro)), fileLength: { low: 45678, high: 0, unsigned: true } }, 45678],
    [{ mediaKey: buffer(CHAVE), fileSHA256: buffer(sha(claro)), fileLength: "45678" }, 45678],
    [{ fileLength: { low: -1, high: 1, unsigned: true } }, 2 ** 33 - 1],
    [{ URL: undefined, directPath: "/v/t62/x.enc?ccb=1" }, 10],
  ];
  for (const [resto, bytes] of casos) {
    const achado = findEncryptedMedia(mensagem(claro, resto));
    assertEquals([achado?.bytes, achado?.mediaKey, achado?.sha256], [bytes, CHAVE, sha(claro)]);
  }
  assertEquals(findEncryptedMedia(mensagem(claro, { URL: "http://x", directPath: "/v/a.enc" }))?.url, "https://mmg.whatsapp.net/v/a.enc");
  for (const ruim of [{ mediaKey: { a: 1 } }, { mediaKey: indices(CHAVE.slice(1)) }, { fileLength: { low: "x" } }, { URL: undefined }]) {
    assertEquals(findEncryptedMedia(mensagem(claro, ruim)), null);
  }
});

Deno.test("recusas do Storage e do download chegam com o motivo", async () => {
  const claro = arquivo(200);
  const com = (o: Parameters<typeof mundo>[1]) => motivo(storeLargeMedia(mensagem(claro), "document", ALVO, mundo(cifra(claro), o).deps));
  assertEquals(await com({ criar: 413 }), "armazenamento_recusou_413");
  assertEquals(await com({ parte: 500 }), "armazenamento_recusou_500");
  assertEquals(await com({ local: "https://outro.exemplo/x" }), "armazenamento_endereco_estranho");
  const { deps } = mundo(cifra(claro));
  assertEquals(await motivo(storeLargeMedia(mensagem(claro, { URL: "https://evil.exemplo/x" }), "document", ALVO, deps)), "download_falhou");
  assertEquals(await motivo(storeLargeMedia(mensagem(claro, { fileLength: LARGE_MEDIA_MAX_BYTES + 1 }), "document", ALVO, deps)), "arquivo_acima_do_limite");
  assertEquals(await motivo(storeLargeMedia({ conversation: "oi" }, "document", ALVO, deps)), "arquivo_grande");
});

Deno.test("acha o arquivo dentro do envelope e nunca o da mensagem citada", () => {
  const claro = arquivo(10);
  const { documentMessage } = mensagem(claro);
  assertEquals(findEncryptedMedia({ documentWithCaptionMessage: { message: { documentMessage } } })?.bytes, 10);
  assertEquals(findEncryptedMedia({ extendedTextMessage: { text: "veja", contextInfo: { quotedMessage: { documentMessage } } } }), null);
  assertEquals(findEncryptedMedia({ documentMessage: { ...documentMessage, mediaKey: "curta" } }), null);
});
