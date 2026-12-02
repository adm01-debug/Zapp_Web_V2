/**
 * IA-133 — guarda comum de anexos enviados à IA: os BYTES decidem o tipo.
 *
 * Antes, imagem, áudio e arquivo da base de conhecimento confiavam só no
 * `content-type` ou na extensão declarados. Um SVG (conteúdo ativo) passava
 * como imagem, e um binário com extensão `.txt` virava artigo.
 *
 * Puro TypeScript, sem Deno/esm: `ai-image-input.ts` é importado pelo vitest
 * (tests/contracts) e importa este módulo.
 */

/** Imagens que vão embutidas ao provedor de visão (allowlist por assinatura). */
export const ALLOWED_INLINE_IMAGE_MIMES: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
];

function bytesAt(bytes: Uint8Array, offset: number, signature: readonly number[]): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  const codes: number[] = [];
  for (let i = 0; i < text.length; i++) codes.push(text.charCodeAt(i));
  return bytesAt(bytes, offset, codes);
}

/** Mime REAL de uma imagem da allowlist pelos primeiros bytes; null se não for. */
export function sniffImageMime(bytes: Uint8Array): string | null {
  if (bytesAt(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (bytesAt(bytes, 0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (asciiAt(bytes, 0, "GIF87a") || asciiAt(bytes, 0, "GIF89a")) return "image/gif";
  if (asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WEBP")) return "image/webp";
  return null;
}

/** Formato REAL de áudio aceito pelo provedor (mp3/wav) pelos bytes; null se não for. */
export function sniffAudioFormat(bytes: Uint8Array): "mp3" | "wav" | null {
  if (asciiAt(bytes, 0, "ID3")) return "mp3";
  // Frame sync MPEG (11 bits a 1) com layer != 0 (layer 0 é ADTS/AAC).
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 0x06) !== 0) {
    return "mp3";
  }
  if (asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WAVE")) return "wav";
  return null;
}

/** Mime de conteúdo ativo (SVG e qualquer `+xml`): nunca vai como imagem. */
export function isActiveImageMime(mime: string): boolean {
  const m = mime.toLowerCase();
  return m === "image/svg+xml" || m.endsWith("+xml");
}

/** Janela inspecionada atrás de NUL (texto não tem NUL; binário quase sempre tem). */
const BINARY_PROBE_BYTES = 8 * 1024;

/**
 * `true` quando os bytes declarados como TEXTO são, na verdade, binários:
 * assinatura conhecida (PDF, ZIP/docx, imagem) ou NUL nos primeiros 8 KiB
 * (executáveis e a maioria dos binários caem aqui). Texto em UTF-16 com BOM (FF FE / FE FF) tem NUL e é texto
 * legítimo: não conta como binário.
 */
export function looksBinary(bytes: Uint8Array): boolean {
  if (bytesAt(bytes, 0, [0xff, 0xfe]) || bytesAt(bytes, 0, [0xfe, 0xff])) return false;
  if (
    asciiAt(bytes, 0, "%PDF") ||
    bytesAt(bytes, 0, [0x50, 0x4b, 0x03, 0x04]) ||
    sniffImageMime(bytes) !== null
  ) {
    return true;
  }
  const limite = Math.min(bytes.length, BINARY_PROBE_BYTES);
  for (let i = 0; i < limite; i++) {
    if (bytes[i] === 0) return true;
  }
  return false;
}
