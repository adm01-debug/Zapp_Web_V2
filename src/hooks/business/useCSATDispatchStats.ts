import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type CSATPeriod = 'today' | 'week' | 'month';

/** Funil da pesquisa: do convite agendado à resposta do cliente. */
export interface CSATFunnel {
  /** Convites ainda na fila (aguardando o horário ou o cooldown). */
  scheduled: number;
  /** Convites entregues ao cliente (enviados + respondidos). */
  sent: number;
  /** Convites com nota capturada. */
  responded: number;
  /** Convites que não saíram (consentimento revogado, conexão, provedor, expirados). */
  failed: number;
  /** responded / sent, em %; null quando nada foi enviado. */
  responseRate: number | null;
}

export function csatPeriodStart(period: CSATPeriod, now: Date = new Date()): string {
  switch (period) {
    case 'today':
      return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    case 'week': {
      const weekAgo = new Date(now);
      weekAgo.setDate(weekAgo.getDate() - 7);
      return weekAgo.toISOString();
    }
    case 'month': {
      const monthAgo = new Date(now);
      monthAgo.setMonth(monthAgo.getMonth() - 1);
      return monthAgo.toISOString();
    }
  }
}

const STATUSES = ['scheduled', 'sent', 'responded', 'failed'] as const;
type SurveyStatus = (typeof STATUSES)[number];

/**
 * Funil de envio do CSAT no período, lido de `csat_surveys` (a RLS já limita o agente às
 * próprias linhas e admin/supervisor a todas). Uma contagem exata por status
 * (`count: 'exact', head: true`): somar linhas no cliente erraria acima do teto de linhas
 * do PostgREST.
 */
export function useCSATDispatchStats(period: CSATPeriod = 'month') {
  const query = useQuery({
    queryKey: ['csat-dispatch-stats', period],
    queryFn: async (): Promise<CSATFunnel> => {
      const desde = csatPeriodStart(period);
      const contagens = await Promise.all(
        STATUSES.map(async (status) => {
          const { count, error } = await supabase
            .from('csat_surveys')
            .select('id', { count: 'exact', head: true })
            .eq('status', status)
            .gte('created_at', desde);
          if (error) throw error;
          return [status, count ?? 0] as [SurveyStatus, number];
        }),
      );
      const porStatus = Object.fromEntries(contagens) as Record<SurveyStatus, number>;
      const sent = porStatus.sent + porStatus.responded;
      return {
        scheduled: porStatus.scheduled,
        sent,
        responded: porStatus.responded,
        failed: porStatus.failed,
        responseRate: sent > 0 ? (porStatus.responded / sent) * 100 : null,
      };
    },
  });

  return {
    funnel: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error as Error | null,
  };
}
