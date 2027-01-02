import type { TeamMessage } from './teamChatTypes';

/**
 * Aviso de sistema: mensagem sem remetente, gravada só pela porta `aviso-sistema`
 * (nenhum usuário logado consegue inserir sem remetente). Primeira linha = título.
 * A tela mostra texto puro, sem Markdown: o conteúdo vem de outro sistema.
 */
export function isSystemNotice(msg: Pick<TeamMessage, 'sender_id' | 'message_type'>): boolean {
  return !msg.sender_id && msg.message_type === 'system';
}
