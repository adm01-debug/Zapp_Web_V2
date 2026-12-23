// Shared media persistence helpers for Evolution API functions
import { isRecord } from "./evolution-helpers.ts";
import { evoFetch, extractBase64Media } from "./evolution-send.ts";
import { resolveInstanceToken } from "./evolution-instance-token.ts";
import { downloadMediaWithEgressPolicy } from "./media-egress.ts";
import type { EvolutionDbClient } from "./evolution-types.ts";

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
): Promise<string | null> {
  try {
    // R2-API-009: a URL vem do payload do webhook — só sai para destino da
    // política de egress (CDN WhatsApp https + origens confiáveis), com
    // redirect revalidado e teto de bytes em streaming.
    const download = await downloadMediaWithEgressPolicy(cdnUrl, { timeoutMs: 15000, logTag: "MEDIA" });
    if (!download) return null;

    const bytes = download.bytes;
    if (bytes.length < 100) { console.error(`[MEDIA] File too small (${bytes.length} bytes)`); return null; }

    if (!isValidMediaBytes(bytes, messageType)) {
      console.warn(`[MEDIA] Downloaded ${messageType} file (${bytes.length} bytes) appears encrypted or corrupted — magic bytes: ${Array.from(bytes.slice(0, 4)).map(b => b.toString(16).padStart(2, '0')).join(' ')}. Falling back to API.`);
      return null;
    }

    const extMap: Record<string, string> = { image: 'jpg', video: 'mp4', audio: 'ogg', document: 'bin' };
    const contentTypeMap: Record<string, string> = { image: 'image/jpeg', video: 'video/mp4', audio: 'audio/ogg', document: 'application/octet-stream' };
    const respContentType = download.contentType || contentTypeMap[messageType] || 'application/octet-stream';
    const ext = detectExtension(respContentType, extMap[messageType] || 'bin');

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
    if (uploadErr) { console.error(`[MEDIA] Upload error for ${messageType}:`, uploadErr); return null; }

    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(fileName);
    console.log(`[MEDIA] Persisted ${messageType} (${(bytes.length / 1024).toFixed(1)}KB) → ${urlData.publicUrl}`);
    return urlData.publicUrl;
  } catch (err) { console.error(`[MEDIA] persistMediaToStorage error:`, err); return null; }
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
): Promise<string | null> {
  try {
    let mimeType = mimetypeHint || '';
    if (!mimeType && b64.startsWith('data:')) mimeType = b64.slice(5, b64.indexOf(';')) || '';

    const raw = b64.includes(',') ? b64.split(',')[1] : b64;
    const binaryStr = atob(raw);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
    if (bytes.length < 100) return null;

    if (!isValidMediaBytes(bytes, messageType)) {
      console.warn(`[MEDIA] base64 ${messageType} reprovado em magic-bytes (${bytes.length}B)`);
      return null;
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

    const safeId = messageId.replace(/[^a-zA-Z0-9]/g, '');
    const fileName = contactId
      ? `${contactId}/${messageType}/${safeId}.${ext}`
      : `${messageType}/${safeId}.${ext}`;
    const bucket = messageType === 'audio' ? 'audio-messages' : 'whatsapp-media';

    const { error: uploadErr } = await supabase.storage.from(bucket).upload(fileName, bytes, {
      contentType: mimeType, cacheControl: '31536000', upsert: true,
    });
    if (uploadErr) { console.error(`[MEDIA] base64 upload error:`, uploadErr); return null; }

    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(fileName);
    console.log(`[MEDIA] Persisted ${messageType} base64 (${(bytes.length / 1024).toFixed(1)}KB)`);
    return urlData.publicUrl;
  } catch (err) { console.error(`[MEDIA] persistBase64Media error:`, err); return null; }
}

// deno-lint-ignore no-explicit-any
export async function persistMediaViaApi(
  supabase: EvolutionDbClient,
  instance: string,
  data: Record<string, unknown>,
  messageType: string,
  messageId: string,
  contactId?: string,
): Promise<string | null> {
  try {
    const evolutionUrl = Deno.env.get('EVOLUTION_API_URL');
    const evolutionKey = Deno.env.get('EVOLUTION_API_KEY');
    if (!evolutionUrl || !evolutionKey) return null;

    const baseUrl = evolutionUrl.replace(/\/+$/, '');
    // E20: `getBase64FromMediaMessage` e rota de instancia (auth instance na
    // GO). Sem o token da conexao, a GO escolhe a instancia pela credencial
    // global e a midia baixada seria de OUTRA conexao.
    const instanceToken = await resolveInstanceToken(supabase, instance);
    if (!instanceToken) {
      // Sem token da conexão a GO responderia com a instância da credencial
      // global. Melhor não baixar mídia do que gravar a mídia da outra conexão.
      console.error(`[MEDIA] sem token para a conexão ${instance} — mídia não baixada`);
      return null;
    }
    const resp = await evoFetch(baseUrl, evolutionKey,
      `/chat/getBase64FromMediaMessage/${instance}`,
      { message: { key: data.key, message: data.message }, convertToMp4: false },
      // Fetcher padrão (com timeout): o teste captura a requisição pelo
      // `fetch` global e prova o header apikey da conexão.
      (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(15000) }),
      "POST",
      undefined,
      instanceToken);

    if (!resp.ok) { console.error(`[MEDIA] getBase64 API error (${resp.status})`); return null; }

    const result = await resp.json();
    const media = extractBase64Media(result);
    if (!media) return null;
    return await persistBase64Media(supabase, media.base64, media.mimetype, messageType, messageId, contactId);
  } catch (err) { console.error(`[MEDIA] persistMediaViaApi error:`, err); return null; }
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
    // IA-139: imagem e vídeo também chegam com `fileName` quando o remetente manda
    // o arquivo nomeado. Sem esta linha `media_filename` só era gravado em documento.
    mediaFilename = (img.fileName as string) || null;
    mediaUrl = nodeUrl(img);
  } else if (message.videoMessage) {
    messageType = 'video';
    const vid = message.videoMessage as Record<string, unknown>;
    content = (vid.caption as string) || '[Vídeo]';
    caption = (vid.caption as string) || null;
    mediaFilename = (vid.fileName as string) || null;
    mediaUrl = nodeUrl(vid);
  } else if (message.audioMessage) {
    messageType = 'audio';
    content = '[Áudio]';
    mediaUrl = nodeUrl(message.audioMessage as Record<string, unknown>);
  } else if (message.documentMessage) {
    messageType = 'document';
    const doc = message.documentMessage as Record<string, unknown>;
    // IA-139: sem `fileName`, a legenda é o único texto que o documento carrega —
    // cair direto em '[Documento]' apagava a legenda da leitura que só olha
    // `content` (mesma ordem já usada no ramo documentWithCaptionMessage abaixo).
    content = (doc.fileName as string) || (doc.caption as string) || '[Documento]';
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
