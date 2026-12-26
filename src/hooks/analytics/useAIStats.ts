import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { appDayKey, appDayKeyLabel, appDayStart, appShiftDayKey } from '@/lib/localDay';
import { aggregateScores } from '@/lib/ai-values';
import { classifySentiment } from '@/lib/sentiment-classes';
import { fetchAllRows } from '@/lib/fetchAllRows';

export type PeriodOption = 7 | 14 | 30;

export interface TrendData {
  direction: 'up' | 'down' | 'stable';
  change: number;
  /**
   * DASH-074: `true` quando o período anterior não tinha amostra e não existe
   * base para uma variação percentual. `percentage` fica 0 e a UI mostra só a
   * diferença absoluta ("+3 no período") em vez de inventar "100%".
   */
  semBase?: boolean;
  percentage: number;
}

export interface SentimentAlert {
  id: string;
  contactId: string | null;
  createdAt: string;
  contact_name?: string;
  sentiment_score?: number;
  consecutive_low?: number;
}

/** Linha mínima de `conversation_analyses` que o agregado lê. */
interface AnaliseRow {
  sentiment: string | null;
  sentiment_score: number | null;
  created_at: string;
}

export interface AIStats {
  totalAnalyses: number;
  /** Média que exclui amostras ausentes; `null` quando não há nenhuma válida. */
  avgSentimentScore: number | null;
  positiveSentiment: number;
  negativeSentiment: number;
  neutralSentiment: number;
  transcriptionsCount: number;
  activeAlerts: SentimentAlert[];
  /**
   * Quantos alertas de sentimento existem de fato nas últimas 24 h.
   *
   * `activeAlerts` é a lista TRUNCADA (5, para o widget); usar o tamanho dela
   * como número no card fazia o painel mostrar no máximo "5" mesmo com 40
   * alertas. O total é o número de linhas que a RPC `dashboard_sentiment_alerts`
   * devolve para a janela de 24 h.
   */
  activeAlertsCount: number;
  sentimentTrend: { date: string; score: number | null; positive: number; negative: number; neutral: number }[];
  trends: {
    analyses: TrendData;
    sentiment: TrendData;
    negative: TrendData;
    transcriptions: TrendData;
  };
}

/** Número finito (aceita string numérica de registro antigo); senão `undefined`. */
const numeroFinito = (v: unknown): number | undefined => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
};

export const calculateTrend = (current: number | null, previous: number | null): TrendData => {
  // Sem amostra válida de um dos lados não há variação a afirmar (IA-023):
  // estável/0 em vez de inventar um número para a média que não existe.
  if (current === null || previous === null) return { direction: 'stable', change: 0, percentage: 0 };
  if (previous === 0 && current === 0) return { direction: 'stable', change: 0, percentage: 0 };
  if (previous === 0) return { direction: 'up', change: current, percentage: 0, semBase: true };
  const change = current - previous;
  const percentage = (change / previous) * 100;
  if (Math.abs(percentage) < 1) return { direction: 'stable', change: 0, percentage: 0 };
  return { direction: change > 0 ? 'up' : 'down', change, percentage };
};

export function useAIStats(selectedPeriod: PeriodOption) {
  return useQuery({
    queryKey: ['ai-stats-widget', selectedPeriod],
    queryFn: async (): Promise<AIStats> => {
      const now = new Date();
      // DASH-008: a janela é fechada nos dias de CALENDÁRIO do app (00:00 de São Paulo), a mesma
      // régua dos baldes abaixo. Com `now - N×24h` a janela trazia a tarde do dia N e o balde mais
      // antigo ficava parcial e o primeiro dia do período anterior vazava para a comparação.
      const periodStart = appDayStart(selectedPeriod - 1, now);
      const previousPeriodStart = appDayStart(selectedPeriod * 2 - 1, now);

      // DASH-033: um select sem range para no teto de linhas do PostgREST (1000) e o total,
      // a média e as tendências travavam nesse teto. As duas janelas são lidas por inteiro,
      // com desempate por `id` para nenhuma linha repetir ou sumir entre páginas; leitura
      // incompleta vira erro visível, nunca um número parcial apresentado como total.
      const lerJanela = async (inicio: Date, fim?: Date): Promise<AnaliseRow[]> => {
        const resultado = await fetchAllRows<AnaliseRow>((from, to) => {
          let consulta = supabase
            .from('conversation_analyses')
            .select('sentiment, sentiment_score, created_at')
            .gte('created_at', inicio.toISOString());
          if (fim) consulta = consulta.lt('created_at', fim.toISOString());
          return consulta
            .order('created_at', { ascending: true })
            .order('id', { ascending: true })
            .range(from, to);
        });
        if (resultado.incomplete) {
          throw resultado.error ?? new Error('Leitura de análises incompleta: limite de páginas atingido');
        }
        return resultado.rows;
      };

      const currentAnalyses = await lerJanela(periodStart);
      const previousAnalyses = await lerJanela(previousPeriodStart, periodStart);

      const totalAnalyses = currentAnalyses?.length || 0;
      // Média que EXCLUI ausente/inválido em vez de tratá-lo como 0 (IA-023):
      // sem nenhuma amostra válida devolve `null` (nunca 0 nem 50).
      const avgSentimentScore = aggregateScores((currentAnalyses || []).map(a => a.sentiment_score)).average;
      // IA-SENTIMENT-001: o sentimento é contado pela classe canônica
      // (pt-BR + legado EN traduzido na leitura); `critico` soma no negativo e
      // desconhecido/ausente não entra em balde nenhum — antes comparava com o
      // literal EN e TODA classe gravada (pt-BR) zerava.
      const contagem = (rows: AnaliseRow[] | null) => {
        const baldes = { positive: 0, neutral: 0, negative: 0 };
        for (const row of rows || []) {
          const classe = classifySentiment(row.sentiment);
          if (classe === 'positivo') baldes.positive++;
          else if (classe === 'neutro') baldes.neutral++;
          else if (classe === 'negativo') baldes.negative++;
        }
        return baldes;
      };
      const { positive: positiveSentiment, neutral: neutralSentiment, negative: negativeSentiment } = contagem(currentAnalyses);

      const prevTotal = previousAnalyses?.length || 0;
      const prevAvgSentiment = aggregateScores((previousAnalyses || []).map(a => a.sentiment_score)).average;
      const prevNegative = contagem(previousAnalyses).negative;

      const trendMap = new Map<string, { scores: Array<number | null>; positive: number; negative: number; neutral: number }>();
      // Dias no fuso do app (America/Sao_Paulo), não no do navegador (DASH-008).
      const hojeKey = appDayKey(now);
      for (let i = selectedPeriod - 1; i >= 0; i--) {
        const date = appShiftDayKey(hojeKey, -i);
        trendMap.set(date, { scores: [], positive: 0, negative: 0, neutral: 0 });
      }
      currentAnalyses?.forEach(a => {
        const classe = classifySentiment(a.sentiment);
        // Classe desconhecida não é contada como 'neutro' (IA-SENTIMENT-001).
        if (classe === null) return;
        const date = appDayKey(a.created_at);
        const existing = trendMap.get(date) || { scores: [], positive: 0, negative: 0, neutral: 0 };
        existing.scores.push(a.sentiment_score);
        if (classe === 'positivo') existing.positive++;
        if (classe === 'negativo') existing.negative++;
        if (classe === 'neutro') existing.neutral++;
        trendMap.set(date, existing);
      });

      const sentimentTrend = Array.from(trendMap.entries()).map(([date, data]) => ({
        date: appDayKeyLabel(date),
        // Dia sem amostra válida é `null` — não 50 (IA-023).
        score: aggregateScores(data.scores).average,
        positive: data.positive, negative: data.negative, neutral: data.neutral,
      }));

      const { count: currentTranscriptions, error: currentError } = await supabase
        .from('messages').select('*', { count: 'exact', head: true })
        .not('transcription', 'is', null).gte('created_at', periodStart.toISOString());

      const { count: prevTranscriptions, error: prevError } = await supabase
        .from('messages').select('*', { count: 'exact', head: true })
        .not('transcription', 'is', null)
        .gte('created_at', previousPeriodStart.toISOString()).lt('created_at', periodStart.toISOString());
      if (currentError) throw currentError;
      if (prevError) throw prevError;

      const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      // DASH-073: RPC dedicada (SECURITY DEFINER, guard is_admin_or_supervisor)
      // em vez de ler audit_logs direto — a policy de SELECT da tabela é
      // só-admin, então o supervisor recebia 0 alertas em silêncio. Erro da RPC
      // derruba a query (não vira "0 alertas"). A RPC já ordena created_at DESC;
      // o total (DASH-068) é o tamanho do que ela devolve e a lista do widget
      // para nos 5 primeiros.
      const { data: alertRows, error: alertError } = await supabase
        .rpc('dashboard_sentiment_alerts', { p_since: last24h });
      if (alertError) throw alertError;
      const alertas = alertRows ?? [];

      // DASH-020: só as 3 chaves que a UI usa saem do `details` — sem spread,
      // para telefone, agente e mensagem do alerta não ficarem no estado do app.
      const activeAlerts: SentimentAlert[] = alertas.slice(0, 5).map(log => {
        const details = (log.details && typeof log.details === 'object' && !Array.isArray(log.details)
          ? log.details : {}) as Record<string, unknown>;
        return {
          id: log.id,
          contactId: log.entity_id ?? null,
          createdAt: log.created_at,
          contact_name: typeof details.contact_name === 'string' ? details.contact_name : undefined,
          sentiment_score: numeroFinito(details.sentiment_score),
          consecutive_low: numeroFinito(details.consecutive_low),
        };
      });

      return {
        totalAnalyses,
        avgSentimentScore: avgSentimentScore === null ? null : Math.round(avgSentimentScore * 100) / 100,
        positiveSentiment, negativeSentiment, neutralSentiment,
        transcriptionsCount: currentTranscriptions || 0,
        activeAlerts, activeAlertsCount: alertas.length, sentimentTrend,
        trends: {
          analyses: calculateTrend(totalAnalyses, prevTotal),
          sentiment: calculateTrend(avgSentimentScore, prevAvgSentiment),
          negative: calculateTrend(negativeSentiment, prevNegative),
          transcriptions: calculateTrend(currentTranscriptions || 0, prevTranscriptions || 0),
        },
      };
    },
    refetchInterval: 60000,
  });
}
