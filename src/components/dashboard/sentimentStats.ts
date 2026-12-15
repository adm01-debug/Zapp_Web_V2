import type { SentimentData as SentimentDay } from '@/hooks/dashboard/useSentimentTrend';

export type SentimentStats = {
  avgScore: number;
  totalAlerts: number;
  avgPositive: number;
  avgNegative: number;
  recentAvg: number;
  previousAvg: number;
};

/**
 * KPIs do periodo a partir da serie diaria: dias sem analise nao entram na media.
 * Vive fora de `SentimentHelpers.tsx` porque aquele arquivo so exporta componentes
 * (react-refresh/only-export-components).
 */
export function buildSentimentStats(data: SentimentDay[]): SentimentStats {
  const comAnalise = data.filter((dia) => dia.total > 0);
  const zera: SentimentStats = { avgScore: 0, totalAlerts: 0, avgPositive: 0, avgNegative: 0, recentAvg: 0, previousAvg: 0 };
  if (comAnalise.length === 0) return zera;

  const media = (valores: number[]) => valores.reduce((soma, v) => soma + v, 0) / valores.length;
  const peso = comAnalise.reduce((soma, dia) => soma + dia.total, 0);
  const corte = Math.ceil(comAnalise.length / 2);
  const anteriores = comAnalise.slice(0, corte);
  const recentes = comAnalise.slice(corte).length > 0 ? comAnalise.slice(corte) : anteriores;

  return {
    avgScore: peso > 0 ? comAnalise.reduce((soma, dia) => soma + dia.avg_score * dia.total, 0) / peso : 0,
    totalAlerts: data.reduce((soma, dia) => soma + dia.alerts_count, 0),
    avgPositive: media(comAnalise.map((dia) => dia.positive)),
    avgNegative: media(comAnalise.map((dia) => dia.negative)),
    recentAvg: media(recentes.map((dia) => dia.avg_score)),
    previousAvg: media(anteriores.map((dia) => dia.avg_score)),
  };
}
