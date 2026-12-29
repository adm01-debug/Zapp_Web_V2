// Anexo grande (arte, catálogo, vídeo): busca o arquivo cifrado no próprio WhatsApp, decifra e guarda
// em fluxo, sem segurar o arquivo na memória da função.
//
// O aviso do servidor traz o endereço do arquivo cifrado e a chave dele. Acima do limite do aviso
// (large-webhook-body.ts), o conteúdo em base64 fica de fora, e pedir de novo ao servidor traria o mesmo
// arquivo inteiro. Aqui o que passa pela memória é um pedaço de 6 MB por vez, que é o tamanho que o envio
// em partes do Storage exige.
//
// O último pedaço só sai depois de conferidas a autenticidade (MAC) e a assinatura (SHA-256) que o
// remetente informou. Se não baterem, o envio nunca termina e o Storage descarta o que recebeu: arquivo
// errado não chega a existir.
import { createDecipheriv, createHash, createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { isRecord } from "./evolution-helpers.ts";
import { type MediaEgressDownloadOptions, openMediaStreamWithEgressPolicy } from "./media-egress.ts";

/** O mesmo teto do bucket whatsapp-media. O limite do projeto no Storage pode ser menor: ele responde 413. */
export const LARGE_MEDIA_MAX_BYTES = 100 * 1024 * 1024;
export const UPLOAD_PART_BYTES = 6 * 1024 * 1024;
const MAC_BYTES = 10;
const DOWNLOAD_TIMEOUT_MS = 120_000;

const KEY_PURPOSE: Record<string, string> = {
  document: "WhatsApp Document Keys",
  video: "WhatsApp Video Keys",
  image: "WhatsApp Image Keys",
  audio: "WhatsApp Audio Keys",
};

export interface EncryptedMedia {
  url: string;
  mediaKey: Uint8Array;
  sha256: Uint8Array;
  bytes: number;
}

/** Motivo curto, sem dado pessoal, que vai para a marca de não guardado. */
export class LargeMediaError extends Error {}

/** Bytes nas três formas em que o servidor pode mandar: base64, `{type:"Buffer",data:[…]}` ou `{"0":12,…}`. */
function readBytes(value: unknown): Uint8Array | null {
  try {
    if (typeof value === "string" && value) return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  const list = Array.isArray(value.data) ? value.data : Object.keys(value).map((_, index) => value[String(index)]);
  return list.every((byte) => Number.isInteger(byte) && Number(byte) >= 0 && Number(byte) <= 255) ? Uint8Array.from(list as number[]) : null;
}

/** Tamanho em número, texto ou `{low,high}`, que é como o inteiro de 64 bits às vezes chega. */
function readLength(value: unknown): number {
  return isRecord(value) ? Number(value.high) * 2 ** 32 + (Number(value.low) >>> 0) : Number(value);
}

function mediaUrl(message: Record<string, unknown>): string | null {
  const url = message.URL ?? message.url;
  if (typeof url === "string" && url.startsWith("https://")) return url;
  return typeof message.directPath === "string" && message.directPath.startsWith("/") ? `https://mmg.whatsapp.net${message.directPath}` : null;
}

/**
 * O arquivo cifrado descrito na mensagem, também dentro dos envelopes do WhatsApp. O arquivo da mensagem
 * citada fica em `contextInfo` e não é desta mensagem.
 */
export function findEncryptedMedia(message: unknown, depth = 0): EncryptedMedia | null {
  if (!isRecord(message) || depth > 6) return null;
  const url = mediaUrl(message);
  const mediaKey = readBytes(message.mediaKey);
  const sha256 = readBytes(message.fileSHA256 ?? message.fileSha256);
  const bytes = readLength(message.fileLength);
  if (url && mediaKey?.length === 32 && sha256?.length === 32 && Number.isSafeInteger(bytes) && bytes > 0) {
    return { url, mediaKey, sha256, bytes };
  }
  for (const [name, value] of Object.entries(message)) {
    if (name === "contextInfo") continue;
    const found = findEncryptedMedia(value, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Decifra em fluxo. O último trecho só sai depois de conferido; se não conferir, falha antes dele. */
export async function* decryptMedia(
  source: AsyncIterable<Uint8Array>,
  media: Pick<EncryptedMedia, "mediaKey" | "sha256">,
  messageType: string,
): AsyncGenerator<Uint8Array> {
  const keys = new Uint8Array(hkdfSync("sha256", media.mediaKey, new Uint8Array(0), KEY_PURPOSE[messageType] ?? KEY_PURPOSE.document, 112));
  const iv = keys.subarray(0, 16);
  const decipher = createDecipheriv("aes-256-cbc", keys.subarray(16, 48), iv);
  const mac = createHmac("sha256", keys.subarray(48, 80)).update(iv);
  const hash = createHash("sha256");

  // Os 10 bytes finais do arquivo são o MAC, não conteúdo.
  let tail = new Uint8Array(0);
  let pending: Uint8Array = new Uint8Array(0);
  for await (const chunk of source) {
    const joined = new Uint8Array(tail.length + chunk.length);
    joined.set(tail);
    joined.set(chunk, tail.length);
    const cut = Math.max(0, joined.length - MAC_BYTES);
    tail = joined.slice(cut);
    if (cut === 0) continue;
    const encrypted = joined.subarray(0, cut);
    mac.update(encrypted);
    const plain = decipher.update(encrypted);
    if (plain.length === 0) continue;
    hash.update(plain);
    if (pending.length > 0) yield pending;
    pending = plain;
  }
  const expected = mac.digest().subarray(0, MAC_BYTES);
  if (tail.length !== MAC_BYTES || !timingSafeEqual(expected, tail)) throw new LargeMediaError("conteudo_nao_confere");
  const last = decipher.final();
  hash.update(last);
  if (!timingSafeEqual(hash.digest(), media.sha256)) throw new LargeMediaError("conteudo_nao_confere");
  yield pending;
  if (last.length > 0) yield last;
}

export interface UploadTarget {
  bucket: string;
  path: string;
  contentType: string;
  bytes: number;
}

export interface LargeMediaDeps {
  fetcher?: typeof fetch;
  egress?: MediaEgressDownloadOptions;
  supabaseUrl?: string;
  serviceKey?: string;
}

/** Envio em partes do Storage (protocolo TUS). O tamanho é declarado antes, então o limite dele vale. */
export async function uploadInParts(target: UploadTarget, source: AsyncIterable<Uint8Array>, deps: LargeMediaDeps = {}): Promise<void> {
  const fetcher = deps.fetcher ?? fetch;
  const base = (deps.supabaseUrl ?? Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
  const key = deps.serviceKey ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const headers = { Authorization: `Bearer ${key}`, apikey: key, "Tus-Resumable": "1.0.0" };
  const refuse = async (response: Response): Promise<never> => {
    await response.body?.cancel().catch(() => {});
    throw new LargeMediaError(`armazenamento_recusou_${response.status}`);
  };
  const metadata = { bucketName: target.bucket, objectName: target.path, contentType: target.contentType, cacheControl: "31536000" };
  const created = await fetcher(`${base}/storage/v1/upload/resumable`, {
    method: "POST",
    headers: {
      ...headers,
      "x-upsert": "true",
      "Upload-Length": String(target.bytes),
      "Upload-Metadata": Object.entries(metadata).map(([name, value]) => `${name} ${btoa(value)}`).join(","),
    },
  });
  const location = created.headers.get("location");
  if (created.status !== 201 || !location) return await refuse(created);
  await created.body?.cancel().catch(() => {});
  // A chave de serviço só vai para o nosso próprio Storage.
  const uploadUrl = new URL(location, `${base}/`);
  if (uploadUrl.origin !== new URL(base).origin) throw new LargeMediaError("armazenamento_endereco_estranho");

  const part = new Uint8Array(UPLOAD_PART_BYTES);
  let filled = 0;
  let offset = 0;
  const send = async () => {
    const sent = await fetcher(uploadUrl, {
      method: "PATCH",
      headers: { ...headers, "Upload-Offset": String(offset), "Content-Type": "application/offset+octet-stream" },
      body: part.slice(0, filled),
    });
    if (sent.status !== 204) return await refuse(sent);
    await sent.body?.cancel().catch(() => {});
    offset += filled;
    filled = 0;
  };
  for await (const chunk of source) {
    if (offset + filled + chunk.length > target.bytes) throw new LargeMediaError("tamanho_nao_confere");
    for (let start = 0; start < chunk.length;) {
      const take = Math.min(chunk.length - start, UPLOAD_PART_BYTES - filled);
      part.set(chunk.subarray(start, start + take), filled);
      filled += take;
      start += take;
      // A parte que completa o arquivo espera o fim do fluxo, que é quando ele foi conferido.
      if (filled === UPLOAD_PART_BYTES && offset + filled < target.bytes) await send();
    }
  }
  if (offset + filled !== target.bytes) throw new LargeMediaError("tamanho_nao_confere");
  if (filled > 0) await send();
}

/** Guarda o anexo grande da mensagem no caminho dado. Lança LargeMediaError com o motivo. */
export async function storeLargeMedia(
  message: unknown,
  messageType: string,
  target: Omit<UploadTarget, "bytes">,
  deps: LargeMediaDeps = {},
): Promise<number> {
  const media = findEncryptedMedia(message);
  if (!media) throw new LargeMediaError("arquivo_grande");
  if (media.bytes > LARGE_MEDIA_MAX_BYTES) throw new LargeMediaError("arquivo_acima_do_limite");
  const opened = await openMediaStreamWithEgressPolicy(media.url, {
    timeoutMs: DOWNLOAD_TIMEOUT_MS,
    maxBytes: LARGE_MEDIA_MAX_BYTES,
    logTag: "MEDIA-GRANDE",
    ...deps.egress,
  });
  if (!opened) throw new LargeMediaError("download_falhou");
  // O consumidor do gerador fecha o fluxo ao terminar ou desistir.
  try {
    await uploadInParts({ ...target, bytes: media.bytes }, decryptMedia(opened.stream, media, messageType), deps);
  } catch (err) {
    await opened.stream.cancel().catch(() => {});
    throw err;
  }
  return media.bytes;
}
