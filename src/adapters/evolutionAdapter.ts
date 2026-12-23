/**
 * Adapters to convert evolution_messages from external DB
 * into the frontend's Message and Conversation types
 */
import type { EvolutionMessage, DerivedContact } from '@/types/evolutionExternal';
import type {
  ConversationContact,
  ConversationWithMessages,
} from '@/hooks/chat/useRealtimeMessages';
import { classifyMessageType, type NormalizedRealtimeMessage } from '@/hooks/realtime/realtimeUtils';

/**
 * Extract phone number from remote_jid (e.g. "5511999990001@s.whatsapp.net" → "5511999990001")
 */
export function jidToPhone(jid: string): string {
  return jid.replace(/@.*$/, '');
}

const CAMPOS_ENTREGA_PD79 = { delivery_post_started_at: null, manually_resolved_at: null } as const;
// Coluna da migration 20261128190000 (LGPD-1, expurgo por prazo) em messages e contacts. Item
// sintético do banco externo nunca foi anonimizado. Por spread, como a PD-79: o tipo gerado antigo
// não tem a coluna e o novo exige.
const CAMPOS_LGPD1 = { anonymized_at: null } as const;

/**
 * Convert an EvolutionMessage into the frontend's RealtimeMessage shape.
 *
 * O `message_type` cru vem do banco externo (enquete, visualização única, contato,
 * protocolo…). A tradução é a mesma do caminho real (classifyMessageType): os tipos
 * que a V2 não renderiza viram 'unsupported' com o motivo, em vez de 'text' vazio.
 */
export function evolutionToRealtimeMessage(evo: EvolutionMessage): NormalizedRealtimeMessage {
  const classification = classifyMessageType(
    evo.message_type,
    Boolean(evo.content || evo.caption || evo.media_url),
  );
  return {
    id: evo.id,
    contact_id: evo.contact_id || evo.remote_jid, // use remote_jid as fallback ID
    agent_id: evo.from_me ? 'system' : null,
    content: evo.content || evo.caption || '',
    sender: evo.from_me || evo.direction === 'outbound' ? 'agent' : 'contact',
    sender_participant_jid: null,
    sender_display_name: null,
    message_type: classification.messageType,
    ...(classification.unsupportedKind ? { unsupportedKind: classification.unsupportedKind } : {}),
    media_url: evo.media_url,
    is_read: evo.status === 'read',
    status: mapStatus(evo.status),
    status_updated_at: evo.status_at,
    created_at: evo.created_at,
    updated_at: evo.created_at,
    external_id: evo.message_id,
    whatsapp_connection_id: null,
    whatsapp_group_id: null,
    channel_connection_id: null,
    channel_type: 'whatsapp',
    is_edited: false,
    transcription: null,
    transcription_status: null,
    is_deleted: evo.deleted_at != null,
    audio_meme_id: null,
    caption: evo.caption ?? null,
    client_message_id: null,
    delivery_attempt_count: 0,
    delivery_claim_expires_at: null,
    delivery_claim_token: null,
    delivery_claimed_at: null,
    delivery_claimed_by: null,
    delivery_last_claim_token: null,
    link_preview: null,
    media_filename: null,
    media_mimetype: null,
    media_size: null,
    media_type: null,
    media_meta: null,
    ptt: null,
    reply_to_id: null,
    transcribed_at: null,
    // Colunas da migration 20261111160000. Por spread: o tipo gerado antigo não as tem e o novo exige.
    ...CAMPOS_ENTREGA_PD79,
    ...CAMPOS_LGPD1,
  };
}

function mapStatus(evoStatus: string): 'sent' | 'delivered' | 'read' | 'failed' | null {
  const mapping: Record<string, 'sent' | 'delivered' | 'read' | 'failed'> = {
    sent: 'sent',
    delivered: 'delivered',
    read: 'read',
    received: 'delivered',
    played: 'read',
    failed: 'failed',
    error: 'failed',
  };
  return mapping[evoStatus] || 'sent';
}

/**
 * Derive unique contacts from a list of evolution messages
 */
export function deriveContactsFromMessages(messages: EvolutionMessage[]): DerivedContact[] {
  const contactMap = new Map<string, DerivedContact>();

  for (const msg of messages) {
    if (!msg.remote_jid) continue;

    const existing = contactMap.get(msg.remote_jid);
    const isUnread = !msg.from_me && msg.status !== 'read';

    if (!existing) {
      contactMap.set(msg.remote_jid, {
        remoteJid: msg.remote_jid,
        pushName: msg.push_name,
        phone: jidToPhone(msg.remote_jid),
        lastMessageAt: msg.created_at,
        messageCount: 1,
        unreadCount: isUnread ? 1 : 0,
        lastMessageContent: msg.content || msg.caption,
        lastMessageDirection: msg.direction,
        instanceName: msg.instance_name,
      });
    } else {
      existing.messageCount++;
      if (isUnread) existing.unreadCount++;
      if (!existing.pushName && msg.push_name) existing.pushName = msg.push_name;
      if (new Date(msg.created_at) > new Date(existing.lastMessageAt)) {
        existing.lastMessageAt = msg.created_at;
        existing.lastMessageContent = msg.content || msg.caption;
        existing.lastMessageDirection = msg.direction;
      }
    }
  }

  return Array.from(contactMap.values()).sort(
    (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
  );
}

/**
 * Convert a DerivedContact into the frontend's ConversationContact shape
 */
export function derivedToConversationContact(dc: DerivedContact): ConversationContact {
  return {
    id: dc.remoteJid, // Use jid as ID since evolution_contacts is empty
    name: dc.pushName || dc.phone,
    surname: null,
    nickname: dc.pushName,
    phone: dc.phone,
    // Espelha a coluna gerada de `contacts` para o ContactRow sintético.
    phone_search_digits: dc.phone.replace(/[^0-9]/g, ''),
    email: null,
    avatar_url: null,
    // Contato derivado do WhatsApp nunca nasce bloqueado (o bloqueio e estado do cadastro).
    blocked_at: null,
    blocked_by: null,
    tags: null,
    company: null,
    // Contato derivado do WhatsApp nao traz endereco: so existe no cadastro manual.
    postal_code: null,
    address: null,
    address_number: null,
    neighborhood: null,
    city: null,
    state: null,
    latitude: null,
    longitude: null,
    job_title: null,
    assigned_to: null,
    queue_id: null,
    created_at: dc.lastMessageAt,
    updated_at: dc.lastMessageAt,
    // Contato derivado nao existe no banco: nunca foi marcado como excluido.
    deleted_at: null,
    whatsapp_connection_id: null,
    channel_connection_id: null,
    channel_type: 'whatsapp',
    contact_type: 'whatsapp',
    group_category: null,
    ai_sentiment: null,
    // Colunas de projecao de IA existem em contacts, mas contato derivado do
    // WhatsApp nao tem analise de IA associada.
    ai_projection_analysis_id: null,
    ai_projection_updated_at: null,
    // Ausencia representavel: contato derivado do WhatsApp nao tem analise de
    // IA, logo nao tem prioridade — 'medium' era valor fabricado (mascara de
    // ausencia na tela). A coluna e nullable no schema.
    ai_priority: null,
    consent_status: 'opt_in',
    // Canal de entrada do contato derivado é o próprio WhatsApp (a projeção nasce de mensagem
    // evolution): `null` dizia "origem desconhecida" para um contato que veio do WhatsApp.
    lead_origin: 'whatsapp',
    lead_score: 0,
    notes: null,
    risk_score: 0,
    avatar_fetch_attempted_at: null,
    conversation_status: 'open',
    conversation_status_changed_at: null,
    // Ultimo sinal de conversa e coluna nullable de `contacts`; contato derivado
    // so tem o historico das mensagens, nunca registro de sinal.
    zapp_ultimo_sinal_em: null,
    // Presenca real do WhatsApp: contato derivado apenas do historico nao tem
    // evento de presenca associado, entao o estado e ausencia (colunas nullable).
    presence_status: null,
    presence_updated_at: null,
    last_seen_at: null,
    is_lid_legacy: false,
    // Contato derivado do WhatsApp nao esta no cadastro: nunca recebeu o selo VIP.
    is_vip: false,
    ...CAMPOS_LGPD1,
  };
}

/**
 * Build ConversationWithMessages from evolution messages grouped by remote_jid
 */
export function buildExternalConversations(
  messages: EvolutionMessage[]
): ConversationWithMessages[] {
  const derivedContacts = deriveContactsFromMessages(messages);
  const messagesByJid = new Map<string, EvolutionMessage[]>();

  for (const msg of messages) {
    if (!msg.remote_jid) continue;
    const existing = messagesByJid.get(msg.remote_jid) || [];
    existing.push(msg);
    messagesByJid.set(msg.remote_jid, existing);
  }

  return derivedContacts.map((dc) => {
    const contact = derivedToConversationContact(dc);
    const evoMessages = messagesByJid.get(dc.remoteJid) || [];
    const realtimeMessages = evoMessages
      .map(evolutionToRealtimeMessage)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    const unreadCount = realtimeMessages.filter((m) => !m.is_read && m.sender === 'contact').length;
    const lastMessage =
      realtimeMessages.length > 0 ? realtimeMessages[realtimeMessages.length - 1] : null;

    return { contact, messages: realtimeMessages, unreadCount, lastMessage };
  });
}
