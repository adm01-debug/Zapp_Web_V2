// Shared helpers for Evolution API webhook and sync functions
import { evoFetch, extractAvatarUrl } from './evolution-send.ts';
import { downloadMediaWithEgressPolicy, SMALL_MEDIA_DOWNLOAD_MAX_BYTES } from "./media-egress.ts";
import type { EvolutionDbClient } from "./evolution-types.ts";

export interface WebhookPayload {
  event: string;
  instance: string;
  data: Record<string, unknown> | Record<string, unknown>[];
  destination?: string;
  date_time?: string;
  sender?: string;
  server_url?: string;
  apikey?: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeEventName(event?: string): string {
  return (event || '').trim().toLowerCase().replace(/_/g, '.');
}

export function toEventRecords(data: unknown, collectionKeys: string[] = []): Record<string, unknown>[] {
  if (Array.isArray(data)) return data.filter(isRecord);
  if (!isRecord(data)) return [];
  for (const key of collectionKeys) {
    const collection = data[key];
    if (Array.isArray(collection)) return collection.filter(isRecord);
  }
  return [data];
}

export function normalizePhone(rawJid?: string): string | null {
  if (!rawJid) return null;

  // LIDs usam sufixo @lid — identificador de dispositivo vinculado, nao numero E.164.
  // Rejeitar antes de strip para nao criar contatos-LID fragmentados (E35).
  if (rawJid.includes('@lid')) {
    const lidDigits = rawJid.replace(/@lid.*/, '').replace(/\D/g, '');
    console.warn(`[normalizePhone] LID rejeitado (${lidDigits.length} digitos): ${lidDigits.substring(0, 6)}***`);
    return null;
  }

  const sanitized = rawJid
    .trim()
    .replace(/:\d+(?=@)/, '')
    .replace('@s.whatsapp.net', '')
    .replace('@g.us', '')
    .replace('@broadcast', '')
    .replace(/^\+/, '');

  const digitsOnly = sanitized.replace(/\D/g, '');

  // Fallback: LIDs que chegam sem sufixo @lid tem >= 14 digitos. Heuristica de
  // tamanho + prefixo, nao validacao real de E.164/DDI — numeros internacionais
  // legitimos de 14-15 digitos (E.164 permite ate 15) tambem caem aqui.
  // Grupos WhatsApp (prefixo 120363/120392/120415/120496) sao excecoes validas.
  if (digitsOnly.length >= 14 && !/^12(0363|0392|0415|0496)/.test(digitsOnly)) {
    console.warn(`[normalizePhone] ${digitsOnly.length} digitos rejeitados como possivel LID: ${digitsOnly.substring(0, 6)}***`);
    return null;
  }

  return digitsOnly || sanitized || null;
}

// LIDs sem sufixo @lid tem 14-15 digitos nus (mesma heuristica de normalizePhone).
// A regex de "digito puro" abaixo aceita 10-15 digitos, entao sem essa distincao
// um LID em remoteJid (primeiro no array de candidatos) vence um telefone real
// em remoteJidAlt via .find() por ordem de posicao, nao por confiabilidade.
const isLidLengthDigits = (jid: string) => /^\+?\d{14,15}$/.test(jid);

// JID de chat de grupo do WhatsApp (ex.: 120363421234567890@g.us).
export const isGroupJid = (jid?: string | null): boolean =>
  typeof jid === 'string' && jid.includes('@g.us');

export function resolveBestJid(...candidates: Array<string | null | undefined>): string | null {
  const valid = candidates
    .map((candidate) => candidate?.trim())
    .filter((candidate): candidate is string => Boolean(candidate));

  if (valid.length === 0) return null;

  return valid.find((jid) => jid.includes('@s.whatsapp.net'))
    ?? valid.find((jid) => /^\+?\d{10,15}$/.test(jid) && !isLidLengthDigits(jid))
    ?? valid.find((jid) => jid.includes('@g.us'))
    ?? valid.find((jid) => /^\+?\d{10,15}$/.test(jid))
    ?? valid.find((jid) => !jid.includes('@lid'))
    ?? valid[0]
    ?? null;
}

// Campos que identificam o CHAT de um evento (não o autor). O `participant`/
// `sender` de uma mensagem de grupo aponta o autor DENTRO do grupo — nunca o chat.
const CHAT_JID_FIELDS = ['remoteJid', 'remoteJidAlt', 'chatId', 'chatJid'] as const;

// JID do chat do evento: primeiro campo de chat não-vazio entre os sources, na
// ordem em que foram passados (o key/entry do evento vem primeiro; os demais são
// o mesmo evento em outro embrulho). Olha o source e o `key` aninhado.
function firstChatJid(sources: unknown[]): string | null {
  for (const source of sources) {
    const jid = eventChatJid(source);
    if (jid) return jid;
  }
  return null;
}

function eventChatJid(source: unknown): string | null {
  if (typeof source === 'string') return source.trim() || null;
  if (!isRecord(source)) return null;
  const holders: Record<string, unknown>[] = [];
  if (isRecord(source.key)) holders.push(source.key);
  holders.push(source);
  for (const holder of holders) {
    for (const field of CHAT_JID_FIELDS) {
      const value = holder[field];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  }
  return null;
}

export function resolveEventJid(...sources: unknown[]): string | null {
  // Classifica o CHAT do evento ANTES de resolver a identidade do autor.
  // Num evento de grupo, o chat é o `remoteJid` (@g.us) e o `participant`/`sender`
  // do key é o autor DENTRO do grupo — não um interlocutor 1:1. Sem separar os dois,
  // resolveBestJid() prefere o telefone do participante e a mensagem do grupo entra
  // no inbox direto dele (R2-API-005). Só campos de CHAT do próprio evento são
  // olhados; um grupo citado no contextInfo de uma conversa direta não reclassifica.
  const chatJid = firstChatJid(sources);
  if (isGroupJid(chatJid)) return chatJid;

  const candidates: string[] = [];
  const seen = new Set<string>();
  const directFields = [
    'remoteJid', 'remoteJidAlt', 'participant', 'participantAlt',
    'sender', 'senderAlt', 'senderJid', 'senderLid',
    'from', 'fromAlt', 'fromJid',
    'chatId', 'chatJid', 'jid', 'jidAlt',
    'author', 'authorAlt', 'user', 'userJid', 'owner', 'recipient',
  ];

  const pushCandidate = (value: unknown) => {
    if (typeof value !== 'string') return;
    const normalized = value.trim();
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    candidates.push(normalized);
  };

  const collectFields = (record: Record<string, unknown>) => {
    for (const field of directFields) pushCandidate(record[field]);
  };

  const collectSource = (source: unknown) => {
    if (typeof source === 'string') {
      pushCandidate(source);
      return;
    }

    if (!isRecord(source)) return;

    collectFields(source);

    const nestedRecords = [
      source.key,
      source.contextInfo,
      source.messageContextInfo,
      source.message,
    ];

    for (const nested of nestedRecords) {
      if (!isRecord(nested)) continue;
      collectFields(nested);

      for (const value of Object.values(nested)) {
        if (!isRecord(value)) continue;
        collectFields(value);
        if (isRecord(value.contextInfo)) collectFields(value.contextInfo);
        if (isRecord(value.messageContextInfo)) collectFields(value.messageContextInfo);
        if (isRecord(value.message)) collectFields(value.message);
      }
    }
  };

  for (const source of sources) collectSource(source);

  return resolveBestJid(...candidates);
}

export const STATUS_PRIORITY: Record<string, number> = {
  'sending': 0, 'sent': 1, 'delivered': 2, 'read': 3, 'played': 3,
  'failed': -1, 'deleted': 99, 'received': 1,
};

export function shouldUpdateStatus(currentStatus: string | null, newStatus: string): boolean {
  if (!currentStatus) return true;
  if (newStatus === 'deleted') return true;
  // 'failed' NAO e mais um passe livre: o STATUS_PRIORITY dele e -1, entao a
  // comparacao normal ja impedia o rebaixamento — o `|| newStatus === 'failed'`
  // de antes furava essa regra e um ERROR do provedor que chegasse DEPOIS do
  // DELIVERY_ACK/READ apagava a entrega ja confirmada (delivered/read -> failed).
  // Continua valendo a partir de 'sending'/desconhecido (que e quando o erro
  // realmente importa).
  if (newStatus === 'failed') return (STATUS_PRIORITY[currentStatus] ?? 0) <= 0;
  const currentPriority = STATUS_PRIORITY[currentStatus] ?? 0;
  const newPriority = STATUS_PRIORITY[newStatus] ?? 0;
  return newPriority > currentPriority;
}

/** Conteudo normalizado para comparar o eco ao da linha pendente. */
export function normalizeOutboundContent(content: string | null | undefined): string {
  if (typeof content !== 'string') return '';
  return content.replace(/\s+/g, ' ').trim();
}

export interface PendingOutboundClaim {
  id: string;
  claimToken: string;
}

/**
 * Acha a linha outbound PENDENTE que um eco (send.message) ou um recibo
 * (messages.update) pode adotar — e so ela.
 *
 * Defeito corrigido (12/10/2026): o casamento antigo pegava QUALQUER linha
 * `sender='agent'` do mesmo tipo com `external_id` nulo dentro de 60s/300s,
 * ordenava por `created_at ASC` e adotava a primeira. Dai:
 *   a) duas mensagens seguidas — o eco da segunda caia na primeira (recibo na
 *      linha errada);
 *   b) mensagem digitada no celular adotava uma linha 'failed' (o unico filtro
 *      era `external_id` nulo) — ressuscitava envio que tinha falhado;
 *   c) na corrida envio x webhook estampava o `external_id` ANTES do
 *      `complete_outbound_message`, que entao conflitava (502 "Erro ao enviar"
 *      numa mensagem que o provedor ja tinha entregado).
 *
 * Regras agora:
 *   - `status='sending'` e `external_id` nulo: nunca adota 'failed'/terminal;
 *   - CLAIM DE ENTREGA VIVO (`delivery_claim_expires_at` no futuro, o que implica
 *     `delivery_claim_token` preenchido): e a evidencia de que o message-delivery
 *     esta enviando ESTA linha. Sem claim vivo — mensagem digitada no celular —
 *     nao ha linha nossa para adotar;
 *   - conteudo do eco igual ao da linha (quando o eco traz texto): e o que
 *     desempata duas mensagens seguidas;
 *   - sem conteudo (recibo) so adota quando ha exatamente UM candidato; com dois
 *     ou mais e ambiguo, nao adota (fail-closed);
 *   - erro de consulta nao adota nada.
 * Devolve o claim token junto: o chamador limpa o claim e o guarda em
 * `delivery_last_claim_token`, que e o que faz o `complete_outbound_message`
 * enxergar a adocao como IDEMPOTENTE em vez de conflito.
 */
export async function findPendingOutboundClaim(
  supabase: EvolutionDbClient,
  opts: {
    contactId: string;
    connectionId: string;
    messageType?: string;
    content?: string | null;
    limit?: number;
  },
): Promise<PendingOutboundClaim | null> {
  let query = supabase.from('messages')
    .select('id, content, message_type, delivery_claim_token')
    .eq('whatsapp_connection_id', opts.connectionId)
    .eq('contact_id', opts.contactId)
    .eq('sender', 'agent')
    .eq('status', 'sending')
    .is('external_id', null)
    .gte('delivery_claim_expires_at', new Date().toISOString());
  if (opts.messageType) query = query.eq('message_type', opts.messageType);

  const { data, error } = await query
    .order('created_at', { ascending: true })
    .limit(opts.limit ?? 10);
  if (error || !Array.isArray(data)) return null;

  const candidates = data.filter((row) =>
    typeof row.id === 'string' && typeof row.delivery_claim_token === 'string'
  );
  const wanted = normalizeOutboundContent(opts.content);
  const chosen = wanted
    ? candidates.find((row) => normalizeOutboundContent(row.content as string | null) === wanted) ?? null
    : (candidates.length === 1 ? candidates[0] : null);
  if (!chosen) return null;
  return { id: chosen.id as string, claimToken: chosen.delivery_claim_token as string };
}

// ─────────────────────────────────────────────────────────────────────────────
// CONNECTION CACHE
//
// whatsapp_connections has exactly 2 rows but was receiving 37.9M seq scans
// because getConnectionByInstance() queried it on every single message.
//
// Deno isolates are stateful between warm invocations (module-level state
// persists). A module-level Map acts as an L1 cache: lookup is O(1) vs a
// network round-trip to Postgres.
//
// TTL: 5 minutes. Low enough that connection changes propagate in reasonable
// time; high enough to absorb thousands of webhook bursts per minute.
//
// Invalidation: call invalidateConnectionCache(instance) whenever a
// connection.update or disconnect event is received (done in
// evolution-webhook-handlers.ts → handleConnectionUpdate).
//
// R2-API-004: só AUSÊNCIA CONFIRMADA entra no cache. Erro de consulta é erro
// — não "instância sem conexão".
// ─────────────────────────────────────────────────────────────────────────────
const CONNECTION_CACHE_TTL_MS = 5 * 60 * 1_000; // 5 minutes

interface CachedConnection {
  data: { id: string } | null;
  expiresAt: number;
}

// Shared across warm invocations within the same isolate.
const connectionCache = new Map<string, CachedConnection>();

export function invalidateConnectionCache(instance?: string): void {
  if (instance) {
    connectionCache.delete(instance);
  } else {
    connectionCache.clear();
  }
}

// deno-lint-ignore no-explicit-any
export async function getConnectionByInstance(
  supabase: EvolutionDbClient,
  instance: string,
): Promise<{ id: string } | null> {
  const now = Date.now();
  const cached = connectionCache.get(instance);

  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const { data, error } = await supabase
    .from('whatsapp_connections')
    .select('id')
    .eq('instance_id', instance)
    .maybeSingle();

  // R2-API-004: erro de consulta NÃO é ausência de conexão. Antes o erro era
  // descartado e o `data` nulo que o PostgREST devolve junto dele entrava no
  // cache por 5 min — a instância passava a responder "sem conexão" e os
  // handlers que só escopam por whatsapp_connection_id QUANDO a conexão existe
  // (send/update/delete) mutavam sem filtro. Aqui: não cacheia e propaga; o
  // chamador (webhook) devolve 500 e o provedor reprocessa — fail-closed, e a
  // próxima tentativa volta a consultar o banco.
  if (error) {
    throw new Error(`Falha ao resolver conexão da instância ${instance}: ${error.message}`);
  }

  // Ausência confirmada (sem erro) é resultado estável: pode ficar no cache.
  connectionCache.set(instance, {
    data: data as { id: string } | null,
    expiresAt: now + CONNECTION_CACHE_TTL_MS,
  });

  return data as { id: string } | null;
}

// deno-lint-ignore no-explicit-any
export async function getContactByPhone(
  supabase: EvolutionDbClient,
  phone: string,
  connectionId: string
): Promise<{ id: string; avatar_url: string | null; assigned_to: string | null; name: string | null } | null> {
  const phonesVariants = generatePhoneVariants(phone);
  const { data } = await supabase
    .from('contacts')
    .select('id, avatar_url, assigned_to, name')
    .in('phone', phonesVariants)
    .eq('whatsapp_connection_id', connectionId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
    .limit(1)
    .maybeSingle();
  
  // If not found with connection filter, try without it (contact may belong to another connection)
  if (!data) {
    const { data: anyConnection } = await supabase
      .from('contacts')
      .select('id, avatar_url, assigned_to, name')
      .in('phone', phonesVariants)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (anyConnection) {
      // Update the contact's connection to the current one
      await supabase.from('contacts')
        .update({ whatsapp_connection_id: connectionId, updated_at: new Date().toISOString() })
        .eq('id', anyConnection.id);
      console.log(`[CONTACT] Found contact ${anyConnection.id} via phone variant, relinked to connection ${connectionId}`);
      return anyConnection as {
        id: string; avatar_url: string | null; assigned_to: string | null; name: string | null;
      };
    }
  }
  
  return data as {
    id: string; avatar_url: string | null; assigned_to: string | null; name: string | null;
  } | null;
}

/**
 * Generate phone number variants to handle Brazilian 9th digit discrepancy.
 * WhatsApp/Evolution may use numbers with or without the 9th digit for mobile numbers.
 * E.g., 5564984450900 (with 9) vs 556484450900 (without 9)
 */
export function generatePhoneVariants(phone: string): string[] {
  const clean = phone.replace(/\D/g, '').replace(/^\+/, '');
  const variants = new Set<string>([clean, `+${clean}`, phone]);
  
  // Brazilian number handling (country code 55)
  if (clean.startsWith('55') && clean.length >= 12) {
    const ddd = clean.substring(2, 4);
    const rest = clean.substring(4);
    
    // If has 9th digit (9 digits after DDD = total 13 with country code)
    if (clean.length === 13 && rest.startsWith('9')) {
      // Add variant WITHOUT 9th digit
      const without9 = `55${ddd}${rest.substring(1)}`;
      variants.add(without9);
    }
    
    // If missing 9th digit (8 digits after DDD = total 12 with country code)
    if (clean.length === 12) {
      // Add variant WITH 9th digit
      const with9 = `55${ddd}9${rest}`;
      variants.add(with9);
    }
  }
  
  return [...variants];
}

export async function fetchProfilePicFromApi(instance: string, phone: string): Promise<string | null> {
  try {
    const evolutionUrl = Deno.env.get('EVOLUTION_API_URL');
    const evolutionKey = Deno.env.get('EVOLUTION_API_KEY');
    if (!evolutionUrl || !evolutionKey) return null;
    const baseUrl = evolutionUrl.replace(/\/+$/, '');
    const resp = await evoFetch(baseUrl, evolutionKey,
      `/chat/fetchProfilePictureUrl/${instance}`, { number: phone },
      (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(5000) }));
    if (!resp.ok) return null;
    const result = await resp.json();
    return extractAvatarUrl(result);
  } catch { return null; }
}

/**
 * Caminho fixo por telefone dentro do bucket avatars.
 *
 * Antes o nome levava Date.now e persistProfilePicture apagava os arquivos
 * antigos do numero ANTES de subir o novo. Dois webhooks simultaneos do mesmo
 * contato - contacts.upsert e messages.upsert na criacao - apagavam o arquivo
 * um do outro, e o UPDATE que chegava por ultimo gravava no contato a URL de um
 * objeto ja removido. 99 contatos ficaram sem foto entre 28/08 e 04/09/2026,
 * com mediana de 833ms entre os dois arquivos.
 *
 * Com caminho fixo o objeto e sobrescrito, nunca removido: nenhuma URL gravada
 * aponta para arquivo inexistente, qualquer que seja a ordem das chamadas.
 */
export function avatarObjectPath(phone: string): string {
  return `avatars/${phone.replace(/\D/g, '')}.jpg`;
}

// deno-lint-ignore no-explicit-any
export async function persistProfilePicture(supabase: EvolutionDbClient, phone: string, profilePicUrl: string): Promise<string | null> {
  try {
    // R2-API-009: a URL do avatar vem da resposta da Evolution — mesmo
    // tratamento de egress (destino validado + teto de bytes) do resto da mídia.
    const download = await downloadMediaWithEgressPolicy(profilePicUrl, {
      maxBytes: SMALL_MEDIA_DOWNLOAD_MAX_BYTES, timeoutMs: 5000, logTag: 'AVATAR',
    });
    const bytes = download?.bytes;
    if (!bytes || bytes.length < 100) return null;

    const storagePath = avatarObjectPath(phone);

    const { error } = await supabase.storage.from('avatars').upload(storagePath, bytes, {
      contentType: 'image/jpeg', cacheControl: '604800', upsert: true,
    });
    if (error) { console.error('Avatar upload error:', error); return null; }

    const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(storagePath);
    // ?v= quebra o cache do CDN e do navegador, ja que o caminho nao muda mais
    return `${urlData.publicUrl}?v=${Date.now()}`;
  } catch (err) { console.error('Avatar persist error:', err); return null; }
}

// deno-lint-ignore no-explicit-any
export async function handleReactionEvent(supabase: EvolutionDbClient, instance: string, reactionMessage: Record<string, unknown>, actorFromMe: boolean) {
  const emoji = (reactionMessage.text as string) || '';
  const reactKey = reactionMessage.key as Record<string, unknown> | undefined;
  if (!reactKey?.id) return;

  // Escopado por whatsapp_connection_id: o mesmo external_id existe em outras
  // conexoes — sem o filtro a reacao caia na mensagem de outra conexao (e o
  // maybeSingle estourava com multiplas linhas). Sem conexao resolvida nao ha
  // escopo seguro: retorna (fail-closed). O delete/upsert em message_reactions
  // fica escopado pelo message_id resolvido (a tabela nao tem coluna de conexao).
  const connection = await getConnectionByInstance(supabase, instance);
  if (!connection?.id) {
    console.warn(`Reaction ignored -- instance ${instance} has no connection`);
    return;
  }

  const targetExternalId = reactKey.id as string;
  // order+limit(1): mesmo escopo do indice unico ux_messages_dedup
  // (connection + external_id + sender quando key.fromMe vem no evento);
  // o limit evita o maybeSingle estourar com duplicata concorrente.
  let targetQuery = supabase.from('messages').select('id, contact_id, agent_id')
    .eq('external_id', targetExternalId).eq('whatsapp_connection_id', connection.id);
  if (typeof reactKey.fromMe === 'boolean') {
    targetQuery = targetQuery.eq('sender', reactKey.fromMe ? 'agent' : 'contact');
  }
  const { data: targetMessage } = await targetQuery
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!targetMessage) { console.log(`Reaction target not found: ${targetExternalId}`); return; }

  // Uma reação por (mensagem, autor): cliente = contact_id (user_id nulo),
  // empresa = user_id do agente. A empresa não grava contact_id — senão o
  // UNIQUE(message_id, contact_id, emoji) colidiria com a reação do cliente.
  const authorColumn = actorFromMe ? 'user_id' : 'contact_id';
  const otherColumn = actorFromMe ? 'contact_id' : 'user_id';
  const authorId = (actorFromMe ? targetMessage.agent_id : targetMessage.contact_id) as string | null;
  // reaction_author_check exige autor: sem autor resolvido, nada de dono inventado.
  if (!authorId) { console.log(`Reaction target ${targetExternalId} has no ${authorColumn} — skipping`); return; }

  // Limpa SÓ a reação anterior do MESMO autor: é a troca de emoji substituindo
  // (o onConflict por (.., emoji) deixava as duas) sem tocar a do outro autor.
  const { error: clearErr } = await supabase.from('message_reactions').delete()
    .eq('message_id', targetMessage.id).eq(authorColumn, authorId).is(otherColumn, null);
  if (clearErr) { console.error('Error clearing previous reaction:', clearErr); return; }

  if (emoji === '') {
    await supabase.from('messages').update({ updated_at: new Date().toISOString() }).eq('id', targetMessage.id);
    console.log(`Reaction removed on message ${targetExternalId}`);
    return;
  }

  const { error: upsertErr } = await supabase.from('message_reactions').upsert(
    { message_id: targetMessage.id, [authorColumn]: authorId, emoji },
    { onConflict: `message_id,${authorColumn},emoji` }
  );
  if (upsertErr) { console.error('Error upserting reaction:', upsertErr); return; }
  await supabase.from('messages').update({ updated_at: new Date().toISOString() }).eq('id', targetMessage.id);
  console.log(`Reaction synced: ${emoji} on message ${targetExternalId}`);
}
