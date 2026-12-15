/**
 * X075 — as regras saem do cliente e passam a vir de `public.talkx_insights`.
 *
 * Prova os dois lados do contrato:
 *  1. quando a RPC responde, a tela mostra o que o SERVIDOR concluiu e nem toca nas
 *     tabelas (nenhuma consulta local);
 *  2. quando a RPC está ausente ou erra, o hook cai na leitura local — a tela nunca
 *     fica vazia por causa de um deploy fora de ordem.
 */
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const state = {
    rpcResult: null as { data?: unknown; error?: unknown } | null,
    fromCalls: 0,
  };
  const client = {
    rpc: () => Promise.resolve(state.rpcResult),
    from: () => {
      state.fromCalls += 1;
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'not', 'gte', 'lt', 'eq', 'in', 'order', 'limit']) q[m] = () => q;
      q.then = (onOk: (v: unknown) => unknown, onErr?: (e: unknown) => unknown) =>
        Promise.resolve({ data: [], count: 0, error: null }).then(onOk, onErr);
      return q;
    },
  };
  return { state, client };
});

vi.mock('@/integrations/supabase/client', () => ({ supabase: h.client }));

import { useTalkXInsights } from '../useTalkXInsights';

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

const SERVER_PAYLOAD = {
  period: { from: '2026-09-01T00:00:00Z', to: '2026-12-01T00:00:00Z' },
  summary: { rule_count: 2, estimated_lift_pct: 32 },
  insights: [
    {
      id: 'best-window', type: 'timing', priority: 'high', action: 'prefill_send_window', sample: 480,
      params: { hour: 9, window_hours: 2, reply_rate_pct: 14.2, avg_reply_rate_pct: 9.1, lift_pct: 56 },
    },
    {
      id: 'best-template', type: 'template', priority: 'medium', action: 'open_template', sample: 260,
      params: { template_id: 't1', campaigns: 3, sent: 260, reply_rate_pct: 12.5, avg_reply_rate_pct: 9.1, lift_pct: 37.4 },
    },
  ],
};

beforeEach(() => {
  h.state.rpcResult = null;
  h.state.fromCalls = 0;
});

describe('useTalkXInsights — fonte no servidor (X075)', () => {
  it('usa as conclusões da RPC e não consulta tabela nenhuma', async () => {
    h.state.rpcResult = { data: SERVER_PAYLOAD, error: null };
    const { result } = renderHook(() => useTalkXInsights(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.estimatedLiftPct).toBe(32);
    expect(result.current.data?.map((i) => i.id)).toEqual(['best-window', 'best-template']);
    expect(result.current.data?.[0].action).toBe('new-campaign');
    expect(result.current.data?.[0].description).toContain('09:00');
    expect(result.current.data?.[0].description).toContain('14.2%');
    expect(result.current.data?.[1].description).toContain('260 envios');
    expect(h.state.fromCalls).toBe(0);
  });

  it('cai na leitura local quando a RPC está ausente no banco', async () => {
    h.state.rpcResult = { data: null, error: { code: 'PGRST202', message: 'not found' } };
    const { result } = renderHook(() => useTalkXInsights(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(h.state.fromCalls).toBeGreaterThan(0);
    expect(result.current.data).toEqual([]);
  });

  it('ignora regra com parâmetro ilegível em vez de exibir texto quebrado', async () => {
    h.state.rpcResult = {
      data: { ...SERVER_PAYLOAD, insights: [{ id: 'best-window', type: 'timing', priority: 'high', params: {} }] },
      error: null,
    };
    const { result } = renderHook(() => useTalkXInsights(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
  });
});
