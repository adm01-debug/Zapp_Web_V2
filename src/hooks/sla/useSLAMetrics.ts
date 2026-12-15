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

interface QueueSLAMetric {
  queueId: string;
  queueName: string;
  firstResponse: SLAMetric;
  overallRate: number;
}

/** Linha da RPC de autoria (DASH-022) — por agente E por fila do momento do fato. */
interface SLAByActorRpc {
  agent_id?: string | null;
  queue_id?: string | null;
  evaluated?: number | null;
  on_time?: number | null;
  breached?: number | null;
  pending?: number | null;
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
   * DASH-022 — o eixo fila: a fila em que a conversa estava no instante do fato, não a
   * fila atual do contato. Vazio também quando a RPC `sla_first_response_by_actor`
   * responde com erro (banco sem a migration): a tela segue com o eixo agente.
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
}

/** Nome e avatar do agente para exibição; sem perfil, o rótulo genérico de antes. */
function profileOf(profiles: { id: string; name: string | null; avatar_url: string | null }[], agentId: string) {
  const profile = profiles.find(p => p.id === agentId);
  return { agentName: profile?.name || 'Agente', avatarUrl: profile?.avatar_url || undefined };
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

  const [metricsResult, profilesResult, byActorResult, queuesResult] = await Promise.all([
    supabase.rpc('sla_first_response_metrics', { p_since: startIso ?? undefined }),
    supabase.from('profiles').select('id, name, avatar_url'),
    supabase.rpc('sla_first_response_by_actor', { p_since: startIso ?? undefined }),
    supabase.from('queues').select('id, name'),
  ]);

  if (metricsResult.error) throw metricsResult.error;

  // Nome/avatar são enfeite: falhar ao ler os perfis não pode esconder o total de SLA.
  const profiles = profilesResult.error ? [] : profilesResult.data || [];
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

  // Enfeite não esconde número: sem as filas, o rótulo cai no genérico em vez de a tela quebrar.
  const queues = queuesResult.error ? [] : queuesResult.data || [];

  // DASH-022 (eixo fila): por fila, sempre do servidor. Se a RPC de autoria não estiver
  // aplicada, o eixo fila fica vazio e o eixo agente continua de pé.
  const byQueue = byQueueFrom(byActorResult.error ? [] : (byActorResult.data ?? []) as SLAByActorRpc[], queues);

  return { overall, byAgent, byQueue };
}

/** Nome da fila para exibição; sem fila no momento do fato, o rótulo neutro. */
function queueNameOf(queues: { id: string; name: string | null }[], queueId: string | null) {
  if (!queueId) return 'Sem fila';
  return queues.find(q => q.id === queueId)?.name || 'Fila removida';
}

/**
 * DASH-022 (eixo fila): soma as linhas da RPC de autoria por `queue_id`. Uma conversa
 * pode aparecer em mais de uma linha se o responsável e a fila mudaram de fato no
 * período; o eixo fila é uma leitura por fila, não um total que fecha com o global.
 */
function byQueueFrom(rows: SLAByActorRpc[], queues: { id: string; name: string | null }[]): QueueSLAMetric[] {
  const acc = new Map<string, { queueId: string | null; evaluated: number; onTime: number; breached: number; pending: number }>();
  for (const row of rows) {
    const key = row.queue_id ?? '__sem_fila__';
    const atual = acc.get(key) ?? { queueId: row.queue_id ?? null, evaluated: 0, onTime: 0, breached: 0, pending: 0 };
    atual.evaluated += Number(row.evaluated ?? 0);
    atual.onTime += Number(row.on_time ?? 0);
    atual.breached += Number(row.breached ?? 0);
    atual.pending += Number(row.pending ?? 0);
    acc.set(key, atual);
  }
  return Array.from(acc.values())
    .filter(item => item.evaluated + item.pending > 0)
    .map(item => {
      const firstResponse = metricFromCounts(item.evaluated, item.onTime, item.breached, item.pending);
      return {
        queueId: item.queueId ?? '',
        queueName: queueNameOf(queues, item.queueId),
        firstResponse,
        overallRate: firstResponse.rate,
      };
    })
    .sort((a, b) => b.firstResponse.total + b.firstResponse.pending - (a.firstResponse.total + a.firstResponse.pending));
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
