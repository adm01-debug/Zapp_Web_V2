import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({ rpc: vi.fn(), chamadas: [] as Array<{ nome: string; params: unknown }> }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (nome: string, params: unknown) => {
      h.chamadas.push({ nome, params });
      return h.rpc();
    },
  },
}));
vi.mock('@/lib/logger', () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { useSendMetrics, mapSendMetrics, inicioDaJanela } from '../useSendMetrics';

const BRUTO = {
  since: '2026-12-05T12:10:00+00:00',
  until: '2026-12-06T12:00:00+00:00',
  totals: { sending: 3, sent: 40, delivered: 30, read: 20, failed: 7, total: 100 },
  failure_rate: 0.07,
  avg_attempts: 1.4,
  latency_p95_ms: 2500,
  top_errors: [{ error_code: 'rate_limit', count: 5 }, { error_code: 'invalid_number', count: 2 }],
  by_connection: [{ connection_id: 'c1', connection_name: 'PRINCIPAL', total: 100, failed: 7 }],
};

beforeEach(() => {
  h.rpc.mockReset();
  h.chamadas.length = 0;
  h.rpc.mockResolvedValue({ data: BRUTO, error: null });
});

describe('useSendMetrics', () => {
  it('chama get_send_metrics com p_since da janela escolhida', async () => {
    const { result } = renderHook(() => useSendMetrics('24h'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(h.chamadas[0].nome).toBe('get_send_metrics');
    expect(Object.keys(h.chamadas[0].params as object)).toEqual(['p_since']);
    expect(result.current.data?.totals.failed).toBe(7);
    expect(result.current.data?.failureRate).toBe(0.07);
    expect(result.current.data?.byConnection[0].connection_name).toBe('PRINCIPAL');
  });

  it('erro da RPC vira estado, não zero envio', async () => {
    h.rpc.mockResolvedValue({ data: null, error: new Error('permission denied') });

    const { result } = renderHook(() => useSendMetrics('7d'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isError).toBe(true);
    expect(result.current.error?.message).toBe('permission denied');
    expect(result.current.data).toBeNull();
  });

  it('resposta sem objeto não derruba o hook', async () => {
    h.rpc.mockResolvedValue({ data: null, error: null });

    const { result } = renderHook(() => useSendMetrics('24h'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isError).toBe(false);
    expect(result.current.data).toBeNull();
  });
});

describe('inicioDaJanela', () => {
  const AGORA = Date.parse('2026-12-06T12:00:00.000Z');

  it('24h volta um dia, com folga de 10 min', () => {
    expect(inicioDaJanela('24h', AGORA)).toBe('2026-12-05T12:10:00.000Z');
  });

  it('30d fica DENTRO do limite de 30 dias da RPC (que recusa 22023)', () => {
    const inicio = Date.parse(inicioDaJanela('30d', AGORA));
    const limite = AGORA - 30 * 24 * 60 * 60 * 1000;
    expect(inicio).toBeGreaterThan(limite);
  });
});

describe('mapSendMetrics', () => {
  it('latência ausente fica nula, nunca 0', () => {
    const mapeado = mapSendMetrics({ ...BRUTO, latency_p95_ms: null });
    expect(mapeado?.latencyP95Ms).toBeNull();
  });

  it('jsonb sem totals não quebra: tudo zero', () => {
    const mapeado = mapSendMetrics({ since: null, until: null });
    expect(mapeado?.totals).toEqual({ sending: 0, sent: 0, delivered: 0, read: 0, failed: 0, total: 0 });
    expect(mapeado?.topErrors).toEqual([]);
    expect(mapeado?.byConnection).toEqual([]);
  });

  it('números em texto são lidos como número', () => {
    const mapeado = mapSendMetrics({ ...BRUTO, failure_rate: '0.07', totals: { ...BRUTO.totals, failed: '7' } });
    expect(mapeado?.failureRate).toBe(0.07);
    expect(mapeado?.totals.failed).toBe(7);
  });

  it('conexão sem nome continua na lista como "sem conexão"', () => {
    const mapeado = mapSendMetrics({
      ...BRUTO,
      by_connection: [{ connection_id: null, connection_name: null, total: 4, failed: 1 }],
    });
    expect(mapeado?.byConnection[0]).toEqual({
      connection_id: null,
      connection_name: null,
      total: 4,
      failed: 1,
    });
  });
});
