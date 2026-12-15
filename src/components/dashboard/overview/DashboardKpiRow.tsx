import { MessageSquare, Mail, Clock, Users, CheckCircle2, UserCheck, Info } from 'lucide-react';
import { DashboardKpiCard } from './DashboardKpiCard';
import { KpiDefinitionHelp } from '../KpiDefinitionHelp';
import { formatShortDuration } from './formatShortDuration';
import type { RealtimeDashboardState } from '@/hooks/analytics/useRealtimeDashboard';
import type { useDashboardKpi } from '@/hooks/dashboard/useDashboardKpi';

interface DashboardStats {
  openConversations: number;
  pendingConversations: number;
  onlineAgents: number;
  totalAgents: number;
}

interface DashboardKpiRowProps {
  stats: DashboardStats;
  realtime: RealtimeDashboardState;
  kpi: ReturnType<typeof useDashboardKpi>['data'];
  /** Staff (admin/supervisor) vê a régua global; agente vê fila/pessoal (matriz de escopo E03). */
  isStaff?: boolean;
  /** Só usado quando !isStaff — conversas com assigned_to = eu, calculado no DashboardView. */
  myActiveConversations?: number;
  /** Quando true, renderiza skeleton em todos os KPI cards enquanto os dados carregam. */
  isLoading?: boolean;
}

export function DashboardKpiRow({ stats, realtime, kpi, isStaff = true, myActiveConversations = 0, isLoading = false }: DashboardKpiRowProps) {
  const onlinePct = stats.totalAgents > 0 ? Math.round((stats.onlineAgents / stats.totalAgents) * 100) : 0;
  // DASH-029: a manchete é a MEDIANA do período (percentile_cont(0.5) na RPC), o p90 vem junto e
  // as barras são a MÉDIA por faixa de 3h — o tooltip dá nome a cada estatística, com ou sem p90.
  const p90Texto = kpi?.p90ResponseToday != null
    ? ` p90: ${formatShortDuration(kpi.p90ResponseToday)} (9 em cada 10 responderam mais rápido).`
    : '';
  const responseTooltip = (
    <span
      data-testid="kpi-response-tooltip"
      title={`Mediana do período (metade dos atendimentos respondeu mais rápido).${p90Texto} Barras: média por faixa de 3h.`}
    >
      <Info className="w-3 h-3 text-muted-foreground" />
    </span>
  );

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2.5">
      <DashboardKpiCard
        index={0}
        isLoading={isLoading}
        label={isStaff ? 'Conversas Abertas' : 'Fila: Conversas Abertas'}
        labelAdornment={<KpiDefinitionHelp label="Conversas Abertas" groupId="visao-geral" />}
        value={String(stats.openConversations)}
        delta={null}
        tile="blue"
        icon={MessageSquare}
        bars={realtime.metricsHistory.slice(-8).map((m) => m.activeConversations)}
        barsColor="blue"
      />
      <DashboardKpiCard
        index={1}
        isLoading={isLoading}
        label={isStaff ? 'Não Lidas' : 'Fila: Não Lidas'}
        labelAdornment={<KpiDefinitionHelp label="Não Lidas" groupId="visao-geral" />}
        value={String(realtime.unreadMessages)}
        delta={null}
        tile="red"
        icon={Mail}
        bars={null}
        barsColor="red"
      />
      <DashboardKpiCard
        index={2}
        isLoading={isLoading}
        label={isStaff ? 'Tempo Mediano de Resposta' : 'Meu Tempo Mediano de Resposta'}
        labelAdornment={responseTooltip}
        value={kpi?.avgResponseToday != null ? formatShortDuration(kpi.avgResponseToday) : '—'}
        delta={kpi?.deltaResponsePct != null ? { pct: kpi.deltaResponsePct, invert: true } : null}
        tile="green"
        icon={Clock}
        bars={kpi?.responseHourly8?.map((v) => Math.round(v)) ?? null}
        barsColor="green"
      />
      {isStaff ? (
        <DashboardKpiCard
          index={3}
          isLoading={isLoading}
          label="Atendentes Online"
          labelAdornment={<KpiDefinitionHelp label="Atendentes Online" groupId="visao-geral" />}
          value={stats.totalAgents > 0 ? `${stats.onlineAgents}/${stats.totalAgents}` : '—'}
          delta={stats.totalAgents > 0 ? { text: `● ${onlinePct}% online`, tone: 'success' } : { text: 'Sem dados', tone: 'muted' }}
          tile="green"
          icon={Users}
          bars={null}
          barsColor="violet"
        />
      ) : (
        <DashboardKpiCard
          index={3}
          isLoading={isLoading}
          label="Minhas Conversas Ativas"
          labelAdornment={<KpiDefinitionHelp label="Minhas Conversas Ativas" groupId="visao-geral" />}
          value={String(myActiveConversations)}
          delta={null}
          tile="violet"
          icon={UserCheck}
          bars={null}
          barsColor="violet"
        />
      )}
      <DashboardKpiCard
        index={4}
        isLoading={isLoading}
        label={isStaff ? 'Resolvidas Hoje' : 'Minhas Resolvidas Hoje'}
        labelAdornment={<KpiDefinitionHelp label="Resolvidas Hoje" groupId="visao-geral" />}
        value={kpi ? String(kpi.resolvedToday) : '—'}
        delta={kpi?.deltaResolvedPct != null ? { pct: kpi.deltaResolvedPct } : null}
        tile="green"
        icon={CheckCircle2}
        bars={kpi?.resolvedHourly8 ?? null}
        barsColor="green"
      />
    </div>
  );
}
