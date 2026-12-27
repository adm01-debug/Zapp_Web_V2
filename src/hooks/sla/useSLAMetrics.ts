import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { appDayKey, appDayStart, appDayStartOfKey, appMonthStart, appShiftDayKey } from '@/lib/localDay';

export type PeriodFilter = 'today' | 'week' | 'month' | 'all';

interface SLAMetric {
  /** Conversas AVALIADAS (no prazo + violadas) — o denominador da taxa. */
  total: number;
  onTime: number;
  breached: number;
  /** Conversas ainda sem desfecho de 1ª resposta: não contam como "no prazo". */
  pending: number;
  /** Taxa sobre as avaliadas; sem nenhuma avaliada é 0 — nunca 100 (R2-SLA-001). */
  rate: number;
}

interface AgentSLAMetric {
  agentId: string;
  agentName: string;
  avatarUrl?: string;
  firstResponse: SLAMetric;
  overallRate: number;
}

export interface QueueSLAMetric {
  queueId: string;
  queueName: string;
  firstResponse: SLAMetric;
  overallRate: number;
}

export interface SLADashboardData {
  overall: {
    firstResponse: SLAMetric;
    /** Conversas com SLA no período: avaliadas + pendentes. */
    totalConversations: number;
    /** `false` quando o período não tem nenhuma conversa avaliada (a taxa não existe). */
    hasSample: boolean;
    overallRate: number;
  };
  byAgent: AgentSLAMetric[];
  /**
   * DASH-022 (eixo fila): mesma conta por FILA do instante do fato. Lista vazia
   * quando o banco ainda não tem a migration que devolve `byQueue`.
   */
  byQueue: QueueSLAMetric[];
}

/** Resposta da RPC DASH-031: totais do SLA já contados no servidor. */
interface SLAMetricsRpc {
  overall?: {
    totalConversations?: number | null;
    evaluated?: number | null;
    onTime?: number | null;
    breached?: number | null;
    pending?: number | null;
  } | null;
  byAgent?: Array<{
    agentId: string;
    evaluated?: number | null;
    onTime?: number | null;
    breached?: number | null;
    pending?: number | null;
  }> | null;
  byQueue?: Array<{
    queueId: string;
    evaluated?: number | null;
    onTime?: number | null;
    breached?: number | null;
    pending?: number | null;
  }> | null;
}

/** Nome e avatar do agente para exibição; sem perfil, o rótulo genérico de antes. */
function profileOf(profiles: { id: string; name: string | null; avatar_url: string | null }[], agentId: string) {
  const profile = profiles.find(p => p.id === agentId);
  return { agentName: profile?.name || 'Agente', avatarUrl: profile?.avatar_url || undefined };
}

/** Nome da fila para exibição; sem cadastro legível, o rótulo genérico. */
function queueNameOf(queues: { id: string; name: string | null }[], queueId: string) {
  const queue = queues.find(q => q.id === queueId);
  return queue?.name || 'Fila sem nome';
}

/** Métrica de 1ª resposta a partir dos contadores prontos (mesma conta do tally). */
function metricFromCounts(evaluated: number, onTime: number, breached: number, pending: number): SLAMetric {
  return {
    total: evaluated,
    onTime,
    breached,
    pending,
    rate: evaluated > 0 ? Math.round((onTime / evaluated) * 1000) / 10 : 0,
  };
}

/**
 * Início do recorte de cada período do seletor ("Hoje", "Esta Semana", "Este Mês", "Todos"),
 * no fuso do app (America/Sao_Paulo) — o mesmo das RPCs —, não no fuso do navegador.
 * `null` = sem limite inferior — é o que o rótulo "Todos" promete (R2-SLA-002); antes o recorte
 * parava em 365 dias e os registros mais antigos sumiam do total anunciado.
 */
export function getPeriodStart(period: PeriodFilter, now: Date = new Date()): Date | null {
  switch (period) {
    case 'today': return appDayStart(0, now);
    case 'week': {
      // Semana de SEGUNDA a domingo (a do SLA); `appWeekStart` começa no domingo e não serve aqui.
      const key = appDayKey(now);
      const diaDaSemana = new Date(`${key}T00:00:00.000Z`).getUTCDay();
      return appDayStartOfKey(appShiftDayKey(key, -((diaDaSemana + 6) % 7)));
    }
    case 'month': return appMonthStart(now);
    case 'all': return null;
  }
}

/**
 * DASH-031: os totais vêm agregados do servidor (`sla_first_response_metrics`), com a
 * mesma elegibilidade do `slaFirstResponse.ts`. Antes a tela baixava todas as linhas de
 * `conversation_sla` do período (paginadas de 1.000 em 1.000) só para somar no navegador.
 */
async function fetchSLAMetrics(period: PeriodFilter): Promise<SLADashboardData> {
  const start = getPeriodStart(period);
  const startIso = start ? start.toISOString() : null;

  const [metricsResult, profilesResult, queuesResult] = await Promise.all([
    supabase.rpc('sla_first_response_metrics', { p_since: startIso ?? undefined }),
    supabase.from('profiles').select('id, name, avatar_url'),
    supabase.from('queues').select('id, name'),
  ]);

  if (metricsResult.error) throw metricsResult.error;

  // Nome/avatar são enfeite: falhar ao ler os perfis não pode esconder o total de SLA.
  const profiles = profilesResult.error ? [] : profilesResult.data || [];
  const queues = queuesResult.error ? [] : queuesResult.data || [];
  const rpc = (metricsResult.data ?? {}) as SLAMetricsRpc;
  const g = rpc.overall ?? {};

  const firstResponse = metricFromCounts(
    Number(g.evaluated ?? 0),
    Number(g.onTime ?? 0),
    Number(g.breached ?? 0),
    Number(g.pending ?? 0),
  );
  const totalConversations = Number(g.totalConversations ?? firstResponse.total + firstResponse.pending);

  const overall = {
    firstResponse,
    totalConversations,
    hasSample: firstResponse.total > 0,
    overallRate: firstResponse.rate,
  };

  // By agent — mesma conta, por agente. DASH-022: a autoria é a do instante do fato
  // (resolvida dentro da RPC), nunca o `assigned_to` atual.
  const byAgent: AgentSLAMetric[] = (rpc.byAgent ?? [])
    .filter(row => row.agentId && Number(row.evaluated ?? 0) + Number(row.pending ?? 0) > 0)
    .map(row => {
      const firstResponseAgent = metricFromCounts(
        Number(row.evaluated ?? 0),
        Number(row.onTime ?? 0),
        Number(row.breached ?? 0),
        Number(row.pending ?? 0),
      );
      return {
        agentId: row.agentId,
        ...profileOf(profiles, row.agentId),
        firstResponse: firstResponseAgent,
        overallRate: firstResponseAgent.rate,
      };
    })
    .sort((a, b) => b.overallRate - a.overallRate);

  // By queue — DASH-022 (eixo fila): a fila é a do instante do fato, resolvida
  // dentro da RPC. Ausente no retorno (base sem a migration) = lista vazia.
  const byQueue: QueueSLAMetric[] = (rpc.byQueue ?? [])
    .filter(row => row.queueId && Number(row.evaluated ?? 0) + Number(row.pending ?? 0) > 0)
    .map(row => {
      const firstResponseQueue = metricFromCounts(
        Number(row.evaluated ?? 0),
        Number(row.onTime ?? 0),
        Number(row.breached ?? 0),
        Number(row.pending ?? 0),
      );
      return {
        queueId: row.queueId,
        queueName: queueNameOf(queues, row.queueId),
        firstResponse: firstResponseQueue,
        overallRate: firstResponseQueue.rate,
      };
    })
    .sort((a, b) => b.overallRate - a.overallRate);

  return { overall, byAgent, byQueue };
}

export const useSLAMetrics = (period: PeriodFilter = 'today') => {
  // DASH-088: isError/error/refetch expostos para o consumidor separar falha de
  // falta de amostra. A forma de data/loading não muda.
  const { data = null, isLoading: loading, isError, error, refetch } = useQuery({
    queryKey: ['sla-metrics', period],
    queryFn: () => fetchSLAMetrics(period),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  return { data, loading, isError, error, refetch };
};
