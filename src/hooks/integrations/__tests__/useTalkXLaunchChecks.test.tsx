/**
 * X120 — checagens de lançamento feitas pelo servidor (`talkx_campaign_launch_checks`).
 *
 * Prova o que a tela consome: o parsing tolerante do jsonb, a separação entre
 * bloqueios e avisos, a chamada da RPC com o id certo e o caso base sem campanha
 * gravada (nada é chamado).
 */
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseLaunchChecks,
  launchBlockers,
  useTalkXLaunchChecks,
} from '@/hooks/integrations/useTalkXLaunchChecks';

const h = vi.hoisted(() => {
  const state = {
    rpcCalls: [] as Array<{ name: string; args: Record<string, unknown> }>,
    result: { data: undefined as unknown, error: undefined as unknown },
  };
  return { state };
});

vi.mock('@/lib/supabaseHelpers', () => ({
  supabase: {
    rpc: (name: string, args: Record<string, unknown>) => {
      h.state.rpcCalls.push({ name, args });
      return Promise.resolve(h.state.result);
    },
  },
}));

const wrapper = ({ children }: { children: React.ReactNode }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

describe('parseLaunchChecks', () => {
  it('aceita a lista da RPC e normaliza campos ausentes', () => {
    const parsed = parseLaunchChecks([
      { code: 'connection_ready', severity: 'block', step: 1, message: 'WhatsApp desconectado' },
      { code: 'audience_not_empty', severity: 'ok', count: 120, step: 1, message: 'Público pronto' },
    ]);
    expect(parsed).toHaveLength(2);
    expect(parsed?.[0]).toEqual({
      code: 'connection_ready',
      severity: 'block',
      step: 1,
      count: 0,
      message: 'WhatsApp desconectado',
    });
    expect(parsed?.[1].count).toBe(120);
  });

  it('rejeita o payload inteiro quando a forma é inesperada', () => {
    expect(parseLaunchChecks(null)).toBeNull();
    expect(parseLaunchChecks({})).toBeNull();
    expect(parseLaunchChecks([{ code: 'x', severity: 'fatal' }])).toBeNull();
    expect(parseLaunchChecks([{ severity: 'ok' }])).toBeNull();
  });

  it('só `block` impede o lançamento; `warn` e `ok` não', () => {
    const checks = parseLaunchChecks([
      { code: 'a', severity: 'block' },
      { code: 'b', severity: 'warn' },
      { code: 'c', severity: 'ok' },
    ]);
    expect(launchBlockers(checks).map((c) => c.code)).toEqual(['a']);
    expect(launchBlockers(null)).toEqual([]);
  });
});

describe('useTalkXLaunchChecks', () => {
  beforeEach(() => {
    h.state.rpcCalls = [];
    h.state.result = { data: [], error: null };
  });

  it('chama a RPC com o id da campanha e devolve os itens', async () => {
    h.state.result = {
      data: [
        { code: 'connection_ready', severity: 'block', step: 1, count: 0, message: 'WhatsApp desconectado' },
        { code: 'schedule_reachable', severity: 'warn', step: 3, count: 0, message: 'Agendamento no passado' },
      ],
      error: null,
    };
    const { result } = renderHook(() => useTalkXLaunchChecks('camp-1'), { wrapper });
    await waitFor(() => expect(result.current.checks).toHaveLength(2));
    expect(h.state.rpcCalls).toEqual([
      { name: 'talkx_campaign_launch_checks', args: { p_campaign_id: 'camp-1' } },
    ]);
    expect(result.current.blockers.map((c) => c.code)).toEqual(['connection_ready']);
  });

  it('sem campanha gravada não chama a RPC', () => {
    const { result } = renderHook(() => useTalkXLaunchChecks(null), { wrapper });
    expect(h.state.rpcCalls).toHaveLength(0);
    expect(result.current.checks).toBeNull();
    expect(result.current.blockers).toEqual([]);
  });

  it('erro da RPC (permissão/rede) deixa a tela sem resultado em vez de quebrar', async () => {
    h.state.result = { data: null, error: { message: 'forbidden' } };
    const { result } = renderHook(() => useTalkXLaunchChecks('camp-2'), { wrapper });
    await waitFor(() => expect(h.state.rpcCalls).toHaveLength(1));
    expect(result.current.checks).toBeNull();
    expect(result.current.blockers).toEqual([]);
  });
});