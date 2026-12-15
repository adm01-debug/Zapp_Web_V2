import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';

/**
 * Ponta a ponta da aba "Autenticação": ela existe no monitor da Evolution e, ao
 * abrir, monta o painel REAL (hook real) que chama
 * `instance_auth_event_series`. Com a aba fechada a RPC NÃO é chamada — a leitura
 * por instância não roda enquanto o admin está em outra aba.
 * Os painéis irmãos e o hook do monitor são stubs: aqui só importa a ligação.
 */

import { EvolutionMonitoringDashboard } from '@/components/monitoring/EvolutionMonitoringDashboard';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (name: string, args?: unknown) => h.rpc(name, args),
    from: () => ({ select: () => ({ order: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }) }) }),
  },
}));
vi.mock('@/lib/logger', () => {
  const noop = () => {};
  return {
    getLogger: () => ({ error: noop, warn: noop, info: noop, debug: noop }),
    log: { error: noop, warn: noop, info: noop, debug: noop },
  };
});
vi.mock('@/components/monitoring/hooks/useEvolutionMonitoring', () => ({
  useEvolutionMonitoring: () => ({
    connections: [], healthLogs: [], availabilityLogs: [], healthLogsTruncated: false,
    loading: false, refreshing: false, webhookTest: null, webhookConfig: null,
    messageStats: [], reconfiguring: false, diagnostic: null, diagnosing: false,
    uptime: 100, sparklines: {}, instanceUptimes: [], notificationsEnabled: false,
    soundEnabled: false, setSoundEnabled: vi.fn(), requestNotifications: vi.fn(),
    period: '24h', changePeriod: vi.fn(), autoRefresh: false, setAutoRefresh: vi.fn(),
    countdown: 0, runHealthCheck: vi.fn(), testWebhookDelivery: vi.fn(),
    checkWebhookConfig: vi.fn(), reconfigureWebhook: vi.fn(), runDiagnostic: vi.fn(),
    errors: {}, lastUpdatedAt: null, refetch: vi.fn(),
  }),
}));
vi.mock('@/components/monitoring/MonitoringStatsCards', () => ({ MonitoringStatsCards: () => null }));
vi.mock('@/components/monitoring/MonitoringMessageChart', () => ({ MonitoringMessageChart: () => null }));
vi.mock('@/components/monitoring/MonitoringConnectionsList', () => ({ MonitoringConnectionsList: () => null }));
vi.mock('@/components/monitoring/MonitoringWebhookPanel', () => ({ MonitoringWebhookPanel: () => null }));
vi.mock('@/components/monitoring/MonitoringHealthLogs', () => ({ MonitoringHealthLogs: () => null }));
vi.mock('@/components/monitoring/MonitoringDiagnosticPanel', () => ({ MonitoringDiagnosticPanel: () => null }));
vi.mock('@/components/monitoring/MonitoringEventTimeline', () => ({ MonitoringEventTimeline: () => null }));
vi.mock('@/components/monitoring/MonitoringAvailabilityHeatmap', () => ({ MonitoringAvailabilityHeatmap: () => null }));
vi.mock('@/components/monitoring/MonitoringSLAPanel', () => ({ MonitoringSLAPanel: () => null }));
vi.mock('@/components/monitoring/MonitoringIncidents', () => ({ MonitoringIncidents: () => null }));
vi.mock('@/components/monitoring/MonitoringInboxSilence', () => ({ MonitoringInboxSilence: () => null }));
vi.mock('@/components/monitoring/MonitoringInstancePauses', () => ({ MonitoringInstancePauses: () => null }));

beforeEach(() => {
  h.rpc.mockReset();
  h.rpc.mockResolvedValue({
    data: [
      { bucket: '2026-12-06T04:00:00+00:00', instance: 'PRINCIPAL', auth_failures: 2, disconnected: 0, errors: 0, total: 12 },
    ],
    error: null,
  });
});
afterEach(() => cleanup());

describe('EvolutionMonitoringDashboard — aba "Autenticação"', () => {
  it('só chama instance_auth_event_series depois de abrir a aba', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <EvolutionMonitoringDashboard />
        </TooltipProvider>
      </QueryClientProvider>,
    );

    const tab = screen.getByRole('tab', { name: /Autenticação/i });
    expect(h.rpc).not.toHaveBeenCalled();

    // Radix Tabs ativa a aba no mouseDown (botão principal, sem Ctrl).
    fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });

    expect(await screen.findByText('Autenticação das instâncias')).toBeTruthy();
    expect(await screen.findByText('PRINCIPAL')).toBeTruthy();
    expect(h.rpc).toHaveBeenCalledWith('instance_auth_event_series', { p_window: '24h' });
  });
});
