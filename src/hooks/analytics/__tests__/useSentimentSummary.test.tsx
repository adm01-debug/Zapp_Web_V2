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

import { useSentimentSummary, mapSentimentSummary } from '../useSentimentSummary';

const BRUTO = {
  periodo_dias: 7,
  inicio: '2026-11-30T03:00:00+00:00',
  fim: '2026-12-06T12:00:00+00:00',
  total: 10,
  positivos: 6,
  neutros: 3,
  negativos: 1,
  media: 72.5,
  transcricoes: 4,
  serie_diaria: [],
  anterior: { total: 8, positivos: 2, neutros: 3, negativos: 3, media: 50, transcricoes: 2 },
};

beforeEach(() => {
  h.rpc.mockReset();
  h.chamadas.length = 0;
  h.rpc.mockResolvedValue({ data: BRUTO, error: null });
});

describe('useSentimentSummary', () => {
  it('chama a RPC ai_sentiment_summary com a janela em dias', async () => {
    const { result } = renderHook(() => useSentimentSummary(7));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(h.chamadas[0]).toEqual({ nome: 'ai_sentiment_summary', params: { p_days: 7 } });
    expect(result.current.data?.total).toBe(10);
    expect(result.current.data?.media).toBe(72.5);
    expect(result.current.data?.transcricoes).toBe(4);
    expect(result.current.data?.anterior?.total).toBe(8);
  });

  it('normaliza a janela para 1..366 dias antes de chamar a RPC', async () => {
    const { result } = renderHook(() => useSentimentSummary(0));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(h.chamadas[0].params).toEqual({ p_days: 1 });

    h.chamadas.length = 0;
    const { result: r2 } = renderHook(() => useSentimentSummary(5000));
    await waitFor(() => expect(r2.current.loading).toBe(false));
    expect(h.chamadas[0].params).toEqual({ p_days: 366 });
  });

  it('erro da RPC vira estado, não tela vazia', async () => {
    h.rpc.mockResolvedValue({ data: null, error: new Error('permission denied') });

    const { result } = renderHook(() => useSentimentSummary(30));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isError).toBe(true);
    expect(result.current.error?.message).toBe('permission denied');
    expect(result.current.data).toBeNull();
  });

  it('resposta sem objeto não derruba o hook', async () => {
    h.rpc.mockResolvedValue({ data: null, error: null });

    const { result } = renderHook(() => useSentimentSummary(30));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isError).toBe(false);
    expect(result.current.data).toBeNull();
  });
});

describe('mapSentimentSummary', () => {
  it('período anterior nulo fica nulo, não bloco zerado', () => {
    const mapeado = mapSentimentSummary({ ...BRUTO, anterior: null }, 7);
    expect(mapeado?.anterior).toBeNull();
    expect(mapeado?.total).toBe(10);
  });

  it('média ausente continua ausente (nunca 0)', () => {
    const mapeado = mapSentimentSummary({ ...BRUTO, media: null }, 7);
    expect(mapeado?.media).toBeNull();
  });

  it('campos numéricos em texto são lidos como número', () => {
    const mapeado = mapSentimentSummary({ ...BRUTO, total: '10', transcricoes: '4' }, 7);
    expect(mapeado?.total).toBe(10);
    expect(mapeado?.transcricoes).toBe(4);
  });

  it('periodo_dias ausente cai na janela pedida', () => {
    const mapeado = mapSentimentSummary({ ...BRUTO, periodo_dias: undefined }, 14);
    expect(mapeado?.periodoDias).toBe(14);
  });
});
