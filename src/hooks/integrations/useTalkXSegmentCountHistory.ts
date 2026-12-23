// X103 — série diária do tamanho do público de um segmento.
//
// A contagem do segmento só existia no instante do clique, no navegador: não sobrava
// registro, então não havia como saber se o público cresceu ou murchou desde a última
// campanha. A rotina `talkx_snapshot_segment_counts` grava um ponto por dia; aqui só se
// lê, pela RPC `talkx_segment_count_history` (que já devolve first/last/delta).
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface SegmentCountPoint {
  counted_on: string;
  contact_count: number;
  revision: number | null;
}

export interface SegmentCountTrend {
  points: SegmentCountPoint[];
  /** Primeira e última medição da janela. */
  first: number | null;
  last: number | null;
  /** `last - first`; null quando há menos de um ponto. */
  delta: number | null;
  windowDays: number;
}

/** Janela padrão: um mês fecha o ciclo de campanha típico sem esconder a tendência. */
export const SEGMENT_COUNT_TREND_DAYS = 30;

type CountHistoryRpc = (
  fn: 'talkx_segment_count_history',
  args: { p_segment_id: string; p_days: number },
) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;

function parsePoint(value: unknown): SegmentCountPoint | null {
  if (!value || typeof value !== 'object') return null;
  const r = value as Record<string, unknown>;
  if (typeof r.counted_on !== 'string') return null;
  const n = Number(r.contact_count);
  if (!Number.isFinite(n)) return null;
  const rev = r.revision == null ? null : Number(r.revision);
  return {
    counted_on: r.counted_on,
    contact_count: Math.trunc(n),
    revision: rev != null && Number.isFinite(rev) ? Math.trunc(rev) : null,
  };
}

function parseTrend(data: unknown): SegmentCountTrend | null {
  if (!data || typeof data !== 'object') return null;
  const r = data as Record<string, unknown>;
  const raw = Array.isArray(r.points) ? r.points : [];
  const points = raw.map(parsePoint).filter((p): p is SegmentCountPoint => p !== null);
  const num = (v: unknown): number | null => {
    const n = Number(v);
    return v != null && Number.isFinite(n) ? Math.trunc(n) : null;
  };
  return {
    points,
    first: num(r.first),
    last: num(r.last),
    delta: num(r.delta),
    windowDays: num(r.window_days) ?? SEGMENT_COUNT_TREND_DAYS,
  };
}

export function useSegmentCountTrend(segmentId: string | null | undefined, days = SEGMENT_COUNT_TREND_DAYS, enabled = true) {
  return useQuery({
    queryKey: ['talkx-segment-count-trend', segmentId, days],
    enabled: enabled && !!segmentId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<SegmentCountTrend | null> => {
      const rpc = (supabase as unknown as { rpc: CountHistoryRpc }).rpc.bind(supabase);
      const { data, error } = await rpc('talkx_segment_count_history', { p_segment_id: segmentId as string, p_days: days });
      if (error) throw new Error(error.message ?? 'talkx_segment_count_history');
      return parseTrend(data);
    },
  });
}
