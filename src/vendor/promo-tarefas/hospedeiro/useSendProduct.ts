/**
 * Ponte para o hospedeiro: abrir a conversa de um contato.
 * No Zapp é o `openContactChat` de `src/components/catalog/useSendProduct`.
 * Sem `navegacao.abrirConversaDoContato` registrado, não faz nada.
 */
import { obterAdaptadorTarefas } from '../adapter';

export function openContactChat(contactId: string): void {
  obterAdaptadorTarefas().navegacao?.abrirConversaDoContato?.(contactId);
}
