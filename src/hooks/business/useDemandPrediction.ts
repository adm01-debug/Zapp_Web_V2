import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { APP_TIMEZONE, appDayKey, appHour } from '@/lib/localDay';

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
  capacityRisk: boolean;
}

/** Rótulo HH:mm no fuso do app — o VolumeChart lê a hora deste texto e a casa
 * com `todayByHour`, que está em America/Sao_Paulo. */
const rotuloHora = (time: Date) =>
  time.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: APP_TIMEZONE });

const paraNumero = (v: unknown) => (v === null || v === undefined || v === '' ? Number.NaN : Number(v));

/**
 * Média por hora dos 7 dias ANTERIORES a hoje, a partir dos buckets
 * (dia, hora, contagem) de `dashboard_hourly_volume`. Hoje fica de fora (dia
 * incompleto puxaria a média para baixo) e bucket sem hora/contagem finita é
 * ignorado — `message_count` é bigint e pode chegar como string.
 */
export function mediaPorHora(
  buckets: Array<{ day: unknown; hour: unknown; message_count: unknown }>,
  now = new Date(),
): { hour: number; count: number }[] {
  const hoje = appDayKey(now);
  const somaPorHora = new Map<number, number>();
  for (const b of buckets) {
    if (b.day === hoje) continue;
    const hour = paraNumero(b.hour);
    const count = paraNumero(b.message_count);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isFinite(count)) continue;
    somaPorHora.set(hour, (somaPorHora.get(hour) ?? 0) + count);
  }
  return Array.from(somaPorHora.entries()).map(([hour, total]) => ({ hour, count: Math.round(total / 7) }));
}

function generatePredictionFromHistory(messageHistory: { hour: number; count: number }[]): PredictionPoint[] {
  const now = new Date();
  const data: PredictionPoint[] = [];

  const hourlyAvg = new Map<number, number>();
  messageHistory.forEach(({ hour, count }) => hourlyAvg.set(hour, count));

  for (let i = -4; i <= 0; i++) {
    const time = new Date(now.getTime() + i * 60 * 60 * 1000);
    const hourCount = hourlyAvg.get(appHour(time)) || 0;
    data.push({
      time: rotuloHora(time),
      actual: hourCount, predicted: hourCount, lower: hourCount, upper: hourCount, isPrediction: false,
    });
  }

  for (let i = 1; i <= 4; i++) {
    const time = new Date(now.getTime() + i * 60 * 60 * 1000);
    const predicted = hourlyAvg.get(appHour(time)) || 0;
    const variance = Math.max(2, Math.round(predicted * 0.2)) + i;
    data.push({
      time: rotuloHora(time),
      predicted, lower: Math.max(0, predicted - variance), upper: predicted + variance, isPrediction: true,
    });
  }

  return data;
}

export function useDemandPrediction(externalData?: PredictionPoint[], currentCapacity = 35) {
  const { data: messageHistory = [] } = useQuery({
    queryKey: ['demand-prediction-history', 'rpc'],
    queryFn: async () => {
      // DASH-079: contagem agregada no servidor por (dia, hora) em
      // America/Sao_Paulo. O select cru de messages era cortado em 1000 linhas
      // pelo PostgREST e subestimava a média. p_days 8 = hoje + 7 dias
      // anteriores; hoje é descartado em `mediaPorHora`.
      const { data, error } = await supabase.rpc('dashboard_hourly_volume', { p_days: 8 });
      if (error) throw error;
      return mediaPorHora(data ?? []);
    },
    staleTime: 5 * 60 * 1000,
  });

  const data = externalData || generatePredictionFromHistory(messageHistory);

  const insights = useMemo<DemandInsights>(() => {
    // DASH-079: sem ponto previsto finito (ex.: externalData=[]) devolve um
    // resumo neutro — Math.max() vazio dava -Infinity, 0/0 dava NaN e
    // `predictions[-1].predicted` lançava TypeError.
    const predictions = data.filter(d => d.isPrediction && Number.isFinite(d.predicted));
    const atual = data.find(d => !d.isPrediction && d.actual !== undefined)?.actual;
    const currentActual = typeof atual === 'number' && Number.isFinite(atual) ? atual : 0;
    if (predictions.length === 0) {
      return { maxPredicted: 0, avgPredicted: 0, currentActual, trend: 'down', peakTime: '', capacityRisk: false };
    }
    const maxPredicted = Math.max(...predictions.map(p => p.predicted));
    const avgPredicted = predictions.reduce((a, b) => a + b.predicted, 0) / predictions.length;
    const trend = predictions[predictions.length - 1].predicted > currentActual ? 'up' : 'down';
    const peakTime = predictions.find(p => p.predicted === maxPredicted)?.time || '';
    const capacityRisk = maxPredicted > currentCapacity;
    return { maxPredicted, avgPredicted, currentActual, trend, peakTime, capacityRisk };
  }, [data, currentCapacity]);

  return { data, insights };
}
