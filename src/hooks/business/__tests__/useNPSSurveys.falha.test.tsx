import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

/**
 * t_1944d290 — falha de leitura do NPS não pode aparecer como "nenhuma pesquisa".
 * Antes, o `catch` do hook engolia o erro: a base ficava vazia e o painel pintava
 * NPS 0 e contadores zerados como se fossem dado real.
 */
const mocks = vi.hoisted(() => {
  const limit = vi.fn();
  const order = vi.fn(() => ({ limit }));
  const select = vi.fn(() => ({ order }));
  const from = vi.fn(() => ({ select }));
  const rpc = vi.fn();
  return { from, select, order, limit, rpc };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc },
}));

/** Resposta de `nps_metrics()` — linha única com a forma da RPC. */
function agregado(total: number, promoters: number, detractors: number) {
  return {
    data: [{
      total_responses: total,
      promoters,
      passives: total - promoters - detractors,
      detractors,
      nps_score: Math.round(((promoters - detractors) / total) * 100),
      avg_score: 8,
    }],
    error: null,
  };
}

import { NPS_SURVEY_LIMIT, useNPSSurveys } from '../useNPSSurveys';

function linha(id: string, score: number) {
  return {
    id,
    contact_id: 'c1',
    agent_id: null,
    score,
    feedback: null,
    survey_type: 'manual',
    created_at: '2026-10-10T12:00:00.000Z',
  };
}

describe('useNPSSurveys — leitura da base de NPS', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Por padrão a RPC responde vazio; cada teste diz o que ela devolve.
    mocks.rpc.mockResolvedValue({ data: [{ total_responses: 0, promoters: 0, passives: 0, detractors: 0, nps_score: 0, avg_score: 0 }], error: null });
  });

  it('falha de leitura vira `error` e NÃO passa como base vazia', async () => {
    mocks.limit.mockResolvedValue({
      data: null,
      error: { message: 'permission denied for table nps_surveys' },
    });

    const { result } = renderHook(() => useNPSSurveys());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBe('permission denied for table nps_surveys');
    // Sem o estado de erro o painel mostrava "NPS Score 0 / Neutro" com este dado.
    expect(result.current.surveys).toEqual([]);
    expect(result.current.metrics.totalResponses).toBe(0);
    expect(result.current.isTruncated).toBe(false);
  });

  it('leitura boa não marca erro', async () => {
    mocks.limit.mockResolvedValue({ data: [linha('s1', 10)], error: null });
    mocks.rpc.mockResolvedValue(agregado(1, 1, 0));

    const { result } = renderHook(() => useNPSSurveys());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.error).toBeNull();
    expect(result.current.metrics.totalResponses).toBe(1);
    expect(result.current.isTruncated).toBe(false);
  });

  it('teto de leitura atingido marca isTruncated, mas o NPS do banco não é truncado', async () => {
    const cheio = Array.from({ length: NPS_SURVEY_LIMIT }, (_, i) => linha(`s${i}`, 10));
    mocks.limit.mockResolvedValue({ data: cheio, error: null });
    // Base real maior que o teto: a lista para em 500, o indicador não.
    mocks.rpc.mockResolvedValue(agregado(1200, 700, 300));

    const { result } = renderHook(() => useNPSSurveys());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isTruncated).toBe(true);
    // DASH-034: antes da RPC o painel mostrava 500 respostas e NPS 100 no lugar de 33.
    expect(result.current.metrics.totalResponses).toBe(1200);
    expect(result.current.metrics.npsScore).toBe(33);
    expect(result.current.isMetricTruncated).toBe(false);
  });

  it('RPC indisponível cai na agregação local e, com a lista no teto, avisa', async () => {
    const cheio = Array.from({ length: NPS_SURVEY_LIMIT }, (_, i) => linha(`s${i}`, 10));
    mocks.limit.mockResolvedValue({ data: cheio, error: null });
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'function nps_metrics does not exist' } });

    const { result } = renderHook(() => useNPSSurveys());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.metrics.totalResponses).toBe(NPS_SURVEY_LIMIT);
    expect(result.current.isMetricTruncated).toBe(true);
  });

  it('RPC indisponível com a lista incompleta não avisa truncamento', async () => {
    mocks.limit.mockResolvedValue({ data: [linha('s1', 10)], error: null });
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'function nps_metrics does not exist' } });

    const { result } = renderHook(() => useNPSSurveys());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.metrics.totalResponses).toBe(1);
    expect(result.current.isMetricTruncated).toBe(false);
  });

  it('refetch limpa o erro quando a leitura volta a funcionar', async () => {
    mocks.limit.mockResolvedValueOnce({ data: null, error: { message: 'network error' } });
    mocks.limit.mockResolvedValueOnce({ data: [linha('s1', 9)], error: null });
    mocks.rpc.mockResolvedValue(agregado(1, 1, 0));

    const { result } = renderHook(() => useNPSSurveys());

    await waitFor(() => expect(result.current.error).toBe('network error'));

    await act(async () => {
      await result.current.refetch();
    });

    await waitFor(() => expect(result.current.error).toBeNull());
    expect(result.current.metrics.totalResponses).toBe(1);
  });
});
