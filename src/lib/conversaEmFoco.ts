/**
 * Conversa aberta na tela, publicada para quem está FORA da árvore do inbox.
 *
 * Por que existe: `selectedContactId` é `useState` dentro de `useInboxUIState`,
 * então só a subárvore do inbox o enxerga. O assistente de voz vive no shell
 * (`AppShell` → `VoiceActionBridge`), que é irmão do inbox — e sem saber qual
 * conversa está aberta ele não consegue responder "resuma esta conversa" nem
 * "quais arquivos tem aqui".
 *
 * Por que não é contexto nem store: o leitor consulta no INSTANTE em que um
 * comando de voz chega, não a cada render. Um contexto novo obrigaria provider
 * e re-render da árvore inteira do inbox para um dado que ninguém desenha.
 */

export interface ConversaEmFoco {
  contactId: string;
  /** Nome exibido, quando conhecido — serve só para a frase falada. */
  nome: string | null;
}

let emFoco: ConversaEmFoco | null = null;

/** Chamado pelo inbox a cada troca de conversa (e com `null` ao fechar). */
export function setConversaEmFoco(contactId: string | null, nome?: string | null): void {
  emFoco = contactId ? { contactId, nome: nome ?? null } : null;
}

/** Lido pelo assistente de voz no momento do comando. */
export function getConversaEmFoco(): ConversaEmFoco | null {
  return emFoco;
}
