// Shared media persistence helpers for Evolution API functions
import { isRecord } from "./evolution-helpers.ts";
import { evoFetch, extractBase64Media } from "./evolution-send.ts";
import { downloadMediaWithEgressPolicy } from "./media-egress.ts";
import type { EvolutionDbClient } from "./evolution-types.ts";
import { LargeMediaError, storeLargeMedia } from "./whatsapp-large-media.ts";

export function isValidMediaBytes(bytes: Uint8Array, messageType: string): boolean {
  if (bytes.length < 4) return false;

  if (messageType === 'audio') {
    const isOgg = bytes[0] === 0x4F && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53;
    const isMp3 = (bytes[0] === 0xFF && (bytes[1] & 0xE0) === 0xE0) ||
                  (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33);
    const isWebm = bytes[0] === 0x1A && bytes[1] === 0x45 && bytes[2] === 0xDF && bytes[3] === 0xA3;
    const isWav = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
    return isOgg || isMp3 || isWebm || isWav;
  }

  if (messageType === 'image') {
    const isJpeg = bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47;
    const isWebp = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
    return isJpeg || isPng || isWebp;
  }

  if (messageType === 'video') {
    const isMp4 = bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
    const isWebm = bytes[0] === 0x1A && bytes[1] === 0x45 && bytes[2] === 0xDF && bytes[3] === 0xA3;
    return isMp4 || isWebm;
  }

  return true;
}

// ── Documento: qualquer arquivo que o cliente mandar (pdf, docx, xlsx, zip, cdr, ai…) ──

/** Nome e tipo declarados no payload do documento. */
export interface MediaHint {
  mimetype?: string | null;
  fileName?: string | null;
}

/** Por que a mídia não ficou guardada; preenchido por quem falhou por último. */
export interface MediaFailure {
  reason?: string;
}

export interface PersistMediaOptions extends MediaHint {
  failure?: MediaFailure;
}

const OCTET_STREAM = 'application/octet-stream';

const DOCUMENT_EXTENSION_BY_MIME: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/vnd.rar': 'rar',
  'application/x-rar-compressed': 'rar',
  'application/postscript': 'ai',
  'application/illustrator': 'ai',
  'application/vnd.corel-draw': 'cdr',
  'application/x-coreldraw': 'cdr',
  'application/xml': 'xml',
  'text/xml': 'xml',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};

/** Tipos que o navegador executaria ao abrir: ficam guardados como arquivo comum. */
const ACTIVE_CONTENT_MIME = /html|svg|javascript|ecmascript/;

/** Tipo limpo para o Storage: sem parâmetros, sempre `tipo/subtipo`, nunca conteúdo ativo. */
export function documentContentType(mimetype: string | null | undefined): string {
  const mime = (mimetype ?? '').split(';')[0].trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/.test(mime)) return OCTET_STREAM;
  return ACTIVE_CONTENT_MIME.test(mime) ? OCTET_STREAM : mime;
}

/**
 * Extensão do documento: a do nome que o cliente mandou, senão a do tipo, senão `bin`.
 * Só letras e números entram no caminho do Storage — nome com acento, espaço, `..` ou
 * `%` nunca vira caminho; o nome original fica em `messages.media_filename`.
 */
export function documentExtension(fileName: string | null | undefined, mimetype: string | null | undefined): string {
  const name = (fileName ?? '').trim();
  const dot = name.lastIndexOf('.');
  const fromName = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  if (/^[a-z0-9]{1,8}$/.test(fromName)) return fromName;
  const mime = (mimetype ?? '').split(';')[0].trim().toLowerCase();
  return DOCUMENT_EXTENSION_BY_MIME[mime] ?? 'bin';
}

/** Nome e tipo do documento no payload, também dentro dos envelopes do WhatsApp. */
export function documentHint(message: Record<string, unknown> | undefined): MediaHint {
  let node: unknown = message;
  for (let depth = 0; depth < 6 && isRecord(node); depth += 1) {
    if (isRecord(node.documentMessage)) {
      const doc = node.documentMessage;
      const mimetype = doc.mimetype ?? doc.Mimetype;
      return {
        mimetype: typeof mimetype === 'string' ? mimetype : null,
        fileName: typeof doc.fileName === 'string' ? doc.fileName : null,
      };
    }
    const wrapper: unknown = node.documentWithCaptionMessage ?? node.ephemeralMessage ?? node.viewOnceMessage ??
      node.viewOnceMessageV2 ?? node.viewOnceMessageV2Extension ?? node.editedMessage;
    node = isRecord(wrapper) ? wrapper.message : undefined;
  }
  return {};
}

/**
 * O CDN do WhatsApp entrega a mídia CIFRADA. Imagem, áudio e vídeo cifrados caem na
 * conferência de assinatura; documento não tinha conferência nenhuma e o arquivo cifrado
 * seria guardado como se fosse o original.
 */
export function isWhatsAppEncryptedUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/\.+$/, '');
    return host === 'whatsapp.net' || host.endsWith('.whatsapp.net');
  } catch {
    return false;
  }
}

const startsWithBytes = (bytes: Uint8Array, ...signature: number[]): boolean =>
  signature.every((value, index) => bytes[index] === value);

/**
 * Documento baixado por URL: confere a assinatura dos formatos conhecidos. Formato sem
 * assinatura conhecida passa — recusar aqui seria perder o arquivo.
 */
export function documentBytesMatch(bytes: Uint8Array, extension: string): boolean {
  if (bytes.length === 0) return false;
  const pdf = () => new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-');
  const zip = () => startsWithBytes(bytes, 0x50, 0x4B);
  const ole = () => startsWithBytes(bytes, 0xD0, 0xCF, 0x11, 0xE0);
  switch (extension) {
    case 'pdf': return pdf();
    case 'docx': case 'xlsx': case 'pptx': case 'zip': return zip();
    // Planilha e texto antigos às vezes são OOXML com a extensão velha.
    case 'doc': case 'xls': case 'ppt': return ole() || zip();
    // CorelDRAW: RIFF até a versão X3, zip depois. Illustrator: PDF ou PostScript.
    case 'cdr': return startsWithBytes(bytes, 0x52, 0x49, 0x46, 0x46) || zip();
    case 'ai': case 'eps': return pdf() || startsWithBytes(bytes, 0x25, 0x21) || startsWithBytes(bytes, 0xC5, 0xD0, 0xD3, 0xC6);
    case 'png': return startsWithBytes(bytes, 0x89, 0x50, 0x4E, 0x47);
    case 'jpg': case 'jpeg': return startsWithBytes(bytes, 0xFF, 0xD8, 0xFF);
    default: return true;
  }
}

/** Guarda o motivo da falha. Recusa do Storage é a causa que importa: as tentativas seguintes não a apagam. */
function noteFailure(failure: MediaFailure | undefined, reason: string): null {
  if (failure && !(failure.reason?.startsWith('armazenamento_recusou') && !reason.startsWith('armazenamento_recusou'))) {
    failure.reason = reason;
  }
  return null;
}

/** Motivo curto e sem dado pessoal: vai para `messages.media_meta` e para o aviso. */
function storageFailureReason(error: unknown): string {
  const code = isRecord(error) ? error.statusCode ?? error.status : undefined;
  return `armazenamento_recusou${typeof code === 'string' || typeof code === 'number' ? `_${code}` : ''}`;
}

function detectExtension(respContentType: string, defaultExt: string): string {
  if (respContentType.includes('png')) return 'png';
  if (respContentType.includes('webp')) return 'webp';
  if (respContentType.includes('mp4')) return 'mp4';
  if (respContentType.includes('mpeg')) return 'mp3';
  if (respContentType.includes('pdf')) return 'pdf';
  if (respContentType.includes('opus')) return 'opus';
  return defaultExt;
}

// deno-lint-ignore no-explicit-any
export async function persistMediaToStorage(
  supabase: EvolutionDbClient,
  cdnUrl: string,
  messageType: string,
  messageId: string,
  contactId?: string,
  options: PersistMediaOptions = {},
): Promise<string | null> {
  const fail = (reason: string): null => noteFailure(options.failure, reason);
  try {
    if (messageType === 'document' && isWhatsAppEncryptedUrl(cdnUrl)) return fail('link_cifrado');

    // R2-API-009: a URL vem do payload do webhook — só sai para destino da
    // política de egress (CDN WhatsApp https + origens confiáveis), com
    // redirect revalidado e teto de bytes em streaming.
    const download = await downloadMediaWithEgressPolicy(cdnUrl, { timeoutMs: 15000, logTag: "MEDIA" });
    if (!download) return fail('download_falhou');

    const bytes = download.bytes;
    if (messageType !== 'document' && bytes.length < 100) { console.error(`[MEDIA] File too small (${bytes.length} bytes)`); return fail('arquivo_vazio'); }

    const documentExt = documentExtension(options.fileName, options.mimetype || download.contentType);
    if (messageType === 'document' ? !documentBytesMatch(bytes, documentExt) : !isValidMediaBytes(bytes, messageType)) {
      console.warn(`[MEDIA] Downloaded ${messageType} file (${bytes.length} bytes) appears encrypted or corrupted — magic bytes: ${Array.from(bytes.slice(0, 4)).map(b => b.toString(16).padStart(2, '0')).join(' ')}. Falling back to API.`);
      return fail('conteudo_nao_confere');
    }

    const extMap: Record<string, string> = { image: 'jpg', video: 'mp4', audio: 'ogg', document: 'bin' };
    const contentTypeMap: Record<string, string> = { image: 'image/jpeg', video: 'video/mp4', audio: 'audio/ogg', document: 'application/octet-stream' };
    const respContentType = messageType === 'document'
      ? documentContentType(options.mimetype || download.contentType)
      : download.contentType || contentTypeMap[messageType] || OCTET_STREAM;
    const ext = messageType === 'document' ? documentExt : detectExtension(respContentType, extMap[messageType] || 'bin');

    // Nome deterministico por mensagem (sem carimbo de hora): a Evolution reentrega
    // o mesmo key.id em retry/reconexao, e com o timestamp cada reentrega gravava um
    // arquivo NOVO — a mensagem era deduplicada no banco, o arquivo nao, e o objeto
    // antigo ficava orfao. Deu 4.248 midias duplicadas (ate 10 copias) e 3,4 GB de
    // lixo no bucket. Com o nome fixo, o upsert abaixo sobrescreve a mesma chave.
    const safeId = messageId.replace(/[^a-zA-Z0-9]/g, '');
    const fileName = contactId
      ? `${contactId}/${messageType}/${safeId}.${ext}`
      : `${messageType}/${safeId}.${ext}`;
    const bucket = messageType === 'audio' ? 'audio-messages' : 'whatsapp-media';

    const { error: uploadErr } = await supabase.storage.from(bucket).upload(fileName, bytes, {
      contentType: respContentType, cacheControl: '31536000', upsert: true,
    });
    if (uploadErr) { console.error(`[MEDIA] Upload error for ${messageType}:`, uploadErr); return fail(storageFailureReason(uploadErr)); }

    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(fileName);
    console.log(`[MEDIA] Persisted ${messageType} (${(bytes.length / 1024).toFixed(1)}KB) → ${urlData.publicUrl}`);
    return urlData.publicUrl;
  } catch (err) { console.error(`[MEDIA] persistMediaToStorage error:`, err); return fail('erro_interno'); }
}

// Decodifica um base64 (com ou sem prefixo data:) e sobe para o bucket certo.
// Usado pelo caminho WEBHOOKFILES da Evolution GO (binário já vem no webhook)
// e pelo fallback via API.
// deno-lint-ignore no-explicit-any
export async function persistBase64Media(
  supabase: EvolutionDbClient,
  b64: string,
  mimetypeHint: string,
  messageType: string,
  messageId: string,
  contactId?: string,
  options: PersistMediaOptions = {},
): Promise<string | null> {
  const fail = (reason: string): null => noteFailure(options.failure, reason);
  try {
    const isDocument = messageType === 'document';
    let mimeType = mimetypeHint || '';
    // `octet-stream` é o mesmo que "não sei": vale o tipo declarado na mensagem.
    if (isDocument && (!mimeType || mimeType === OCTET_STREAM)) mimeType = options.mimetype || mimeType;
    if (!mimeType && b64.startsWith('data:')) mimeType = b64.slice(5, b64.indexOf(';')) || '';

    const raw = b64.includes(',') ? b64.split(',')[1] : b64;
    const binaryStr = atob(raw);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
    if (bytes.length < (isDocument ? 1 : 100)) return fail('arquivo_vazio');

    if (!isValidMediaBytes(bytes, messageType) && !isDocument) {
      console.warn(`[MEDIA] base64 ${messageType} reprovado em magic-bytes (${bytes.length}B)`);
      return fail('conteudo_nao_confere');
    }

    if (!mimeType) {
      const defaults: Record<string, string> = { image: 'image/jpeg', video: 'video/mp4', audio: 'audio/ogg', document: 'application/octet-stream' };
      mimeType = defaults[messageType] || 'application/octet-stream';
    }
    let ext = 'bin';
    if (mimeType.includes('jpeg') || mimeType.includes('jpg')) ext = 'jpg';
    else if (mimeType.includes('png')) ext = 'png';
    else if (mimeType.includes('webp')) ext = 'webp';
    else if (mimeType.includes('mp4')) ext = 'mp4';
    else if (mimeType.includes('ogg') || mimeType.includes('opus')) ext = 'ogg';
    else if (mimeType.includes('mpeg')) ext = 'mp3';
    else if (mimeType.includes('pdf')) ext = 'pdf';
    if (isDocument) {
      ext = documentExtension(options.fileName, mimeType);
      mimeType = documentContentType(mimeType);
    }

    const safeId = messageId.replace(/[^a-zA-Z0-9]/g, '');
    const fileName = contactId
      ? `${contactId}/${messageType}/${safeId}.${ext}`
      : `${messageType}/${safeId}.${ext}`;
    const bucket = messageType === 'audio' ? 'audio-messages' : 'whatsapp-media';

    const { error: uploadErr } = await supabase.storage.from(bucket).upload(fileName, bytes, {
      contentType: mimeType, cacheControl: '31536000', upsert: true,
    });
    if (uploadErr) { console.error(`[MEDIA] base64 upload error:`, uploadErr); return fail(storageFailureReason(uploadErr)); }

    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(fileName);
    console.log(`[MEDIA] Persisted ${messageType} base64 (${(bytes.length / 1024).toFixed(1)}KB)`);
    return urlData.publicUrl;
  } catch (err) { console.error(`[MEDIA] persistBase64Media error:`, err); return fail('erro_interno'); }
}

/** Anexo grande: vai do WhatsApp para o Storage em pedaços, no mesmo caminho que os outros usam. */
export async function persistLargeMedia(
  supabase: EvolutionDbClient,
  message: unknown,
  messageType: string,
  messageId: string,
  contactId?: string,
  options: PersistMediaOptions = {},
): Promise<string | null> {
  const known: Record<string, [string, string]> = { image: ['jpg', 'image/jpeg'], video: ['mp4', 'video/mp4'], audio: ['ogg', 'audio/ogg'] };
  const [ext, contentType] = known[messageType] ??
    [documentExtension(options.fileName, options.mimetype), documentContentType(options.mimetype)];
  const path = `${contactId ? `${contactId}/` : ''}${messageType}/${messageId.replace(/[^a-zA-Z0-9]/g, '')}.${ext}`;
  const bucket = messageType === 'audio' ? 'audio-messages' : 'whatsapp-media';
  try {
    const bytes = await storeLargeMedia(message, messageType, { bucket, path, contentType });
    console.log(`[MEDIA] Persisted ${messageType} em fluxo (${(bytes / 1048576).toFixed(1)}MB)`);
    return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  } catch (err) {
    const reason = err instanceof LargeMediaError ? err.message : 'erro_interno';
    console.error(`[MEDIA] anexo grande nao guardado: ${reason}`);
    return noteFailure(options.failure, reason);
  }
}

// deno-lint-ignore no-explicit-any
export async function persistMediaViaApi(
  supabase: EvolutionDbClient,
  instance: string,
  data: Record<string, unknown>,
  messageType: string,
  messageId: string,
  contactId?: string,
  options: PersistMediaOptions = {},
): Promise<string | null> {
  const fail = (reason: string): null => noteFailure(options.failure, reason);
  try {
    const evolutionUrl = Deno.env.get('EVOLUTION_API_URL');
    const evolutionKey = Deno.env.get('EVOLUTION_API_KEY');
    if (!evolutionUrl || !evolutionKey) return fail('servidor_whatsapp_sem_configuracao');

    const baseUrl = evolutionUrl.replace(/\/+$/, '');
    const resp = await evoFetch(baseUrl, evolutionKey,
      `/chat/getBase64FromMediaMessage/${instance}`,
      { message: { key: data.key, message: data.message }, convertToMp4: false },
      (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(15000) }));

    if (!resp.ok) { console.error(`[MEDIA] getBase64 API error (${resp.status})`); return fail(`servidor_whatsapp_${resp.status}`); }

    const result = await resp.json();
    const media = extractBase64Media(result);
    if (!media) return fail('servidor_whatsapp_sem_conteudo');
    return await persistBase64Media(supabase, media.base64, media.mimetype, messageType, messageId, contactId, options);
  } catch (err) { console.error(`[MEDIA] persistMediaViaApi error:`, err); return fail('servidor_whatsapp_nao_respondeu'); }
}

export interface ParsedMessage {
  content: string;
  messageType: string;
  mediaUrl: string | null;
  /** Resposta do cliente a botão/lista (L-02). */
  interactiveReply?: boolean;
  /** Legenda de imagem/vídeo/documento recebida (IA-139). */
  caption?: string | null;
  /** Nome do arquivo de documento recebido (IA-139). */
  mediaFilename?: string | null;
}

/**
 * Texto que o cliente tocou numa resposta de botão/lista. Cobre o camelCase do
 * v2/Baileys e o casing do pb.go no GO (oneof `Response.SelectedDisplayText`).
 * Devolve '' quando o payload só traz o id.
 */
function interactiveReplyText(message: Record<string, unknown>): string {
  const read = (node: unknown, ...keys: string[]): string => {
    if (!isRecord(node)) return '';
    for (const key of keys) {
      const value = node[key];
      if (typeof value === 'string' && value.trim()) return value;
    }
    return '';
  };
  const buttons = message.buttonsResponseMessage;
  if (isRecord(buttons)) {
    return read(buttons, 'selectedDisplayText') ||
      read(buttons.Response, 'SelectedDisplayText', 'selectedDisplayText') ||
      read(buttons.response, 'selectedDisplayText');
  }
  if (isRecord(message.templateButtonReplyMessage)) {
    return read(message.templateButtonReplyMessage, 'selectedDisplayText');
  }
  if (isRecord(message.listResponseMessage)) return read(message.listResponseMessage, 'title');
  const interactive = message.interactiveResponseMessage;
  return isRecord(interactive) ? read(interactive.body, 'text') : '';
}

export function parseMessageContent(message: Record<string, unknown> | undefined, data: Record<string, unknown>): ParsedMessage {
  const unwrapMessage = (value: Record<string, unknown> | undefined): Record<string, unknown> | undefined => {
    if (!value) return undefined;

    const ephemeral = (value.ephemeralMessage as Record<string, unknown> | undefined)?.message;
    if (isRecord(ephemeral)) return unwrapMessage(ephemeral);

    const viewOnce = (value.viewOnceMessage as Record<string, unknown> | undefined)?.message;
    if (isRecord(viewOnce)) return unwrapMessage(viewOnce);

    const viewOnceV2 = (value.viewOnceMessageV2 as Record<string, unknown> | undefined)?.message;
    if (isRecord(viewOnceV2)) return unwrapMessage(viewOnceV2);

    const viewOnceV2Ext = (value.viewOnceMessageV2Extension as Record<string, unknown> | undefined)?.message;
    if (isRecord(viewOnceV2Ext)) return unwrapMessage(viewOnceV2Ext);

    const edited = (value.editedMessage as Record<string, unknown> | undefined)?.message;
    if (isRecord(edited)) return unwrapMessage(edited);

    return value;
  };

  message = unwrapMessage(message);
  let content = '';
  let messageType = 'text';
  let mediaUrl: string | null = null;
  // IA-139: legenda e nome do arquivo saem do payload da Evolution e vão para
  // `messages.caption` / `messages.media_filename` (o `content` continua com o
  // fallback `[Imagem]`/`[Documento]`, então nada que já lê só `content` muda).
  let caption: string | null = null;
  let mediaFilename: string | null = null;

  if (!message) return { content, messageType, mediaUrl };

  // v2 serializa a URL de mídia como `url`; o waE2E do GO serializa `URL`
  // (tag do pb.go). A URL .enc reprova em magic-bytes e cai no fallback via
  // API — o que importa é não perder a mídia por causa do casing.
  const nodeUrl = (node: Record<string, unknown> | undefined): string | null =>
    (node?.url as string) || (node?.URL as string) || null;

  if (message.conversation) {
    content = message.conversation as string;
  } else if ((message.extendedTextMessage as Record<string, unknown>)?.text) {
    content = (message.extendedTextMessage as Record<string, unknown>).text as string;
  } else if (message.imageMessage) {
    messageType = 'image';
    const img = message.imageMessage as Record<string, unknown>;
    content = (img.caption as string) || '[Imagem]';
    caption = (img.caption as string) || null;
    mediaUrl = nodeUrl(img);
  } else if (message.videoMessage) {
    messageType = 'video';
    const vid = message.videoMessage as Record<string, unknown>;
    content = (vid.caption as string) || '[Vídeo]';
    caption = (vid.caption as string) || null;
    mediaUrl = nodeUrl(vid);
  } else if (message.audioMessage) {
    messageType = 'audio';
    content = '[Áudio]';
    mediaUrl = nodeUrl(message.audioMessage as Record<string, unknown>);
  } else if (message.documentMessage) {
    messageType = 'document';
    const doc = message.documentMessage as Record<string, unknown>;
    content = (doc.fileName as string) || '[Documento]';
    caption = (doc.caption as string) || null;
    mediaFilename = (doc.fileName as string) || null;
    mediaUrl = nodeUrl(doc);
  } else if (message.documentWithCaptionMessage) {
    messageType = 'document';
    const dwc = message.documentWithCaptionMessage as Record<string, unknown>;
    const innerDoc = (dwc.message as Record<string, unknown>)?.documentMessage as Record<string, unknown>;
    content = (innerDoc?.fileName as string) || (innerDoc?.caption as string) || '[Documento]';
    caption = (innerDoc?.caption as string) || null;
    mediaFilename = (innerDoc?.fileName as string) || null;
    mediaUrl = nodeUrl(innerDoc);
  } else if (message.locationMessage) {
    messageType = 'location';
    const loc = message.locationMessage as Record<string, unknown>;
    content = JSON.stringify({ latitude: loc.degreesLatitude, longitude: loc.degreesLongitude });
  } else if (message.stickerMessage || (data.messageType as string) === 'stickerMessage') {
    messageType = 'sticker';
    content = '[Sticker]';
  } else if (message.reactionMessage) {
    messageType = 'reaction';
    content = '';
  } else if (message.contactMessage || message.contactsArrayMessage) {
    messageType = 'contact';
    content = '[Contato]';
  } else if (message.pollCreationMessage) {
    messageType = 'poll';
    content = (message.pollCreationMessage as Record<string, unknown>).name as string || '[Enquete]';
  } else if (
    message.buttonsResponseMessage || message.templateButtonReplyMessage ||
    message.listResponseMessage || message.interactiveResponseMessage
  ) {
    // L-02: resposta do cliente a botão/lista vira o texto que ele tocou.
    // Sem rótulo, fica vazio e o webhook cai para o id selecionado.
    return { content: interactiveReplyText(message), messageType: 'text', mediaUrl: null, interactiveReply: true };
  }

  return { content, messageType, mediaUrl, caption, mediaFilename };
}
