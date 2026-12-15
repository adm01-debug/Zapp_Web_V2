/**
 * X140/X144: o painel do monitor sai da RPC `talkx_monitor_panel`, não de 2.000
 * linhas somadas no navegador. O contrato que a tela consome é o deste teste:
 * erro da RPC vira `isError` (e não tela vazia), filtros viram argumentos da RPC.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTalkXMonitorPanel, parseTalkXMotorHealth } from '../useTalkXMonitorPanel';

const h = vi.hoisted(() => {
  const calls: Array<Record<string, unknown>> = [];
  return {
    calls,
    result: { data: null as unknown, error: null as unknown },
  };
});

vi.mock('@/lib/supabaseHelpers', () => ({
  supabase: {
    rpc: (_name: string, args: Record<string, unknown>) => {
      h.calls.push(args);
      return Promise.resolve({ data: h.result.data, error: h.result.error });
    },
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const payload = {
  kpis: {
    sent: 10, delivered: 9, replied: 2, failed: 1, optouts: 0, to_confirm: 0,
    skipped: 0, remaining: 40, total: 50, delivery_rate_pct: 90, optout_rate_pct: 0,
  },
  vs_yesterday: null,
  forecast: { per_minute: null, pct_vs_forecast: null, estimated_end: null },
  spark: { sent: [1, 2, 3] },
  series: [{ t: '2026-11-28T10:00:00Z', sent: 1, delivered: 1, replied: 0, failed: 0 }],
  reply_peak: { last_10_min: 3, previous_10_min: 1 },
  health: {
    worker_state: 'sending', pause_reason: null, last_activity_at: null,
    rate_per_minute: 1.2, recommendation_code: 'ok',
  },
};

describe('useTalkXMonitorPanel', () => {
  beforeEach(() => {
    h.calls.length = 0;
    h.result.data = payload;
    h.result.error = null;
  });

  it('entrega o payload da RPC pronto para a tela', async () => {
    const { result } = renderHook(() => useTalkXMonitorPanel('cmp_1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isError).toBe(false);
    expect(result.current.panel?.kpis.sent).toBe(10);
    expect(result.current.panel?.health.worker_state).toBe('sending');
  });

  it('erro da RPC vira isError (nunca tela vazia silenciosa)', async () => {
    h.result.data = null;
    h.result.error = { message: '42501' };
    const { result } = renderHook(() => useTalkXMonitorPanel('cmp_1'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.panel).toBeUndefined();
    expect(result.current.error?.message).toContain('talkx_monitor_panel');
  });

  it('sem campanha nao consulta a RPC', async () => {
    const { result } = renderHook(() => useTalkXMonitorPanel(null), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(h.calls).toHaveLength(0);
  });

  it('filtros do cabecalho viram argumentos da RPC', async () => {
    const { result } = renderHook(
      () => useTalkXMonitorPanel('cmp_1', { windowMinutes: 120, bucket: 'hour', day: '2026-11-27', segmentId: 'seg_1' }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(h.calls[0]).toMatchObject({
      p_campaign_id: 'cmp_1',
      p_window_minutes: 120,
      p_bucket: 'hour',
      p_day: '2026-11-27',
      p_segment_id: 'seg_1',
    });
  });

  it('sem dia e sem segmentacao os filtros ficam ausentes (default do banco)', async () => {
    const { result } = renderHook(() => useTalkXMonitorPanel('cmp_1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(h.calls[0]).toMatchObject({ p_campaign_id: 'cmp_1' });
    expect(h.calls[0].p_day).toBeUndefined();
    expect(h.calls[0].p_segment_id).toBeUndefined();
  });
});
describe('parseTalkXMotorHealth (X148/X033)', () => {
  it('lê o bloco motor que a RPC devolve dentro de health', () => {
    expect(parseTalkXMotorHealth({ stalled_campaign: true, stale_lease: false, cron_status: 'ok' })?.state)
      .toBe('stalled');
    expect(parseTalkXMotorHealth({ stalled_campaign: false, stale_lease: true })?.state).toBe('stalled');
    expect(parseTalkXMotorHealth({ stalled_campaign: false, cron_status: 'ok' })?.state).toBe('running');
    expect(parseTalkXMotorHealth({ stalled_campaign: false, cron_status: 'error' })?.state).toBe('error');
  });

  it('sem sinal do motor devolve null (o card cai na dedução pelas datas)', () => {
    expect(parseTalkXMotorHealth(null)).toBeNull();
    expect(parseTalkXMotorHealth(undefined)).toBeNull();
    expect(parseTalkXMotorHealth({})).toBeNull();
    expect(parseTalkXMotorHealth({ cron_status: 'unknown' })).toBeNull();
  });
});
