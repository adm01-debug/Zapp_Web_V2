import { useCallback } from 'react';
import type { HttpMethod } from './useEvolutionApiCore';
import type { SendMessageParams, ContactCard, PollParams, ListSection, ButtonItem } from '../integrations/evolutionApi.types';

/**
 * Sub-hook de mensagens da Evolution.
 *
 * `withToast` continua na assinatura porque o orquestrador (`useEvolutionApi`)
 * o passa; hoje nenhuma função daqui dispara toast — as seis que disparavam
 * (`pinChat`, `unpinChat`, `starMessage`, `clearChat`, `setDisappearingMessages`
 * e `muteChat`) foram removidas por não terem tratador na Edge.
 */
export function useEvolutionMessaging(
  callApi: (action: string, body?: object, method?: HttpMethod) => Promise<any>,
  withToast: (action: string, body: object | undefined, successMsg: string, errorMsg: string, method?: HttpMethod) => Promise<any>
) {
  // ============================================================
  // SEND MESSAGES
  // ============================================================
  
  const sendTextMessage = useCallback((instanceName: string, number: string, text: string, options?: { delay?: number; quoted?: SendMessageParams['quoted']; mentioned?: string[] }) =>
    callApi('send-text', { instanceName, number, text, ...options }), [callApi]);

  const sendMediaMessage = useCallback((params: SendMessageParams) =>
    callApi('send-media', params), [callApi]);

  const sendAudioMessage = useCallback((instanceName: string, number: string, mediaUrl: string, options?: { encoding?: boolean; delay?: number }) =>
    callApi('send-audio', { instanceName, number, mediaUrl, ...options }), [callApi]);

  const sendStickerMessage = useCallback((instanceName: string, number: string, sticker: string) =>
    callApi('send-sticker', { instanceName, number, sticker }), [callApi]);

  const sendLocationMessage = useCallback((params: SendMessageParams) =>
    callApi('send-location', params), [callApi]);

  const sendContactMessage = useCallback((instanceName: string, number: string, contact: ContactCard[]) =>
    callApi('send-contact', { instanceName, number, contact }), [callApi]);

  const sendReaction = useCallback((instanceName: string, key: { remoteJid: string; fromMe: boolean; id: string }, reaction: string) =>
    callApi('send-reaction', { instanceName, key, reaction }), [callApi]);

  const sendPollMessage = useCallback((params: PollParams) =>
    callApi('send-poll', params), [callApi]);

  const sendListMessage = useCallback((instanceName: string, number: string, title: string, description: string, buttonText: string, sections: ListSection[], footer?: string) =>
    callApi('send-list', { instanceName, number, title, description, buttonText, sections, footer }), [callApi]);

  const sendButtonsMessage = useCallback((instanceName: string, number: string, title: string, description: string, buttons: ButtonItem[], footer?: string) =>
    callApi('send-buttons', { instanceName, number, title, description, buttons, footer }), [callApi]);

  const sendStatusMessage = useCallback((instanceName: string, body: object) =>
    callApi('send-status', { instanceName, ...body }), [callApi]);

  // Evolution v2 (`templateMessageSchema`): name/language/components/webhookUrl no TOPO do corpo.
  const sendTemplateMessage = useCallback((instanceName: string, number: string, template: { name: string; language: string; components?: unknown[]; webhookUrl?: string }) =>
    callApi('send-template', { instanceName, number, ...template }), [callApi]);

  const sendPtvMessage = useCallback((instanceName: string, number: string, video: string, delay?: number) =>
    callApi('send-ptv', { instanceName, number, video, delay }), [callApi]);

  const sendChatPresence = useCallback((instanceName: string, number: string, presence: 'composing' | 'recording' | 'paused', delay?: number) =>
    callApi('send-chat-presence', { instanceName, number, presence, delay }), [callApi]);

  // ============================================================
  // MESSAGE MANAGEMENT (existing)
  // ============================================================
  
  const markMessageAsRead = useCallback((instanceName: string, key: object) =>
    callApi('mark-read', { instanceName, key }), [callApi]);

  const markMessageAsUnread = useCallback((instanceName: string, key: object) =>
    callApi('mark-unread', { instanceName, key }), [callApi]);

  const archiveChat = useCallback((instanceName: string, lastMessage: object, chat: string, archive = true) =>
    callApi('archive-chat', { instanceName, lastMessage, chat, archive }), [callApi]);

  // GO-10: fixar/silenciar conversa no aparelho. A Evolution GO atende
  // /chat/pin,unpin,mute,unmute (GO_GAPS ??exclusivos GO") e o roteador traduz
  // essas quatro actions (evolution-api/index.ts, `pin-chat`..`unmute-chat`).
  // Na v2 o roteador responde `notSupported`; o chamador trata como indispon?vel.
  const pinChat = useCallback((instanceName: string, chat: string) =>
    callApi('pin-chat', { instanceName, chat }), [callApi]);

  const unpinChat = useCallback((instanceName: string, chat: string) =>
    callApi('unpin-chat', { instanceName, chat }), [callApi]);

  const muteChat = useCallback((instanceName: string, chat: string, duration?: number) =>
    callApi('mute-chat', { instanceName, chat, duration }), [callApi]);

  const unmuteChat = useCallback((instanceName: string, chat: string) =>
    callApi('unmute-chat', { instanceName, chat }), [callApi]);

  const deleteMessage = useCallback((instanceName: string, id: string, remoteJid: string, fromMe: boolean) =>
    callApi('delete-message', { instanceName, id, remoteJid, fromMe }, 'DELETE'), [callApi]);

  const updateMessage = useCallback((instanceName: string, number: string, key: object, text: string) =>
    callApi('update-message', { instanceName, number, key, text }), [callApi]);

  const deleteMessageForEveryone = useCallback((instanceName: string, body: object) =>
    callApi('delete-for-everyone', { instanceName, ...body }, 'DELETE'), [callApi]);

  const editMessage = useCallback((instanceName: string, body: object) =>
    callApi('edit-message', { instanceName, ...body }), [callApi]);

  // ============================================================
  // CHAT CONTROLLER (só o que a Edge Evolution GO atende)
  // ============================================================
  //
  // `pin-chat`, `unpin-chat`, `star-message`, `clear-chat`, `set-disappearing` e
  // `mute-chat` foram removidas daqui: nenhuma tem `action === '<nome>'` no
  // roteador de `supabase/functions/evolution-api/index.ts`, então a Edge
  // respondia como ação desconhecida. A capacidade só volta ao front quando
  // houver tratador na Edge.
  //
  // GO-10 (13/12/2026): `pin-chat`, `unpin-chat`, `mute-chat` e `unmute-chat`
  // voltaram: o roteador agora trata as quatro traduzindo para
  // /chat/pin|unpin|mute|unmute (`_shared/evolution-go-routes.ts`), endpoints da
  // Evolution GO. Na v2 a edge responde `notSupported` e a UI avisa.
  // `star-message`, `clear-chat` e `set-disappearing` seguem fora: nenhum dos
  // dois provedores exp?e endpoint para elas.

  /**
   * Fetch full profile of a contact (not just picture)
   * @param instanceName - Evolution API instance name
   * @param number - Phone number to fetch profile
   */
  const fetchContactProfile = useCallback((instanceName: string, number: string) =>
    callApi('fetch-profile', { instanceName, number }, 'GET'), [callApi]);

  return {
    // Send messages
    sendTextMessage, sendMediaMessage, sendAudioMessage, sendStickerMessage,
    sendLocationMessage, sendContactMessage, sendReaction, sendPollMessage,
    sendListMessage, sendButtonsMessage, sendStatusMessage, sendTemplateMessage,
    sendPtvMessage, sendChatPresence,
    // Message management (existing)
    markMessageAsRead, markMessageAsUnread, archiveChat, deleteMessage,
    updateMessage, deleteMessageForEveryone, editMessage,
    // Chat controller (new)
    fetchContactProfile,
    // Chat controller s? na Evolution GO (pin/mute do aparelho)
    pinChat, unpinChat, muteChat, unmuteChat,
  };
}
