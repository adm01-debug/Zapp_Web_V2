import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

/**
 * X103/X108 — "Público dia a dia" no painel de detalhes do segmento.
 *
 * A contagem existia só no instante do clique: sem série não havia como saber que o
 * público de um segmento tinha caído desde a última campanha. O bloco mostra a série
 * gravada pela rotina diária e a variação da janela — sem inventar número quando há
 * um ponto só.
 */

const mocks = vi.hoisted(() => ({
  estado: {
    data: null as unknown,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  },
}));

vi.mock('@/hooks/integrations/useTalkXSegmentCountHistory', () => ({
  useSegmentCountTrend: () => mocks.estado,
}));

import { SegmentCountTrendBlock } from '../segments/SegmentCountTrendBlock';

const serie = (points: { counted_on: string; contact_count: number }[], delta: number | null) => ({
  points: points.map((p) => ({ ...p, revision: 1 })),
  first: points[0]?.contact_count ?? null,
  last: points[points.length - 1]?.contact_count ?? null,
  delta,
  windowDays: 30,
});

beforeEach(() => {
  cleanup();
  mocks.estado.data = null;
  mocks.estado.isLoading = false;
  mocks.estado.isError = false;
  mocks.estado.refetch.mockClear();
});

describe('X103 — dia a dia do público', () => {
  it('mostra esqueleto enquanto carrega', () => {
    mocks.estado.isLoading = true;
    render(<SegmentCountTrendBlock segmentId="seg-1" />);
    expect(screen.getByLabelText('Carregando histórico de público')).toBeTruthy();
  });

  it('falha de leitura mostra "Tentar de novo" e refaz a consulta', () => {
    mocks.estado.isError = true;
    render(<SegmentCountTrendBlock segmentId="seg-1" />);
    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(mocks.estado.refetch).toHaveBeenCalledTimes(1);
  });

  it('série vazia explica que a rotina diária ainda não mediu', () => {
    render(<SegmentCountTrendBlock segmentId="seg-1" />);
    expect(screen.getByText(/a rotina diária ainda não mediu este segmento/i)).toBeTruthy();
  });

  it('com queda, mostra a variação negativa e o número de hoje', () => {
    mocks.estado.data = serie([
      { counted_on: '2026-12-01', contact_count: 120 },
      { counted_on: '2026-12-02', contact_count: 80 },
      { counted_on: '2026-12-03', contact_count: 60 },
    ], -60);
    render(<SegmentCountTrendBlock segmentId="seg-1" />);
    expect(screen.getByRole('img', { name: /Público dos últimos 3 dias/ })).toBeTruthy();
    expect(screen.getByText(/60 contatos hoje/)).toBeTruthy();
    expect(screen.getByText(/−60 em 30 dias/)).toBeTruthy();
  });

  it('com um ponto só, não inventa variação', () => {
    mocks.estado.data = { points: [{ counted_on: '2026-12-03', contact_count: 42, revision: 1 }], first: 42, last: 42, delta: 0, windowDays: 30 };
    render(<SegmentCountTrendBlock segmentId="seg-1" />);
    expect(screen.getByText(/42 contatos hoje/)).toBeTruthy();
    expect(screen.getByText(/a variação aparece a partir da segunda medição/)).toBeTruthy();
    expect(screen.queryByText(/em 30 dias/)).toBeNull();
  });
});
