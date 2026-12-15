import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * X140 — a tela 11 lê os números do topo da RPC `talkx_monitor_panel`, não da soma
 * de linhas no navegador. O teste da faixa (`TalkXLiveKpiRow.test.tsx`) prova o
 * componente; este prova o caminho que a tela percorre: payload da RPC -> cartões.
 *
 * Também fixa o comportamento quando o painel AINDA não chegou: a faixa mostra o que
 * a linha da campanha já traz (nunca zera) e não inventa comparativo.
 */

const h = vi.hoisted(() => ({
  rpcCalls: [] as Array<Record<string, unknown>>,
  panel: null as unknown,
}));

vi.mock('@/integrations/supabase/client', () => {
  const CAMPAIGN = {
    id: 'camp-1',
    name: 'Campanha X140',
    status: 'sending',
    message_template: 'mensagem de teste',
    total_recipients: 5000,
    sent_count: 1250,
    delivered_count: 1180,
    replied_count: 289,
    failed_count: 42,
    outcome_unknown_count: 2,
    started_at: '2026-10-05T10:00:00.000Z',
    completed_at: null,
    whatsapp_connection_id: null,
    created_at: '2026-10-05T10:00:00.000Z',
  };

  const makeChain = (table: string) => {
    const chain: Record<string, unknown> = {};
    chain.select = () => chain;
    chain.eq = () => chain;
    chain.order = () => chain;
    chain.limit = () => chain;
    const resolved = table === 'talkx_campaigns' ? { data: CAMPAIGN, error: null } : { data: [], error: null };
    chain.single = () => Promise.resolve(resolved);
    chain.then = (resolve: (value: unknown) => void) => resolve(resolved);
    return chain;
  };

  return {
    supabase: {
      from: (table: string) => makeChain(table),
      rpc: (_name: string, args: Record<string, unknown>) => {
        h.rpcCalls.push(args);
        return Promise.resolve({ data: h.panel, error: null });
      },
      channel: () => { const ch: Record<string, unknown> = {}; ch.on = () => ch; ch.subscribe = () => ch; return ch; },
      removeChannel: () => {},
    },
  };
});

vi.mock('@/hooks/integrations/useTalkX', () => ({
  useTalkX: () => ({ startCampaign: vi.fn(), pauseCampaign: vi.fn(), cancelCampaign: vi.fn() }),
}));

vi.mock('@/hooks/integrations/useTalkXEvents', () => ({
  useTalkXEvents: () => ({ events: [], isLoading: false, isError: false, error: null, refetch: vi.fn(), logEvent: vi.fn() }),
}));

vi.mock('@/hooks/integrations/useTalkXConnectionStatus', () => ({
  useTalkXConnectionStatus: () => ({ status: null, label: null, loading: false }),
}));

vi.mock('@/hooks/integrations/useTalkXMonitor', () => ({
  useTalkXMonitor: () => ({ rateByMinute: [], isLoading: false, isError: false, refetch: vi.fn() }),
}));

import { TalkXLiveMonitor } from '../TalkXLiveMonitor';

function renderMonitor() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TalkXLiveMonitor campaignId="camp-1" onBack={() => {}} />
    </QueryClientProvider>,
  );
}

const kpis = {
  sent: 1250, delivered: 1180, replied: 289, failed: 42, optouts: 18, to_confirm: 2,
  skipped: 0, remaining: 3750, total: 5000, delivery_rate_pct: 94.4, optout_rate_pct: 0.4,
};

beforeEach(() => {
  h.rpcCalls = [];
  h.panel = null;
});

describe('TalkXLiveMonitor — painel da RPC (X140)', () => {
  it('pede o painel da campanha aberta', async () => {
    renderMonitor();
    await waitFor(() => expect(screen.getByText('Campanha X140')).toBeTruthy());
    await waitFor(() => expect(h.rpcCalls.length).toBeGreaterThan(0));
    expect(h.rpcCalls[0]).toMatchObject({ p_campaign_id: 'camp-1' });
  });

  it('a faixa mostra os opt-outs e o comparativo que só a RPC entrega', async () => {
    h.panel = {
      kpis,
      vs_yesterday: { replied: { today: 289, yesterday: 200 }, failed: { today: 42, yesterday: 50 } },
      forecast: { per_minute: null, pct_vs_forecast: 12, estimated_end: null },
      spark: { sent: [1, 2, 3], delivered: [1, 2, 2] },
      series: [],
      reply_peak: { last_10_min: 3, previous_10_min: 1 },
      health: { worker_state: 'sending', pause_reason: null, last_activity_at: null, rate_per_minute: 1.2, recommendation_code: 'ok' },
    };

    renderMonitor();
    await waitFor(() => expect(screen.getByText('Campanha X140')).toBeTruthy());

    // Opt-outs só existem no painel (CAP-026): o cartão entra na faixa.
    await waitFor(() => expect(screen.getByText('Opt-outs')).toBeTruthy());
    // A RPC manda a variação com sinal; a tela a exibe como comparativo.
    expect(screen.getByText(/vs\. previsto/)).toBeTruthy();
    expect(screen.getAllByText(/vs\. ontem/).length).toBeGreaterThan(0);
  });

  it('sem payload da RPC a faixa usa a campanha e nao inventa comparativo', async () => {
    renderMonitor();
    await waitFor(() => expect(screen.getByText('Campanha X140')).toBeTruthy());
    expect(screen.getByText('Enviadas')).toBeTruthy();
    expect(screen.queryByText('Opt-outs')).toBeNull();
    expect(screen.queryByText(/vs\. ontem/)).toBeNull();
    expect(screen.queryByText(/vs\. previsto/)).toBeNull();
  });
});