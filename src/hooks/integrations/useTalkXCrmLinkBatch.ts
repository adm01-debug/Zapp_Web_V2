import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { callCRMIntegration } from '@/lib/crmIntegration';

/**
 * X036 — vínculo em lote ZAPP -> CRM 360 com trilha.
 *
 * A outbox da `crm-integration` só vincula o contato que já trocou mensagem
 * (`upsert_crm_contact_link_guarded` roda dentro de `processOutbox`). Contato que
 * nunca escreveu nunca era ligado, então `crm_contact_links` ficava vazio e o
 * público "clientes do CRM" (X125) não tinha de onde sair. O backend do lote
 * existia (edge `linkBatch`, RPCs `talkx_run_crm_link_batch` /
 * `talkx_record_crm_link_batch_result`, tabela `talkx_crm_link_issues`), mas
 * nenhuma tela chamava nada disso — o operador não tinha como rodar o lote nem
 * ver por que um contato não vinculou.
 */

/** Status possíveis na trilha `talkx_crm_link_issues`. */
export type TalkXCrmLinkIssueStatus = 'no_phone' | 'invalid_phone' | 'no_match' | 'conflict' | 'error';

export interface TalkXCrmLinkIssue {
  contact_id: string;
  status: TalkXCrmLinkIssueStatus;
  detail: string | null;
  attempts: number;
  first_seen_at: string;
  last_seen_at: string;
}

/** Resumo devolvido por `talkx_record_crm_link_batch_result`. */
export interface TalkXCrmLinkBatchResult {
  queued: number;
  received: number;
  linked: number;
  issues: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as any;

async function fetchIssues(limit: number): Promise<TalkXCrmLinkIssue[]> {
  const { data, error } = await db
    .from('talkx_crm_link_issues')
    .select('contact_id, status, detail, attempts, first_seen_at, last_seen_at')
    .order('last_seen_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as TalkXCrmLinkIssue[];
}

/** Quem não vinculou e por quê. Somente leitura: a trilha é escrita pela edge. */
export function useTalkXCrmLinkIssues(limit = 50) {
  return useQuery<TalkXCrmLinkIssue[], Error>({
    queryKey: ['talkx-crm-link-issues', limit],
    queryFn: () => fetchIssues(limit),
    staleTime: 30 * 1000,
  });
}

/**
 * Dispara um lote de vínculo. O limite é do contrato da edge (1..100) e o
 * resultado diz quantos entraram na fila, quantos vinculariam e quantos viraram
 * problema na trilha.
 */
export function useRunCrmLinkBatch() {
  const queryClient = useQueryClient();
  return useMutation<TalkXCrmLinkBatchResult, Error, number | undefined>({
    mutationFn: async (limit) => {
      const response = await callCRMIntegration<TalkXCrmLinkBatchResult>('linkBatch', {
        ...(typeof limit === 'number' ? { limit } : {}),
      });
      return response.data;
    },
    onSuccess: () => {
      // O lote mexe em crm_contact_links e na trilha: as duas leituras ficam velhas.
      queryClient.invalidateQueries({ queryKey: ['talkx-crm-link-issues'] });
      queryClient.invalidateQueries({ queryKey: ['crm-contact-links'] });
    },
  });
}
