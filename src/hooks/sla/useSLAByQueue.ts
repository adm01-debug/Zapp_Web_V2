import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getPeriodStart, type PeriodFilter } from './useSLAMetrics';

/** DASH-022 (eixo fila): a 1ª resposta quebrada pela fila do instante do fato. */
export interface QueueSLARow {
  queueId: string | null;
  queueName: string;
  queueColor?: string | null;
  evaluated: number;
  onTime: number;
  breached: number;
  pending: number;
  rate: number;
  hasSample: boolean;
}

/** Linha de `sla_first_response_by_actor` (agente + fila do fato). */
interface AtorFilaRpc {
  agent_id?: string | null;
  queue_id?: string | null;
  evaluated?: number | null;
  on_time?: number | null;
  breached?: number | null;
  pending?: number | null;
}

interface NomeDeFila {
  id: string;
  name: string;
  color?: string | null;
}

/** Rótulo da conversa que nunca teve fila (ou cuja fila foi apagada). */
export const SEM_FILA = 'Sem fila';
export const FILA_REMOVIDA = 'Fila removida';
/** Os nomes não puderam ser lidos: dizer "removida" seria afirmar o que não se sabe. */
export const FILA_SEM_NOME = 'Fila sem nome';

/**
 * A RPC devolve uma linha por agente E fila; a tela precisa de uma linha por fila.
 * Soma as contagens, resolve o nome e descarta combinações sem nenhuma conversa.
 * `rate` é sobre as AVALIADAS (mesma regra de `metricFromCounts`), nunca sobre as pendentes.
 */
export function agruparPorFila(
  linhas: AtorFilaRpc[] | null | undefined,
  filas: NomeDeFila[] | null | undefined,
): QueueSLARow[] {
  const nomes = new Map((filas ?? []).map((f) => [f.id, f]));
  const porFila = new Map<string | null, QueueSLARow>();

  for (const linha of linhas ?? []) {
    const id = linha.queue_id ?? null;
    const atual = porFila.get(id) ?? {
      queueId: id,
      queueName: id ? nomes.get(id)?.name ?? (filas ? FILA_REMOVIDA : FILA_SEM_NOME) : SEM_FILA,
      queueColor: id ? nomes.get(id)?.color ?? null : null,
      evaluated: 0,
      onTime: 0,
      breached: 0,
      pending: 0,
      rate: 0,
      hasSample: false,
    };
    atual.evaluated += Number(linha.evaluated ?? 0);
    atual.onTime += Number(linha.on_time ?? 0);
    atual.breached += Number(linha.breached ?? 0);
    atual.pending += Number(linha.pending ?? 0);
    porFila.set(id, atual);
  }

  return [...porFila.values()]
    .filter((fila) => fila.evaluated + fila.pending > 0)
    .map((fila) => ({
      ...fila,
      hasSample: fila.evaluated > 0,
      rate: fila.evaluated > 0 ? Math.round((fila.onTime / fila.evaluated) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.rate - a.rate || b.evaluated - a.evaluated);
}

async function fetchSLAByQueue(period: PeriodFilter): Promise<QueueSLARow[]> {
  const inicio = getPeriodStart(period);

  const [metricsResult, filasResult] = await Promise.all([
    supabase.rpc('sla_first_response_by_actor', { p_since: inicio ? inicio.toISOString() : undefined }),
    supabase.from('queues').select('id, name, color'),
  ]);

  if (metricsResult.error) throw metricsResult.error;
  // Nome/Cor são enfeite: falhar ao ler `queues` não pode esconder o SLA por fila.
  const filas = filasResult.error ? null : filasResult.data;
  return agruparPorFila(metricsResult.data as AtorFilaRpc[] | null, filas as NomeDeFila[] | null);
}

export const useSLAByQueue = (period: PeriodFilter = 'today') => {
  const { data = [], isLoading: loading, isError, refetch } = useQuery({
    queryKey: ['sla-por-fila', period],
    queryFn: () => fetchSLAByQueue(period),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  return { data, loading, isError, refetch };
};
