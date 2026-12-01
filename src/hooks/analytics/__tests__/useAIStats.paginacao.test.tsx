import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * DASH-033 — o widget de IA (`useAIStats`) lia `conversation_analyses` sem `range`: o
 * PostgREST corta em 1000 linhas e o total, a média e as tendências travavam nesse teto.
 * O stub abaixo devolve no máximo 1000 linhas por chamada (como o PostgREST) e só
 * entrega o restante a quem pede a próxima página com `.range()`.
 */
type Row = Record<string, unknown>;

const h = vi.hoisted(() => ({
  analises: [] as Row[],
  /** Índice da chamada a `from('conversation_analyses')` que deve falhar (ou null). */
  falhaNaChamada: null as number | null,
  chamadas: 0,
  ranges: [] as Array<{ from: number; to: number }>,
  ordens: [] as string[][],
}));

vi.mock('@/integrations/supabase/client', () => {
  const builder = (table: string) => {
    const indice = table === 'conversation_analyses' ? h.chamadas++ : -1;
    const filtros: Array<{ op: 'gte' | 'lt'; val: string }> = [];
    const ordem: string[] = [];
    let faixa: { from: number; to: number } | null = null;
    let contagem = false;

    const resultado = () => {
      if (table !== 'conversation_analyses') return { data: contagem ? null : [], count: 0, error: null };
      if (indice === h.falhaNaChamada) return { data: null, error: { message: 'timeout' } };
      const linhas = h.analises.filter((r) =>
        filtros.every((f) => (f.op === 'gte' ? String(r.created_at) >= f.val : String(r.created_at) < f.val)),
      );
      // Teto do PostgREST: sem range, só a 1ª página.
      const pagina = faixa ? linhas.slice(faixa.from, faixa.to + 1) : linhas.slice(0, 1000);
      return { data: pagina.slice(0, 1000), error: null };
    };

    const b: Record<string, unknown> = {
      select: (_c: unknown, opts?: { count?: string }) => { if (opts?.count) contagem = true; return b; },
      eq: () => b,
      not: () => b,
      limit: () => b,
      gte: (_c: string, val: string) => { filtros.push({ op: 'gte', val }); return b; },
      lt: (_c: string, val: string) => { filtros.push({ op: 'lt', val }); return b; },
      order: (col: string) => { ordem.push(col); return b; },
      range: (from: number, to: number) => {
        faixa = { from, to };
        if (table === 'conversation_analyses') { h.ranges.push({ from, to }); h.ordens.push([...ordem]); }
        return b;
      },
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(resultado()).then(resolve),
    };
    return b;
  };
  // DASH-073: alertas vêm da RPC dashboard_sentiment_alerts (fora do escopo deste teste).
  return {
    supabase: {
      from: (table: string) => builder(table),
      rpc: () => Promise.resolve({ data: [], error: null }),
    },
  };
});

import { useAIStats } from '@/hooks/analytics/useAIStats';

function analises(qtd: number, prefixo: string, diasAtras: number): Row[] {
  const quando = new Date();
  quando.setDate(quando.getDate() - diasAtras);
  return Array.from({ length: qtd }, (_, i) => ({
    id: `${prefixo}-${String(i).padStart(5, '0')}`,
    sentiment: i % 2 === 0 ? 'positivo' : 'negativo',
    sentiment_score: 50,
    created_at: quando.toISOString(),
  }));
}

function renderStats() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } } });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useAIStats(7), { wrapper: Wrapper });
}

describe('useAIStats — leitura paginada das análises (DASH-033)', () => {
  beforeEach(() => {
    h.analises = [];
    h.falhaNaChamada = null;
    h.chamadas = 0;
    h.ranges = [];
    h.ordens = [];
  });

  it('com 1.300 análises no período o total é 1.300, não o teto de 1.000', async () => {
    h.analises = [...analises(1300, 'atual', 1), ...analises(10, 'anterior', 9)];

    const { result } = renderStats();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.totalAnalyses).toBe(1300);
    expect(result.current.data?.positiveSentiment).toBe(650);
    expect(result.current.data?.negativeSentiment).toBe(650);
    expect(result.current.data?.trends.analyses.change).toBe(1290);
    // Janela atual em 2 páginas; anterior em 1.
    expect(h.ranges).toEqual([{ from: 0, to: 999 }, { from: 1000, to: 1999 }, { from: 0, to: 999 }]);
    // Ordem determinística com desempate por id (nenhuma linha repete ou some entre páginas).
    expect(h.ordens.every((o) => o.join(',') === 'created_at,id')).toBe(true);
  });

  it('a janela anterior também é lida por inteiro (tendência sobre o total real)', async () => {
    h.analises = [...analises(5, 'atual', 1), ...analises(1200, 'anterior', 9)];

    const { result } = renderStats();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.trends.analyses).toMatchObject({ direction: 'down', change: -1195 });
  });

  it('erro na 2ª página vira erro da consulta, não um total parcial', async () => {
    h.analises = analises(1300, 'atual', 1);
    h.falhaNaChamada = 1;

    const { result } = renderStats();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});
