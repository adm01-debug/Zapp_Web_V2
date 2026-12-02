import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { DashboardKpiRow } from '../overview/DashboardKpiRow';
import type { RealtimeDashboardState } from '@/hooks/analytics/useRealtimeDashboard';

function baseRealtime(overrides: Partial<RealtimeDashboardState> = {}): RealtimeDashboardState {
  return {
    messagesThisHour: 0,
    messagesLastHour: 0,
    messagesPerMinute: 0,
    activeConversationsNow: 0,
    newContactsToday: 0,
    unreadMessages: 5,
    metricsHistory: [],
    lastMessageAt: null,
    isConnected: true,
    ...overrides,
  };
}

describe('DashboardKpiRow', () => {
  it('staff: renderiza os 5 cards com data-testid="kpi-card", "Atendentes Online" incluso', async () => {
    render(
      <DashboardKpiRow
        stats={{ openConversations: 18, pendingConversations: 6, onlineAgents: 3, totalAgents: 3 }}
        realtime={baseRealtime()}
        kpi={{ periodEndHonored: true, resolvedToday: 12, resolvedYesterday: 10, deltaResolvedPct: 20, resolvedHourly8: [1, 1, 1, 1, 2, 2, 2, 2], avgResponseToday: 161, avgResponseYesterday: 180, p90ResponseToday: 200, deltaResponsePct: -10, responseHourly8: [10, 10, 10, 10, 20, 20, 20, 20], slaBreachedToday: 1 }}
        isStaff
      />,
    );
    expect(screen.getAllByTestId('kpi-card')).toHaveLength(5);
    expect(screen.getByText('Atendentes Online')).toBeInTheDocument();
    // valores numéricos passam por CountUp (animação assíncrona) — aguarda o valor final.
    await waitFor(() => expect(screen.getByText('18')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('5')).toBeInTheDocument());
    expect(screen.getByText('2m 41s')).toBeInTheDocument();
    expect(screen.getByText('3/3')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('12')).toBeInTheDocument());
  });

  it('sem dado do useDashboardKpi (kpi undefined), mostra "—" e 0 em vez de quebrar', async () => {
    render(
      <DashboardKpiRow
        stats={{ openConversations: 0, pendingConversations: 0, onlineAgents: 0, totalAgents: 0 }}
        realtime={baseRealtime({ unreadMessages: 0 })}
        kpi={undefined}
        isStaff
      />,
    );
    expect(screen.getAllByTestId('kpi-card')).toHaveLength(5);
    // totalAgents 0 → empty state honesto (E20), nunca "0/0" com badge verde fixo
    // (o card de tempo médio também mostra "—" quando kpi é undefined).
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Sem dados')).toBeInTheDocument();
  });

  it('agente (isStaff=false): esconde "Atendentes Online", mostra "Minhas Conversas Ativas" e rótulos de escopo (E14/E15)', async () => {
    render(
      <DashboardKpiRow
        stats={{ openConversations: 4, pendingConversations: 1, onlineAgents: 3, totalAgents: 3 }}
        realtime={baseRealtime({ unreadMessages: 2 })}
        kpi={{ periodEndHonored: true, resolvedToday: 3, resolvedYesterday: 2, deltaResolvedPct: null, resolvedHourly8: [0, 0, 0, 1, 1, 1, 0, 0], avgResponseToday: 90, avgResponseYesterday: 100, p90ResponseToday: 150, deltaResponsePct: null, responseHourly8: [0, 0, 0, 10, 10, 10, 0, 0], slaBreachedToday: 0 }}
        isStaff={false}
        myActiveConversations={7}
      />,
    );
    expect(screen.queryByText('Atendentes Online')).not.toBeInTheDocument();
    expect(screen.getByText('Minhas Conversas Ativas')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('7')).toBeInTheDocument());
    expect(screen.getByText('Fila: Conversas Abertas')).toBeInTheDocument();
    expect(screen.getByText('Fila: Não Lidas')).toBeInTheDocument();
    expect(screen.getByText('Meu Tempo Mediano de Resposta')).toBeInTheDocument();
    expect(screen.getByText('Minhas Resolvidas Hoje')).toBeInTheDocument();
  });

  it('DASH-029: o tempo de resposta se chama mediana e o tooltip separa mediana, p90 e média das barras', () => {
    const kpiBase = { periodEndHonored: true, resolvedToday: 1, resolvedYesterday: 1, deltaResolvedPct: null, resolvedHourly8: [0, 0, 0, 0, 0, 0, 0, 0], avgResponseToday: 90, avgResponseYesterday: 100, deltaResponsePct: null, responseHourly8: [0, 0, 0, 0, 0, 0, 0, 0], slaBreachedToday: 0 };
    const { rerender } = render(
      <DashboardKpiRow
        stats={{ openConversations: 0, pendingConversations: 0, onlineAgents: 0, totalAgents: 0 }}
        realtime={baseRealtime()}
        kpi={{ ...kpiBase, p90ResponseToday: 200 }}
        isStaff
      />,
    );
    expect(screen.getByText('Tempo Mediano de Resposta')).toBeInTheDocument();
    const titulo = screen.getByTestId('kpi-response-tooltip').getAttribute('title') ?? '';
    expect(titulo).toContain('Mediana do período');
    expect(titulo).toContain('p90: 3m 20s');
    expect(titulo).toContain('Barras: média por faixa de 3h');
    expect(titulo).not.toContain('hoje');

    // Sem p90 a explicação mediana × média das barras continua lá.
    rerender(
      <DashboardKpiRow
        stats={{ openConversations: 0, pendingConversations: 0, onlineAgents: 0, totalAgents: 0 }}
        realtime={baseRealtime()}
        kpi={{ ...kpiBase, p90ResponseToday: null }}
        isStaff
      />,
    );
    const semP90 = screen.getByTestId('kpi-response-tooltip').getAttribute('title') ?? '';
    expect(semP90).toContain('Mediana do período');
    expect(semP90).not.toContain('p90');
    expect(semP90).toContain('Barras: média por faixa de 3h');
  });
});
