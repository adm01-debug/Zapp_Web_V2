import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { appDayKey, appHour, appShiftDayKey } from '@/lib/localDay';
import type { HourlyBucket } from '@/hooks/dashboard/useTodayHourlyVolume';

export interface PredictionPoint {
  time: string;
  actual?: number;
  predicted: number;
  lower: number;
  upper: number;
  isPrediction?: boolean;
}

export interface DemandInsights {
  maxPredicted: number;
  avgPredicted: number;
  currentActual: number;
  trend: 'up' | 'down';
  peakTime: string;
  /** `null` = sem referência de capacidade (nenhum número informado). */
  capacityRisk: boolean | null;
}

/**
 * Erro da estimativa contra o observado nas últimas horas COMPLETAS de hoje (a hora corrente é
 * parcial e inflaria o erro). `mape` ignora horas com observado 0 e é `null` sem nenhuma hora útil.
 */
export interface DemandBacktest {
  n: number;
  mae: number;
  mape: number | null;
}

export const DEMAND_METHODOLOGY =
  'Observado: mensagens de hoje por hora (fuso de Brasília). Estimado: média da mesma hora nos 7 dias ' +
  'anteriores. Faixa: menor e maior valor dessa hora nesses 7 dias. Erro: diferença média entre ' +
  'estimado e observado nas últimas horas completas de hoje.';

/** DASH-079: `message_count` e bigint e o PostgREST pode entregar string; hora/contagem
 * invalida e descartada em vez de contaminar a soma com NaN ou concatenacao de texto. */
const paraNumero = (v: unknown) => (v === null || v === undefined || v === '' ? Number.NaN : Number(v));

const HORAS_PASSADAS = 4;
const HORAS_FUTURAS = 4;
const DIAS_BASE = 7;
const HORA_MS = 3_600_000;

/**
 * DASH-076 — série observada × estimada a partir dos buckets de `dashboard_hourly_volume`
 * (dia/hora já em America/Sao_Paulo). Antes o "real" do gráfico era a própria média de 7 dias
 * e a faixa era ±20% fixa; agora o observado é o de hoje e a faixa sai dos dados.
 */
export function buildDemandSeries(
  buckets: HourlyBucket[],
  now: Date = new Date(),
): { data: PredictionPoint[]; backtest: DemandBacktest } {
  const contagem = new Map<string, number>();
  for (const b of buckets) {
    const hora = paraNumero(b.hour);
    const total = paraNumero(b.message_count);
    if (!Number.isInteger(hora) || hora < 0 || hora > 23 || !Number.isFinite(total)) continue;
    const chave = `${b.day}|${hora}`;
    contagem.set(chave, (contagem.get(chave) ?? 0) + total);
  }

  const data: PredictionPoint[] = [];
  const erros: { abs: number; pct: number | null }[] = [];

  for (let i = -HORAS_PASSADAS; i <= HORAS_FUTURAS; i++) {
    const t = new Date(now.getTime() + i * HORA_MS);
    const dia = appDayKey(t);
    const hora = appHour(t);
    const base = Array.from({ length: DIAS_BASE }, (_, k) => contagem.get(`${appShiftDayKey(dia, -(k + 1))}|${hora}`) ?? 0);
    const predicted = Math.round(base.reduce((a, b) => a + b, 0) / DIAS_BASE);
    const ponto: PredictionPoint = {
      time: `${String(hora).padStart(2, '0')}:00`,
      predicted,
      lower: Math.min(...base),
      upper: Math.max(...base),
      isPrediction: i > 0,
    };
    if (i <= 0) {
      const observado = contagem.get(`${dia}|${hora}`) ?? 0;
      ponto.actual = observado;
      if (i < 0) {
        erros.push({ abs: Math.abs(predicted - observado), pct: observado > 0 ? Math.abs(predicted - observado) / observado : null });
      }
    }
    data.push(ponto);
  }

  const pcts = erros.map((e) => e.pct).filter((p): p is number => p !== null);
  const backtest: DemandBacktest = {
    n: erros.length,
    mae: erros.length ? Math.round((erros.reduce((a, e) => a + e.abs, 0) / erros.length) * 10) / 10 : 0,
    mape: pcts.length ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 100) : null,
  };
  return { data, backtest };
}

// Mesmo cast de `useTodayHourlyVolume`: a RPC está em produção, mas o types.ts gerado ainda não a tem.
type DashboardHourlyVolumeRpc = (
  fn: 'dashboard_hourly_volume',
  args: { p_days: number; p_queue: string | null; p_agent: string | null },
) => Promise<{ data: unknown; error: { message: string } | null }>;

// Sem default: um número de capacidade chutado no código (era 35) faz o card
// "Capacidade" acusar risco por acaso. Quem não informa capacidade recebe
// `capacityRisk: null`.
export function useDemandPrediction(externalData?: PredictionPoint[], currentCapacity?: number) {
  const { data: buckets, isPending, isError } = useQuery({
    // Chave PRÓPRIA: o VolumeChart usa ['today-hourly-volume', ...] com outro formato de retorno.
    queryKey: ['demand-prediction-hourly'],
    queryFn: async () => {
      const rpc = (supabase as unknown as { rpc: DashboardHourlyVolumeRpc }).rpc.bind(supabase);
      // 9 dias: entre 00:00 e 03:59 a janela de -4h inclui horas de ontem, cuja base vai até D-8.
      const { data, error } = await rpc('dashboard_hourly_volume', { p_days: 9, p_queue: null, p_agent: null });
      if (error) throw error;
      return (data ?? []) as HourlyBucket[];
    },
    staleTime: 5 * 60 * 1000,
    enabled: !externalData,
  });

  const serie = useMemo(() => buildDemandSeries(buckets ?? []), [buckets]);
  const data = externalData || serie.data;
  const backtest = externalData ? null : serie.backtest;

  const insights = useMemo<DemandInsights>(() => {
    // DASH-079: ponto sem previsao finita (ex.: externalData com NaN) fica fora do resumo.
    const predictions = data.filter(d => d.isPrediction && Number.isFinite(d.predicted));
    const maxPredicted = predictions.length ? Math.max(...predictions.map(p => p.predicted)) : 0;
    const avgPredicted = predictions.length ? predictions.reduce((a, b) => a + b.predicted, 0) / predictions.length : 0;
    // Última hora COMPLETA observada (a corrente é parcial e daria "Subindo" falso).
    const observados = data.filter(d => !d.isPrediction && typeof d.actual === 'number' && Number.isFinite(d.actual));
    const currentActual = (observados.length > 1 ? observados[observados.length - 2] : observados[0])?.actual ?? 0;
    const trend = (predictions[predictions.length - 1]?.predicted ?? 0) > currentActual ? 'up' : 'down';
    const peakTime = predictions.find(p => p.predicted === maxPredicted)?.time || '';
    const capacityRisk = currentCapacity === undefined ? null : maxPredicted > currentCapacity;
    return { maxPredicted, avgPredicted, currentActual, trend, peakTime, capacityRisk };
  }, [data, currentCapacity]);

  return {
    data,
    insights,
    backtest,
    methodology: DEMAND_METHODOLOGY,
    isLoading: !externalData && isPending,
    isError: !externalData && isError,
  };
}
