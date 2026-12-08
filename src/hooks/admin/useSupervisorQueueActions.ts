/**
 * useSupervisorQueueActions
 *
 * As duas ações do painel de prioridades do supervisor: dar a conversa a outro
 * atendente e movê-la para outra fila. O porte da V3 trouxe a fila priorizada
 * (`useSupervisorQueue`) e as regras (`supervisorPriority`), mas não as ações —
 * sem elas o board seria só leitura.
 *
 * Mover de fila limpa o atendente: a conversa volta a ser distribuída pela fila
 * (mesma semântica de `useQueues.assignContactToQueue`). Toda alteração invalida
 * as mesmas chaves da reatribuição em lote (`contacts.assigned_to` aparece na
 * lista de contatos, nas abas de conversa, nas estatísticas do atendente e no
 * War Room) — sem isso a tela mostrava o atendente antigo até um reload.
 */
import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getLogger } from '@/lib/logger';
import { CHAVES_AFETADAS_POR_REATRIBUICAO } from '@/hooks/crm/useAgentReassignment';

const log = getLogger('useSupervisorQueueActions');

export interface SupervisorQueueActions {
  /** Troca o atendente da conversa. `null` desatribui. */
  assignAgent: (contactId: string, agentId: string | null) => Promise<void>;
  /** Move a conversa para outra fila (e a desatribui). `null` retira da fila. */
  moveQueue: (contactId: string, queueId: string | null) => Promise<void>;
  /** `true` enquanto uma das ações está em voo (os controles ficam desabilitados). */
  isPending: boolean;
}

export function useSupervisorQueueActions(): SupervisorQueueActions {
  const queryClient = useQueryClient();
  const [isPending, setIsPending] = useState(false);

  const invalidarAfetadas = useCallback(
    () =>
      Promise.all(
        CHAVES_AFETADAS_POR_REATRIBUICAO.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey: [...queryKey] }),
        ),
      ),
    [queryClient],
  );

  const aplicar = useCallback(
    async (
      contactId: string,
      patch: { assigned_to?: string | null; queue_id?: string | null },
      mensagens: { sucesso: string; erro: string },
    ) => {
      setIsPending(true);
      try {
        const { error } = await supabase
          .from('contacts')
          .update({ ...patch, updated_at: new Date().toISOString() })
          .match({ id: contactId });
        if (error) throw error;
        await invalidarAfetadas();
        toast.success(mensagens.sucesso);
      } catch (err) {
        log.error('Falha ao reatribuir conversa', err);
        toast.error(mensagens.erro);
      } finally {
        setIsPending(false);
      }
    },
    [invalidarAfetadas],
  );

  const assignAgent = useCallback(
    (contactId: string, agentId: string | null) =>
      aplicar(
        contactId,
        { assigned_to: agentId },
        agentId
          ? { sucesso: 'Conversa redirecionada', erro: 'Erro ao redirecionar conversa' }
          : { sucesso: 'Conversa desatribuída', erro: 'Erro ao desatribuir conversa' },
      ),
    [aplicar],
  );

  const moveQueue = useCallback(
    (contactId: string, queueId: string | null) =>
      aplicar(
        contactId,
        { queue_id: queueId, assigned_to: null },
        queueId
          ? { sucesso: 'Conversa movida para a fila', erro: 'Erro ao mover para a fila' }
          : { sucesso: 'Conversa retirada da fila', erro: 'Erro ao retirar da fila' },
      ),
    [aplicar],
  );

  return { assignAgent, moveQueue, isPending };
}
