import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { appDayKey, appDayStart, appShiftDayKey } from '@/lib/localDay';
import {
  firstResponseRatePctOrZero,
  sumFirstResponseTallies,
  tallyFirstResponse,
  type FirstResponseTally,
} from './slaFirstResponse';

export type HistoryPeriod = '7d' | '14d' | '30d' | '90d';

interface DailyViolation {
  date: string;
  dateLabel: string;
  firstResponseBreaches: number;
  /** Fechamentos do dia avaliados que estouraram o prazo de resolução (DASH-021). */
  resolutionBreaches: number;
  totalBreaches: number;
  /** Conversas do dia com SLA: avaliadas + pendentes. */
  totalConversations: number;
  /** Conversas do dia com desfecho de 1ª resposta — o denominador da taxa. */
  evaluatedConversations: number;
  /** Conversas do dia ainda sem desfecho: não contam como "no prazo" (R2-SLA-001). */
  pendingConversations: number;
  /** Taxa sobre as avaliadas; dia sem nenhuma avaliada é 0 — nunca 100 (R2-SLA-001). */
  slaRate: number;
}

interface ViolationTrend {
  direction: 'up' | 'down' | 'stable';
  percentage: number;
}

interface SLAHistoryData {
  dailyData: DailyViolation[];
  totals: {
    firstResponseBreaches: number;
    /** Fechamentos do período avaliados que estouraram o prazo de resolução (DASH-021). */
    resolutionBreaches: number;
    totalBreaches: number;
    totalConversations: number;
    evaluatedConversations: number;
    pendingConversations: number;
    /** `false` quando o período não tem nenhuma conversa avaliada (a taxa não existe). */
    hasSample: boolean;
    overallSLARate: number;
  };
  trends: {
    firstResponse: ViolationTrend;
    overall: ViolationTrend;
  };
  worstDays: DailyViolation[];
  bestDays: DailyViolation[];
}

const PERIOD_DAYS: Record<HistoryPeriod, number> = {
  '7d': 7, '14d': 14, '30d': 30, '90d': 90,
};

/** Tamanho de página da leitura (o teto do PostgREST por requisição é 1000). */
const HISTORY_PAGE_SIZE = 1000;

/** Linhas de `conversation_sla` usadas no histórico (só o que o recorte diário lê). */
interface SLAHistoryRow {
  id: string;
  created_at: string;
  first_response_at: string | null;
  first_response_breached: boolean | null;
  resolution_breached: boolean | null;
}

/**
 * Primeiro dia civil da janela do rótulo: "7 dias" são hoje + 6 anteriores (7 datas civis).
 * Antes o recorte partia de `subDays(now, days)`, então o gráfico e o total iam até o 8º dia
 * (R2-SLA-002 — "a janela histórica contém um dia extra").
 */
export function historyWindowStart(period: HistoryPeriod, now: Date = new Date()): Date {
  return appDayStart(PERIOD_DAYS[period] - 1, now);
}

/** Chaves `yyyy-MM-dd` (fuso do app) dos dias da janela, do mais antigo até hoje. */
export function historyDayKeys(period: HistoryPeriod, now: Date = new Date()): string[] {
  const hoje = appDayKey(now);
  const dias = PERIOD_DAYS[period];
  return Array.from({ length: dias }, (_, i) => appShiftDayKey(hoje, i - (dias - 1)));
}

function calcTrend(
  firstHalf: DailyViolation[],
  secondHalf: DailyViolation[],
  getVal: (d: DailyViolation) => number
): ViolationTrend {
  const firstAvg = firstHalf.reduce((s, d) => s + getVal(d), 0) / (firstHalf.length || 1);
  const secondAvg = secondHalf.reduce((s, d) => s + getVal(d), 0) / (secondHalf.length || 1);

  if (firstAvg === 0 && secondAvg === 0) return { direction: 'stable', percentage: 0 };
  if (firstAvg === 0) return { direction: 'up', percentage: 100 };

  const change = ((secondAvg - firstAvg) / firstAvg) * 100;
  return {
    direction: change > 5 ? 'up' : change < -5 ? 'down' : 'stable',
    percentage: Math.abs(change),
  };
}

async function fetchSLAHistory(period: HistoryPeriod): Promise<SLAHistoryData> {
  const now = new Date();
  const startDate = historyWindowStart(period, now);

  // Leitura paginada: sem `.range()` o PostgREST devolve só a primeira página e o total do
  // período fica subcontado em silêncio. A ordem por chave única (`id`) mantém a paginação
  // estável (a de `created_at` sozinha não é única).
  const read = await fetchAllRows<SLAHistoryRow>(
    (from, to) =>
      supabase
        .from('conversation_sla')
        .select('id, created_at, first_response_at, first_response_breached, resolution_breached')
        .gte('created_at', startDate.toISOString())
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to),
    { pageSize: HISTORY_PAGE_SIZE }
  );

  if (read.incomplete) {
    throw read.error ?? new Error('Leitura de conversation_sla excedeu o teto de paginação');
  }

  const dailyMap = new Map<string, DailyViolation>();

  historyDayKeys(period, now).forEach(dateKey => {
    dailyMap.set(dateKey, {
      date: dateKey,
      // `parseISO` de uma data pura dá a meia-noite local do MESMO dia civil: o rótulo bate com a chave.
      dateLabel: format(parseISO(dateKey), 'dd MMM', { locale: ptBR }),
      firstResponseBreaches: 0,
      resolutionBreaches: 0,
      totalBreaches: 0,
      totalConversations: 0,
      evaluatedConversations: 0,
      pendingConversations: 0,
      slaRate: 0,
    });
  });

  // Uma conta só (a de `slaFirstResponse`), a MESMA que o painel usa: cada linha do dia entra na
  // amostra pelo desfecho da 1ª resposta — respondida no prazo, violada ou pendente (R2-SLA-001).
  const rowsByDay = new Map<string, SLAHistoryRow[]>();
  for (const record of read.rows) {
    const dateKey = appDayKey(record.created_at);
    if (!dailyMap.has(dateKey)) continue;
    const rows = rowsByDay.get(dateKey);
    if (rows) rows.push(record);
    else rowsByDay.set(dateKey, [record]);
  }

  const tallyByDay = new Map<string, FirstResponseTally>();

  dailyMap.forEach((day, dateKey) => {
    const tally = tallyFirstResponse(rowsByDay.get(dateKey) ?? []);
    tallyByDay.set(dateKey, tally);

    day.evaluatedConversations = tally.evaluated;
    day.pendingConversations = tally.pending;
    day.firstResponseBreaches = tally.breached;
    // DASH-021: a resolução só conta quando o backend gravou o desfecho de fechamento
    // (`resolution_breached`). Antes o histórico ignorava a resolução inteira porque ninguém
    // gravava a coluna; sem desfecho, a linha é resolução no prazo (não vira violação).
    day.resolutionBreaches = (rowsByDay.get(dateKey) ?? []).filter(
      record => record.resolution_breached === true
    ).length;
    day.totalBreaches = tally.breached + day.resolutionBreaches;
    day.totalConversations = tally.evaluated + tally.pending;
    // Dia sem nenhuma conversa avaliada fica com taxa 0 — nunca 100 (desempenho perfeito sem
    // resposta avaliada). Quem precisa distinguir o caso olha `evaluatedConversations`.
    day.slaRate = firstResponseRatePctOrZero(tally);
  });

  const dailyData = Array.from(dailyMap.values());

  const totalTally = sumFirstResponseTallies(Array.from(tallyByDay.values()));
  const resolutionBreaches = dailyData.reduce((soma, dia) => soma + dia.resolutionBreaches, 0);

  const totals = {
    firstResponseBreaches: totalTally.breached,
    resolutionBreaches,
    totalBreaches: totalTally.breached + resolutionBreaches,
    totalConversations: totalTally.evaluated + totalTally.pending,
    evaluatedConversations: totalTally.evaluated,
    pendingConversations: totalTally.pending,
    hasSample: totalTally.evaluated > 0,
    overallSLARate: firstResponseRatePctOrZero(totalTally),
  };

  const midpoint = Math.floor(dailyData.length / 2);
  const firstHalf = dailyData.slice(0, midpoint);
  const secondHalf = dailyData.slice(midpoint);

  /** Só dia COM avaliação entra na média da taxa: dia sem desfecho não tem taxa a comparar. */
  const comAvaliacao = (dias: DailyViolation[]) => dias.filter(d => d.evaluatedConversations > 0);

  const trends = {
    firstResponse: calcTrend(firstHalf, secondHalf, d => d.firstResponseBreaches),
    overall: calcTrend(comAvaliacao(firstHalf), comAvaliacao(secondHalf), d => d.slaRate),
  };

  const daysWithEvaluations = dailyData.filter(d => d.evaluatedConversations > 0);
  const worstDays = [...daysWithEvaluations].sort((a, b) => a.slaRate - b.slaRate).slice(0, 5);
  const bestDays = [...daysWithEvaluations].sort((a, b) => b.slaRate - a.slaRate).slice(0, 5);

  return { dailyData, totals, trends, worstDays, bestDays };
}

export const useSLAHistory = (period: HistoryPeriod = '30d') => {
  // DASH-088: isError/error/refetch expostos para a tela separar falha de falta de amostra
  // (mesmo contrato do useSLAMetrics). A forma de data/loading não muda.
  const { data = null, isLoading: loading, isError, error, refetch } = useQuery({
    queryKey: ['sla-history', period],
    queryFn: () => fetchSLAHistory(period),
    staleTime: 60_000,
    refetchInterval: 120_000,
  });

  return { data, loading, isError, error, refetch };
};
