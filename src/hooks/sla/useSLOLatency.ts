import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { appDayKey } from '@/lib/localDay';

/** Uma linha da view `slo_inbound_latency_daily` (OBS-2): latência de 1ª resposta de um dia. */
export interface SLOLatencyDay {
  /** Dia em America/Sao_Paulo (`YYYY-MM-DD`), como a view devolve. */
  dia: string;
  respondidas: number;
  latenciaMediaS: number;
  latenciaP50S: number;
  latenciaP90S: number;
  latenciaP95S: number;
  latenciaMaximaS: number;
  estouradas: number;
  /** % das respondidas no dia que ficaram dentro do prazo (0–100). */
  dentroDoPrazoPct: number;
}

/** Quantos dias a tela mostra; o painel só precisa da tendência recente. */
export const SLO_HISTORY_DAYS = 14;

interface SLOLatencyRow {
  dia: string;
  respondidas: number | null;
  latencia_media_s: number | null;
  latencia_p50_s: number | null;
  latencia_p90_s: number | null;
  latencia_p95_s: number | null;
  latencia_maxima_s: number | null;
  estouradas: number | null;
  dentro_do_prazo_pct: number | null;
}

export async function fetchSLOLatency(days = SLO_HISTORY_DAYS): Promise<SLOLatencyDay[]> {
  const inicio = new Date();
  inicio.setDate(inicio.getDate() - (days - 1));
  // A view agrupa por dia em SP; o corte usa o mesmo fuso para não perder a virada do dia.
  const desde = appDayKey(inicio);

  const { data, error } = await supabase
    .from('slo_inbound_latency_daily' as never)
    .select('*')
    .gte('dia', desde)
    .order('dia', { ascending: true });

  if (error) throw error;

  return ((data ?? []) as unknown as SLOLatencyRow[]).map(row => ({
    dia: row.dia,
    respondidas: row.respondidas ?? 0,
    latenciaMediaS: row.latencia_media_s ?? 0,
    latenciaP50S: row.latencia_p50_s ?? 0,
    latenciaP90S: row.latencia_p90_s ?? 0,
    latenciaP95S: row.latencia_p95_s ?? 0,
    latenciaMaximaS: row.latencia_maxima_s ?? 0,
    estouradas: row.estouradas ?? 0,
    dentroDoPrazoPct: row.dentro_do_prazo_pct ?? 0,
  }));
}

/**
 * OBS-2 — latência diária de 1ª resposta vinda da view `slo_inbound_latency_daily`.
 * A view herda o RLS de `conversation_sla` (`security_invoker`).
 */
export const useSLOLatency = (days = SLO_HISTORY_DAYS) =>
  useQuery({
    queryKey: ['slo-inbound-latency-daily', days],
    queryFn: () => fetchSLOLatency(days),
    staleTime: 5 * 60_000,
  });
