import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { appDayKey, appHour, appShiftDayKey } from '@/lib/localDay';

/**
 * DASH-079 — previsão de demanda. A leitura sai do select cru de `messages`
 * (cortado em 1000 linhas pelo PostgREST) para a RPC agregada
 * `dashboard_hourly_volume`, e o resumo (`insights`) não pode virar NaN,
 * ±Infinity nem lançar com entrada vazia.
 */

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => h.rpc(...args) },
}));

import { useDemandPrediction, buildDemandSeries } from '@/hooks/business/useDemandPrediction';
import type { HourlyBucket } from '@/hooks/dashboard/useTodayHourlyVolume';

// 15:30 em São Paulo (18:30 UTC).
const AGORA = new Date('2026-11-20T18:30:00.000Z');

function renderPrediction(externalData?: Parameters<typeof useDemandPrediction>[0]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useDemandPrediction(externalData), { wrapper });
}

function semNumeroInvalido(obj: Record<string, unknown>) {
  for (const v of Object.values(obj)) {
    if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
  }
}

describe('useDemandPrediction (DASH-079)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date'] });
    vi.setSystemTime(AGORA);
    h.rpc.mockReset();
    h.rpc.mockResolvedValue({ data: [], error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('externalData=[] não lança e devolve um resumo sem NaN nem ±Infinity', () => {
    const { result } = renderPrediction([]);
    expect(result.current.insights).toEqual({
      maxPredicted: 0,
      avgPredicted: 0,
      currentActual: 0,
      trend: 'down',
      peakTime: '',
      // `renderPrediction` não informa capacidade; sem referência não há
      // veredito de risco (DASH-CONTROLS-001: o default 35 saiu do hook).
      capacityRisk: null,
    });
    semNumeroInvalido(result.current.insights as unknown as Record<string, unknown>);
  });

  it('ponto previsto não finito é ignorado no resumo', () => {
    const { result } = renderPrediction([
      { time: '10:00', actual: 4, predicted: 4, lower: 4, upper: 4, isPrediction: false },
      { time: '11:00', predicted: Number.NaN, lower: 0, upper: 0, isPrediction: true },
      { time: '12:00', predicted: 10, lower: 8, upper: 12, isPrediction: true },
    ]);
    expect(result.current.insights.maxPredicted).toBe(10);
    expect(result.current.insights.avgPredicted).toBe(10);
    expect(result.current.insights.peakTime).toBe('12:00');
    expect(result.current.insights.trend).toBe('up');
    semNumeroInvalido(result.current.insights as unknown as Record<string, unknown>);
  });

  it('lê a RPC dashboard_hourly_volume com 9 dias (observado de hoje + base de 7, cobrindo a virada)', async () => {
    renderPrediction();
    await waitFor(() => expect(h.rpc).toHaveBeenCalled());
    expect(h.rpc).toHaveBeenCalledWith('dashboard_hourly_volume', { p_days: 9, p_queue: null, p_agent: null });
  });

  it('mais de 1000 mensagens: 7 dias × 300 na mesma hora dão média 300 e hoje não entra', async () => {
    const hoje = appDayKey(AGORA);
    const horaAlvo = appHour(new Date(AGORA.getTime() + 60 * 60 * 1000)); // 1ª hora prevista
    const buckets = Array.from({ length: 7 }, (_, i) => ({
      day: appShiftDayKey(hoje, -(i + 1)),
      hour: horaAlvo,
      message_count: 300,
    }));
    // Dia corrente, incompleto: não pode puxar a média.
    buckets.push({ day: hoje, hour: horaAlvo, message_count: 5 });
    h.rpc.mockResolvedValue({ data: buckets, error: null });

    const { result } = renderPrediction();
    await waitFor(() => expect(result.current.insights.maxPredicted).toBe(300));
    const primeiraPrevista = result.current.data.find((p) => p.isPrediction);
    expect(primeiraPrevista?.predicted).toBe(300);
    // O rótulo está no fuso do app, casando com o VolumeChart (todayByHour em SP).
    expect(primeiraPrevista?.time.startsWith(String(horaAlvo).padStart(2, '0'))).toBe(true);
  });

  it('erro da RPC não derruba o resumo (fica sem histórico, sem NaN)', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const { result } = renderPrediction();
    await waitFor(() => expect(h.rpc).toHaveBeenCalled());
    semNumeroInvalido(result.current.insights as unknown as Record<string, unknown>);
    expect(result.current.insights.maxPredicted).toBe(0);
  });
});

describe('buildDemandSeries (DASH-079 + DASH-076)', () => {
  it('ignora bucket com hora ou contagem nula/não finita e soma bigint vindo como string', () => {
    const hoje = appDayKey(AGORA);
    const horaAlvo = appHour(new Date(AGORA.getTime() + 60 * 60 * 1000)); // 1ª hora prevista
    // 7 dias anteriores na mesma hora: 6 com valor inválido (descartados) e 1 com '7' em texto.
    const buckets = [
      { day: appShiftDayKey(hoje, -1), hour: horaAlvo, message_count: '7' },
      { day: appShiftDayKey(hoje, -2), hour: horaAlvo, message_count: null },
      { day: appShiftDayKey(hoje, -3), hour: null, message_count: 50 },
      { day: appShiftDayKey(hoje, -4), hour: horaAlvo, message_count: 'abc' },
      { day: appShiftDayKey(hoje, -5), hour: 99, message_count: 50 },
      { day: hoje, hour: horaAlvo, message_count: 700 },
    ] as unknown as HourlyBucket[];

    const { data } = buildDemandSeries(buckets, AGORA);
    const prevista = data.find((p) => p.isPrediction && p.time.startsWith(String(horaAlvo).padStart(2, '0')));
    // 7 em texto entra como número; o resto é descartado; hoje (700) não entra na base.
    expect(prevista?.predicted).toBe(1); // round(7 / 7)
    expect(prevista?.upper).toBe(7);
    expect(prevista?.lower).toBe(0);
    for (const ponto of data) {
      expect(Number.isFinite(ponto.predicted)).toBe(true);
      expect(Number.isFinite(ponto.lower)).toBe(true);
      expect(Number.isFinite(ponto.upper)).toBe(true);
    }
  });
});
