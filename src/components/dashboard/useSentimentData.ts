import { useState, useEffect, useMemo, useCallback } from 'react';
import { log } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import { format, isWithinInterval } from 'date-fns';
import { appDayEndOfKey, appDayKey, appDayKeyLabel, appDayStart, appDayStartOfKey, appShiftDayKey } from '@/lib/localDay';
import { ptBR } from 'date-fns/locale';
import { normalizeScore, aggregateScores } from '@/lib/ai-values';
import { normalizeSentiment } from '@/lib/ai-vocabulary';

/**
 * Score de sentimento (0-100) ou `null` quando ausente/inválido (IA-023).
 * Nunca devolve default: ausência fica ausente e 0 continua 0.
 */
/**
 * A2 — as contagens do painel comparavam o token CRU com o pt-BR canônico
 * (`=== 'positivo'`), então linha legada em inglês (`positive`, gravada por
 * `ai-auto-tag`/`chatbot-l1`) sumia de TODOS os números do painel. Aqui todo
 * valor passa pelo vocabulário canônico antes de ser contado.
 */
function sentimentOf(raw: unknown) {
  return normalizeSentiment(raw).value;
}

function sentimentScoreValue(raw: unknown): number | null {
  return normalizeScore(raw, { min: 0, max: 100, scale: 'percent' }).value;
}

/**
 * DASH-020 — só o que a tela mostra.
 *
 * `contact_phone` SAIU: `SentimentAlertsDashboard` e `SentimentTabContent` nunca o
 * renderizam, e o `details` do `audit_logs` traz telefone do cliente. Antes este
 * tipo era preenchido por `...entry.details` (spread do jsonb inteiro), então
 * telefone e qualquer outra chave que o alerta carregasse entravam no estado do app
 * — o mesmo defeito que o DASH-020 já havia corrigido em `useAIStats`, e que tinha
 * ficado de pé aqui.
 */
export interface SentimentAlert {
  id: string;
  contactId: string | null;
  createdAt: string;
  contact_name?: string;
  sentiment_score?: number;
  consecutive_low?: number;
  agent_name?: string;
  message?: string;
  email_sent?: boolean;
}

export interface ConversationAnalysis {
  id: string;
  contact_id: string;
  sentiment: string;
  /** Pode faltar no banco; ausência nunca vira 50 (IA-023). */
  sentiment_score: number | null;
  created_at: string;
  analyzed_by: string | null;
  contacts?: { name: string; phone: string };
}

export interface AgentProfile {
  id: string;
  name: string;
  avatar_url: string | null;
}

export interface AgentSentimentData {
  agent: AgentProfile;
  totalAnalyses: number;
  /** Média que exclui amostras ausentes; `null` quando não há nenhuma válida. */
  avgScore: number | null;
  positive: number;
  neutral: number;
  negative: number;
  /** Variação entre metades; `null` quando falta amostra válida de um dos lados. */
  trend: number | null;
}

/**
 * Lê TODAS as análises da janela do período.
 *
 * HZ2-003: o PostgREST corta toda resposta em 1000 linhas e o select do painel
 * não paginava — uma janela com mais de 1000 análises alimentava as médias, o
 * gráfico diário e o ranking de agentes com apenas uma fatia. Agora a leitura
 * página até a última linha. A ordem ganhou `id` como desempate para nenhuma
 * linha empatada em `created_at` cair entre duas páginas.
 */
async function fetchAllAnalyses(startDate: string): Promise<ConversationAnalysis[]> {
  const PAGE = 1000;
  const todas: ConversationAnalysis[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('conversation_analyses')
      .select('id, contact_id, sentiment, sentiment_score, created_at, analyzed_by')
      .gte('created_at', startDate)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE - 1);

    if (error) throw error;
    const pagina = (data ?? []) as ConversationAnalysis[];
    todas.push(...pagina);
    if (pagina.length < PAGE) return todas;
  }
}

export function useSentimentData(period: string) {
  const [alerts, setAlerts] = useState<SentimentAlert[]>([]);
  const [analyses, setAnalyses] = useState<ConversationAnalysis[]>([]);
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<Error | null>(null);
  const [incomplete, setIncomplete] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    // Nova tentativa parte sem o erro anterior; quem consome decide pelo
    // `fetchError` atual se mostra o erro ou o conteúdo.
    setFetchError(null);
    setIncomplete(false);
    const daysAgo = Number.parseInt(period);
    const startDate = appDayStart(daysAgo).toISOString();

    try {
      // E39: RPC dedicada (SECURITY DEFINER, guard is_admin_or_supervisor
      // interno) em vez de ler audit_logs direto — a policy de SELECT da
      // tabela é só-admin (has_role 'admin'), então um supervisor (staff,
      // não-admin) via .from('audit_logs') direto recebia silenciosamente 0
      // linhas aqui mesmo tendo acesso normal a esta aba. A RPC devolve o
      // mesmo shape (id/entity_id/created_at/details), escopada só a
      // action='sentiment_alert'. Cast local via 'any' até o types.ts
      // (gerado, não sincronizado no self-hosted) conhecer essa RPC.
      const { data: alertData, error: alertError } = await supabase.rpc('dashboard_sentiment_alerts', { p_since: startDate });

      if (alertError) throw alertError;

      // DASH-020: campo por campo, nunca `...entry.details`. O spread trazia o
      // jsonb inteiro do `audit_logs` (telefone, ids internos, o que mais o alerta
      // tivesse) para o estado do app, mesmo com a tela usando 6 chaves.
      const texto = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);
      const numero = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
      const booleano = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);
      const formattedAlerts: SentimentAlert[] = ((alertData ?? []) as Array<{ id: string; entity_id: string | null; created_at: string; details: Record<string, unknown> | null }>).map(entry => {
        const d = (entry.details ?? {}) as Record<string, unknown>;
        return {
          id: entry.id,
          contactId: entry.entity_id,
          createdAt: entry.created_at,
          contact_name: texto(d.contact_name),
          sentiment_score: numero(d.sentiment_score),
          consecutive_low: numero(d.consecutive_low),
          agent_name: texto(d.agent_name),
          message: texto(d.message),
          email_sent: booleano(d.email_sent),
        };
      });

      setAlerts(formattedAlerts);

      const analysisData = await fetchAllAnalyses(startDate);
      setAnalyses(analysisData);

      const { data: agentsData, error: agentsError } = await supabase
        .from('profiles')
        .select('id, name, avatar_url')
        .eq('is_active', true);

      if (agentsError) {
        log.error('Error fetching sentiment agents:', agentsError);
        setAgents([]);
        setIncomplete(true);
      } else {
        setAgents((agentsData || []) as AgentProfile[]);
      }
    } catch (error) {
      log.error('Error fetching sentiment data:', error);
      // Sem este sinal a tela não distingue "a leitura falhou" de "sem dados":
      // o catch antigo só registrava no log e o painel seguia como se o período
      // estivesse vazio. Agora a falha vira estado (`error`/`isError`).
      setFetchError(error instanceof Error ? error : new Error('Falha ao carregar os dados de sentimento'));
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount/period-change padrão do dashboard, sem estado derivado de props para sincronizar.
    void fetchData();
  }, [fetchData]);

  const stats = useMemo(() => {
    const totalAnalyses = analyses.length;
    const negativeAnalyses = analyses.filter(a => sentimentOf(a.sentiment) === 'negativo').length;
    const positiveAnalyses = analyses.filter(a => sentimentOf(a.sentiment) === 'positivo').length;
    const neutralAnalyses = analyses.filter(a => sentimentOf(a.sentiment) === 'neutro').length;
    // Média que EXCLUI ausente/inválido (IA-023): sem amostra válida é `null`,
    // nunca 50; nota 0 continua 0.
    const avgSentiment = aggregateScores(analyses.map(a => a.sentiment_score)).average;
    // Crítico só com score presente e < 20 — ausência não conta como crítico.
    const criticalAlerts = alerts.filter(a => {
      const score = sentimentScoreValue(a.sentiment_score);
      return score !== null && score < 20;
    }).length;
    const emailsSent = alerts.filter(a => a.email_sent).length;
    const uniqueContacts = new Set(alerts.map(a => a.contactId)).size;

    return {
      totalAnalyses, negativeAnalyses, positiveAnalyses, neutralAnalyses, avgSentiment,
      totalAlerts: alerts.length, criticalAlerts, emailsSent, uniqueContacts,
      negativeRate: totalAnalyses > 0 ? Math.round((negativeAnalyses / totalAnalyses) * 100) : 0,
    };
  }, [analyses, alerts]);

  const dailyData = useMemo(() => {
    const days = Number.parseInt(period);
    const data: { date: string; positive: number; neutral: number; negative: number; avgScore: number | null }[] = [];

    for (let i = days - 1; i >= 0; i--) {
      const key = appShiftDayKey(appDayKey(new Date()), -i);
      const dayAnalyses = analyses.filter(a =>
        isWithinInterval(new Date(a.created_at), { start: appDayStartOfKey(key), end: appDayEndOfKey(key) })
      );

      data.push({
        date: appDayKeyLabel(key),
        positive: dayAnalyses.filter(a => sentimentOf(a.sentiment) === 'positivo').length,
        neutral: dayAnalyses.filter(a => sentimentOf(a.sentiment) === 'neutro').length,
        negative: dayAnalyses.filter(a => sentimentOf(a.sentiment) === 'negativo').length,
        // Dia sem amostra válida é `null` (não 0 nem 50) — não entra no histograma.
        avgScore: aggregateScores(dayAnalyses.map(a => a.sentiment_score)).average,
      });
    }
    return data;
  }, [analyses, period]);

  const agentData = useMemo((): AgentSentimentData[] => {
    const days = Number.parseInt(period);
    const halfPeriod = Math.floor(days / 2);

    return agents.map(agent => {
      const agentAnalyses = analyses.filter(a => a.analyzed_by === agent.id);
      const totalAnalyses = agentAnalyses.length;
      const positive = agentAnalyses.filter(a => sentimentOf(a.sentiment) === 'positivo').length;
      const neutral = agentAnalyses.filter(a => sentimentOf(a.sentiment) === 'neutro').length;
      const negative = agentAnalyses.filter(a => sentimentOf(a.sentiment) === 'negativo').length;
      // Média do agente que exclui ausente/inválido; `null` sem amostra válida.
      const avgScore = aggregateScores(agentAnalyses.map(a => a.sentiment_score)).average;

      const firstHalfStart = appDayStart(days);
      const firstHalfEnd = appDayStart(halfPeriod);
      const secondHalfStart = appDayStart(halfPeriod);

      const firstHalfAnalyses = agentAnalyses.filter(a => { const d = new Date(a.created_at); return d >= firstHalfStart && d < firstHalfEnd; });
      const secondHalfAnalyses = agentAnalyses.filter(a => { const d = new Date(a.created_at); return d >= secondHalfStart; });

      const firstHalfAgg = aggregateScores(firstHalfAnalyses.map(a => a.sentiment_score));
      const secondHalfAgg = aggregateScores(secondHalfAnalyses.map(a => a.sentiment_score));
      // Sem amostra válida de um dos lados não há variação a afirmar (IA-023):
      // `null` em vez de inventar 50 de cada lado.
      const trend = firstHalfAgg.average !== null && secondHalfAgg.average !== null
        ? Math.round(secondHalfAgg.average - firstHalfAgg.average)
        : null;

      return { agent, totalAnalyses, avgScore, positive, neutral, negative, trend };
    }).filter(a => a.totalAnalyses > 0).sort((a, b) => (b.avgScore ?? -1) - (a.avgScore ?? -1));
  }, [analyses, agents, period]);

  return { alerts, analyses, agents, loading, error: fetchError, isError: fetchError !== null, incomplete, stats, dailyData, agentData, fetchData };
}

export function getSentimentColor(score: number | null) {
  if (score === null || score === undefined) return 'text-muted-foreground';
  if (score < 30) return 'text-destructive';
  if (score < 70) return 'text-warning';
  return 'text-success';
}

export function getSentimentBg(score: number | null) {
  if (score === null || score === undefined) return 'bg-muted';
  if (score < 30) return 'bg-destructive';
  if (score < 70) return 'bg-warning';
  return 'bg-success';
}

export function getSentimentLabel(sentiment: string) {
  switch (sentiment) {
    case 'positivo': return 'Positivo';
    case 'negativo': return 'Negativo';
    case 'neutro': return 'Neutro';
    default: return sentiment;
  }
}
