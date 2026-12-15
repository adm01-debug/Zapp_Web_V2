/**
 * CV-137 — Desfecho da venda (`copilot_outcomes`): a conversa fechou ou perdeu.
 *
 * O vendedor registra o desfecho da própria conversa (RLS: `seller_id = auth.uid()`) com
 * valor e segmento opcionais; o supervisor lê todos. Não é meta nem comissão: serve para
 * comparar conversas vencedoras e perdidas. Pode haver mais de um desfecho por contato
 * (vendas diferentes ao longo do tempo).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';

export type OutcomeKind = 'closed' | 'lost';

export const OUTCOME_LABELS: Record<OutcomeKind, string> = {
  closed: 'Fechou',
  lost: 'Perdeu',
};

export interface OutcomeRecord {
  id: string;
  outcome: OutcomeKind;
  deal_value: number | null;
  segment: string | null;
  seller_id: string;
  created_at: string;
}

export const copilotOutcomesKey = (contactId: string) => ['copilot-outcomes', contactId] as const;

export function useCopilotOutcome(contactId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: copilotOutcomesKey(contactId),
    enabled: !!contactId,
    queryFn: async (): Promise<OutcomeRecord[]> => {
      const { data, error } = await supabase
        .from('copilot_outcomes')
        .select('id, outcome, deal_value, segment, seller_id, created_at')
        .eq('contact_id', contactId)
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      return (data ?? []).map((o) => ({
        ...o,
        outcome: o.outcome as OutcomeKind,
        deal_value: o.deal_value === null ? null : Number(o.deal_value),
      }));
    },
  });

  const registrar = useMutation({
    mutationFn: async (input: { outcome: OutcomeKind; dealValue?: number | null; segment?: string }) => {
      if (!user?.id) throw new Error('Sem sessão autenticada.');
      const valor = input.outcome === 'closed' ? input.dealValue ?? null : null;
      if (valor !== null && (!Number.isFinite(valor) || valor < 0)) {
        throw new Error('Valor do pedido inválido.');
      }
      const segmento = input.segment?.trim();
      const { error } = await supabase.from('copilot_outcomes').insert({
        conversation_id: contactId,
        contact_id: contactId,
        seller_id: user.id,
        outcome: input.outcome,
        deal_value: valor,
        segment: segmento ? segmento : null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Desfecho registrado.');
      void queryClient.invalidateQueries({ queryKey: copilotOutcomesKey(contactId) });
    },
    onError: (erro) => {
      toast.error(erro instanceof Error && erro.message.startsWith('Valor') ? erro.message : 'Não foi possível registrar o desfecho. Tente novamente.');
    },
  });

  return {
    desfechos: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    registrando: registrar.isPending,
    registrar: registrar.mutate,
  };
}
