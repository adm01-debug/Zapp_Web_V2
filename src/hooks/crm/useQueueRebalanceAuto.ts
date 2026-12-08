/**
 * useQueueRebalanceAuto
 *
 * Estado da automação PAR-078: o cron roda `run_queue_rebalance()` de 5 em 5
 * minutos, ligado ou desligado por `app_settings.queue_rebalance_auto`. O painel
 * do War Room só mostra a situação; ligar/desligar é feito no banco por quem é
 * admin, não por um botão da tela — a automatização mexe em muitas conversas.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getLogger } from '@/lib/logger';

const log = getLogger('queue-rebalance-auto');

export const QUEUE_REBALANCE_AUTO_KEY = 'queue_rebalance_auto';
export const QUEUE_REBALANCE_MINUTES_KEY = 'queue_rebalance_inactive_minutes';
export const QUEUE_REBALANCE_QUERY_KEY = 'queue-rebalance-auto';

/** Intervalo do cron (minutos) — documentado no rodapé do painel. */
export const QUEUE_REBALANCE_CRON_MINUTES = 5;

const PADRAO_MINUTOS = 30;

export interface QueueRebalanceAutoState {
  /** Ligado ou desligado. Ausência da chave conta como ligado, igual ao banco. */
  enabled: boolean;
  /** Minutos de inatividade usados na reatribuição de ausentes. */
  inactiveMinutes: number;
}

export function useQueueRebalanceAuto() {
  return useQuery({
    queryKey: [QUEUE_REBALANCE_QUERY_KEY],
    queryFn: async (): Promise<QueueRebalanceAutoState> => {
      const { data, error } = await supabase
        .from('app_settings')
        .select('key, value')
        .in('key', [QUEUE_REBALANCE_AUTO_KEY, QUEUE_REBALANCE_MINUTES_KEY]);

      if (error) {
        log.error('falha ao ler configuração do rebalanceamento', error);
        throw error;
      }

      const mapa = new Map((data ?? []).map((r) => [r.key, r.value]));

      const bruto = mapa.get(QUEUE_REBALANCE_AUTO_KEY);
      const enabled = bruto == null || ['true', '1', 'on', 'yes', 'sim'].includes(bruto.trim().toLowerCase());

      const minutosBrutos = mapa.get(QUEUE_REBALANCE_MINUTES_KEY)?.trim() ?? '';
      const minutos = /^\d+$/.test(minutosBrutos) ? Number(minutosBrutos) : PADRAO_MINUTOS;

      return { enabled, inactiveMinutes: Math.max(minutos, 5) };
    },
    staleTime: 5 * 60_000,
  });
}

export interface QueueRebalanceCronRun {
  status: string;
  returnMessage: string | null;
  startTime: string | null;
  endTime: string | null;
}

export const QUEUE_REBALANCE_RUNS_QUERY_KEY = 'queue-rebalance-cron-runs';

/**
 * Prova de que o cron está rodando (PAR-078).
 *
 * A tela afirmava "a cada 5 minutos" sem checar nada: o job ficou 288/288
 * execuções falhando com `authentication_required` e ninguém viu. Aqui a última
 * execução do pg_cron chega à tela; `null` significa job não agendado, e
 * `empty` significa agendado mas ainda sem execução registrada.
 */
export function useQueueRebalanceCronRuns(enabled: boolean) {
  return useQuery({
    queryKey: [QUEUE_REBALANCE_RUNS_QUERY_KEY],
    enabled,
    queryFn: async (): Promise<QueueRebalanceCronRun[]> => {
      const { data, error } = await supabase.rpc('queue_rebalance_cron_runs', { p_limit: 5 });
      if (error) {
        log.error('falha ao ler execuções do cron de rebalanceamento', error);
        throw error;
      }
      return (data ?? []).map((r) => ({
        status: String(r.status ?? ''),
        returnMessage: r.return_message ?? null,
        startTime: r.start_time ?? null,
        endTime: r.end_time ?? null,
      }));
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
