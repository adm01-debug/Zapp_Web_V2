import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { PeriodFilter } from './useSLAMetrics';
import { getPeriodStart } from './useSLAMetrics';

/**
 * E440 · conversa que espera a primeira resposta, como o banco mede
 * (`sla_conversas_aguardando`): uma linha por conversa e a espera em segundos desde a
 * primeira mensagem do ciclo em aberto. A RPC aplica a RLS de conversation_sla/contacts
 * para quem chama — quem não pode ver o contato não recebe a linha nem por chamada direta.
 */
export interface ConversaAguardando {
  slaId: string;
  contactId: string;
  contactName: string | null;
  queueId: string | null;
  assignedTo: string | null;
  waitingSince: string | null;
  waitingSeconds: number;
}

interface ConversaAguardandoRow {
  sla_id?: string | null;
  contact_id?: string | null;
  contact_name?: string | null;
  queue_id?: string | null;
  assigned_to?: string | null;
  waiting_since?: string | null;
  waiting_seconds?: number | string | null;
}

/** Converte a resposta da RPC (bigint pode chegar como texto). Segundos inválidos viram 0, nunca NaN. */
export function mapConversasAguardando(rows: ConversaAguardandoRow[] | null | undefined): ConversaAguardando[] {
  return (rows ?? [])
    .filter((row) => Boolean(row.sla_id && row.contact_id))
    .map((row) => {
      const segundos = Number(row.waiting_seconds);
      return {
        slaId: String(row.sla_id),
        contactId: String(row.contact_id),
        contactName: row.contact_name ?? null,
        queueId: row.queue_id ?? null,
        assignedTo: row.assigned_to ?? null,
        waitingSince: row.waiting_since ?? null,
        waitingSeconds: Number.isFinite(segundos) && segundos > 0 ? segundos : 0,
      };
    });
}

export async function fetchConversasAguardando(period: PeriodFilter | null = 'all'): Promise<ConversaAguardando[]> {
  const start = period ? getPeriodStart(period) : null;
  const { data, error } = await supabase.rpc('sla_conversas_aguardando', {
    p_since: start ? start.toISOString() : undefined,
  });
  if (error) throw error;
  return mapConversasAguardando((data ?? null) as ConversaAguardandoRow[] | null);
}

export const useSLAConversasAguardando = (period: PeriodFilter | null = 'all') => {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['sla-conversas-aguardando', period],
    queryFn: () => fetchConversasAguardando(period),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  return { data: data ?? [], loading: isLoading, isError, error, refetch };
};