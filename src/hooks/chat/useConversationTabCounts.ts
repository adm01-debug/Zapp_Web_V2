import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { contarArquivosHistorico } from '@/lib/historicoArquivos';

export interface ConversationTabCounts {
  tasksOpen: number;
  notesTotal: number;
  filesTotal: number;
}

const EMPTY: ConversationTabCounts = { tasksOpen: 0, notesTotal: 0, filesTotal: 0 };

/** Shape real do RPC.
 *
 *  `reminders_pending` foi abandonada (decisão 20261003-121143): a migration que adicionaria a coluna
 *  nunca aplicou — `create or replace` não muda tipo de retorno e o `DROP FUNCTION` que resolveria está
 *  comentado no arquivo irmão. O RPC devolve apenas as três colunas abaixo e o `types.ts` gerado já
 *  reflete isso. Se a aba um dia precisar de lembretes pendentes, entra por versão nova de migration
 *  (DROP + CREATE da função). */
type TabCountsRpcRow = {
  tasks_open: number;
  notes_total: number;
  files_total: number;
};

/**
 * Badges das abas da conversa (Tarefas / Notas / Arquivos).
 *
 * Usa a RPC get_conversation_tab_counts, que resolve os counts numa única
 * ida ao banco — evita 3 queries por conversa aberta.
 */
export function useConversationTabCounts(contactId: string | null | undefined) {
  const query = useQuery({
    queryKey: ['conversation-tab-counts', contactId],
    queryFn: async (): Promise<ConversationTabCounts> => {
      if (!contactId) return EMPTY;

      const [{ data, error }, historico] = await Promise.all([
        supabase.rpc('get_conversation_tab_counts', { p_contact_id: contactId }),
        contarArquivosHistorico(contactId),
      ]);
      if (error) throw error;

      const row = (Array.isArray(data) ? data[0] : data) as TabCountsRpcRow | null;
      if (!row) return EMPTY;

      return {
        tasksOpen: Number(row.tasks_open ?? 0),
        notesTotal: Number(row.notes_total ?? 0),
        // Mesma soma do chip "Todos": arquivos do Zapp e do histórico do WhaTicket.
        filesTotal: Number(row.files_total ?? 0) + Object.values(historico).reduce((soma, n) => soma + n, 0),
      };
    },
    enabled: !!contactId,
    staleTime: 30_000,
  });

  return { counts: query.data ?? EMPTY, isLoading: query.isLoading, isError: query.isError, refetch: query.refetch };
}

/** Query key exportada para invalidação a partir de outros módulos. */
export const conversationTabCountsKey = (contactId: string) =>
  ['conversation-tab-counts', contactId] as const;
