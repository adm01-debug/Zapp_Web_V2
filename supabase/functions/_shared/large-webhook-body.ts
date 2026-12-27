// O servidor do WhatsApp manda o arquivo dentro do aviso, em base64. Com arquivo grande (arte, PDF de
// catálogo) a função estourava a memória ao ler o aviso inteiro e a mensagem sumia junto com o anexo.
// Acima do limite o aviso é lido em fluxo e o anexo fica de fora: a mensagem entra, e quem guarda
// mídia recebe a marca REMOVED_ATTACHMENT no lugar do conteúdo.

export const LARGE_BODY_BYTES = 40 * 1024 * 1024;
export const REMOVED_ATTACHMENT = "anexo-grande-demais";

const OPENING = new TextEncoder().encode('"base64":"');
const QUOTE = 0x22;

/** Copia o JSON trocando o conteúdo de cada `"base64":"…"` pela marca. Base64 não tem aspas nem escapes. */
export async function stripBase64(body: ReadableStream<Uint8Array>): Promise<string> {
  const mark = new TextEncoder().encode(REMOVED_ATTACHMENT);
  const parts: Uint8Array[] = [];
  let skipping = false;
  let matched = 0;
  for await (const chunk of body) {
    let start = 0;
    let index = 0;
    while (index < chunk.length) {
      if (skipping) {
        index = chunk.indexOf(QUOTE, index);
        if (index < 0) { start = chunk.length; break; }
        skipping = false;
        start = index;
      }
      const byte = chunk[index];
      matched = byte === OPENING[matched] ? matched + 1 : byte === OPENING[0] ? 1 : 0;
      index += 1;
      if (matched === OPENING.length) {
        parts.push(chunk.slice(start, index), mark);
        matched = 0;
        skipping = true;
      }
    }
    if (!skipping && start < chunk.length) parts.push(chunk.slice(start));
  }
  return await new Blob(parts as BlobPart[]).text();
}

/** Aviso normal passa como está; o grande volta sem o anexo. */
export async function withoutLargeAttachment(req: Request): Promise<Request> {
  const size = Number(req.headers.get("content-length"));
  if (!req.body || !(size > LARGE_BODY_BYTES)) return req;
  console.warn(`[WEBHOOK] aviso de ${Math.round(size / 1048576)} MB: anexo fora, mensagem segue`);
  const headers = new Headers(req.headers);
  headers.delete("content-length");
  return new Request(req.url, { method: req.method, headers, body: await stripBase64(req.body) });
}
