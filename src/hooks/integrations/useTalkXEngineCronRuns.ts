import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Execuções do agendador do motor do Talk X (`cron.job_run_details` do job
 * `talkx-scheduler-1min`), lidas pela RPC `talkx_engine_cron_runs`.
 *
 * A RPC é `SECURITY DEFINER` e só responde a admin/supervisor (`42501` para os demais),
 * porque `cron.*` não é legível por `authenticated`. Era a única leitura do histórico do
 * motor e nenhuma tela a chamava: um agendador parado não aparecia em lugar nenhum.
 */
export interface TalkXCronRun {
  runid: number;
  status: string;
  returnMessage: string | null;
  startTime: string | null;
  endTime: string | null;
}

/** Quantas execuções pedir: 60 = a última hora de um job que roda a cada minuto. */
export const TALKX_CRON_RUNS_LIMIT = 60;

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null;
}

/**
 * Converte as linhas da RPC no formato da tela. `runid` vem como bigint (texto no
 * PostgREST), então é coagido aqui; linha sem `runid` numérico é descartada, nunca
 * convertida em zero.
 */
export function mapCronRuns(raw: unknown): TalkXCronRun[] {
  if (!Array.isArray(raw)) return [];
  const runs: TalkXCronRun[] = [];
  for (const linha of raw) {
    if (!linha || typeof linha !== 'object') continue;
    const row = linha as Record<string, unknown>;
    const runid = Number(row.runid);
    if (!Number.isFinite(runid)) continue;
    runs.push({
      runid,
      status: texto(row.status) ?? 'desconhecido',
      returnMessage: texto(row.return_message),
      startTime: texto(row.start_time),
      endTime: texto(row.end_time),
    });
  }
  return runs;
}

async function fetchCronRuns(): Promise<TalkXCronRun[]> {
  const { data, error } = await supabase.rpc('talkx_engine_cron_runs', {
    p_limit: TALKX_CRON_RUNS_LIMIT,
  });
  // O erro sobe cru de propósito: quem decide a tela é o `TalkXQueryBoundary`, e ele
  // separa recusa (`42501`, que não se resolve tentando de novo) de falha de leitura
  // pelo `code` do PostgREST. Traduzir aqui apagaria essa distinção.
  if (error) throw error;
  return mapCronRuns(data);
}

/**
 * Histórico recente do agendador. Cache curto porque o que interessa é a idade da última
 * execução: com cache longo o painel diria "em dia" sobre um motor que já parou.
 */
export function useTalkXEngineCronRuns() {
  return useQuery<TalkXCronRun[], Error>({
    queryKey: ['talkx-engine-cron-runs'],
    queryFn: fetchCronRuns,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}
