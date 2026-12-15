import { useRef } from 'react';
import { toast } from 'sonner';
import { undoToast } from '@/lib/undoToast';
import { useChatMediaSending } from '@/components/inbox/useChatMediaSending';
import { useEvolutionApi } from '@/hooks/integrations/useEvolutionApi';
import { useContactBlock } from '@/hooks/inbox/useContactBlock';
import { describeAccessError } from '@/lib/rlsError';
import type { ConversationContact } from '@/types/chat';

/**
 * Ações rápidas do painel "Detalhes do Contato".
 *
 * Ordem do Joaquim (12/10/2026): a função de tags de contato não existe mais.
 * Este hook deixou de escrever etiquetas na tabela de contatos; ele NÃO era o
 * único ponto — `src/services/contact-bulk.service.ts` continua gravando a
 * coluna (fora do escopo deste cartão, registrado no cartão).
 *
 * - `block` → bloqueio REAL na Evolution (`update-block-status`) E registro do
 *   estado no banco pela RPC `set_contact_blocked` (`useContactBlock`), que
 *   carimba autor e instante na trilha `contact_block_audit`. Com Desfazer que
 *   desbloqueia nos dois lados. Sem instância resolvível nenhuma chamada acontece.
 * - `unblock` → o caminho inverso, para o contato que já está bloqueado.
 * - VIP saiu das ações rápidas: o marcador era a tag 'VIP' na tabela de
 *   contatos. A coluna dedicada (`is_vip`) ainda NÃO existe no schema
 *   (reconhecimento de 13/10), então não há onde persistir. O selo do cabeçalho
 *   NÃO saiu: `ContactHeaderSection` ainda o deriva de `contact.tags` (legado),
 *   ponto tratado no cartão TG-A. Quando a coluna dedicada estiver na base, o
 *   VIP volta por ela.
 * - Tags do painel (add/remove) saíram: eram escrita na tabela de contatos.
 * - Arquivar NÃO fica aqui: a semântica única é `archiveContact`, de
 *   useConversationActions (o painel delega).
 *
 * A Evolution e o banco são dois sistemas: o bloqueio no WhatsApp vem primeiro
 * (é ele que para a mensagem) e o registro depois. Se o registro falhar, o
 * aviso diz exatamente isso, em vez de fingir que nada aconteceu.
 */
export function useContactQuickActions(contact: ConversationContact) {
  // Bloquear usa o mesmo resolvedor de instância do envio de mídia
  // (contacts.whatsapp_connection_id → whatsapp_connections.instance_id, com
  // fallback para a conexão 'connected') e a mesma action da Evolution que o
  // menu de mensagem usa para bloquear de verdade.
  const { instanceName, resolveInstance } = useChatMediaSending(contact.id, contact.phone);
  const { updateBlockStatus } = useEvolutionApi();
  const { isBlocked, registrarBloqueio, isSaving } = useContactBlock(contact.id);
  const blockBusyRef = useRef(false);

  const resolveBlockTarget = async (): Promise<{ instance: string; jid: string } | null> => {
    const digits = (contact.phone ?? '').replace(/\D/g, '');
    const instance = instanceName || (await resolveInstance());
    if (!instance || !digits) {
      toast.error('Não foi possível bloquear: conexão WhatsApp não encontrada');
      return null;
    }
    return { instance, jid: `${digits}@s.whatsapp.net` };
  };

  /** Grava o estado no banco. Nunca derruba a ação: o bloqueio no WhatsApp já aconteceu. */
  const registrar = async (bloquear: boolean) => {
    try {
      await registrarBloqueio(bloquear);
    } catch (erro) {
      toast.error(
        bloquear
          ? 'Bloqueado no WhatsApp, mas o registro não foi gravado'
          : 'Desbloqueado no WhatsApp, mas o registro não foi gravado',
        { description: describeAccessError(erro) },
      );
    }
  };

  const block = async () => {
    // Dois cliques durante a resolução da instância não disparam bloqueio em
    // duplicidade.
    if (blockBusyRef.current) return;
    blockBusyRef.current = true;
    try {
      const target = await resolveBlockTarget();
      if (!target) return;
      try {
        await updateBlockStatus(target.instance, target.jid, 'block');
      } catch {
        return; // o withToast já mostrou o erro; nada foi persistido
      }
      await registrar(true);
      undoToast({
        message: `${contact.name} bloqueado`,
        icon: '🚫',
        // O Desfazer desbloqueia de verdade nos dois lados; se a Evolution
        // falhar, o erro sobe para o undoToast reoferecer o Desfazer.
        onUndo: async () => {
          await updateBlockStatus(target.instance, target.jid, 'unblock');
          await registrar(false);
        },
      });
    } finally {
      blockBusyRef.current = false;
    }
  };

  const unblock = async () => {
    if (blockBusyRef.current) return;
    blockBusyRef.current = true;
    try {
      const target = await resolveBlockTarget();
      if (!target) return;
      try {
        await updateBlockStatus(target.instance, target.jid, 'unblock');
      } catch {
        return;
      }
      await registrar(false);
      toast.success(`${contact.name} desbloqueado`);
    } finally {
      blockBusyRef.current = false;
    }
  };

  /** O menu tem um item só: ele bloqueia ou desbloqueia conforme o estado do banco. */
  const alternarBloqueio = () => (isBlocked ? unblock() : block());

  return { block, unblock, alternarBloqueio, isBlocked, isSaving };
}
