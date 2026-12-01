import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { ReactNode } from 'react';
import { format } from 'date-fns';

/**
 * DASH-063 — série NPS no gráfico "Evolução da Satisfação". O ResponsiveContainer não
 * mede nada no jsdom (a <Line> real nunca desenha), então o recharts é trocado por
 * dublês que registram o que o componente pede: dados, séries (dataKey/yAxisId) e eixos.
 * O CardSelect (Radix) vira um <select> nativo para trocar o modo do gráfico.
 */
const h = vi.hoisted(() => ({
  dados: [] as Array<Record<string, unknown>>,
  linhas: [] as Array<{ dataKey?: string; yAxisId?: string }>,
  eixosY: [] as Array<{ yAxisId?: string; domain?: unknown }>,
}));

vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>();
  const vazio = () => null;
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    LineChart: ({ children, data }: { children: ReactNode; data: Array<Record<string, unknown>> }) => {
      h.dados = data;
      return <svg>{children}</svg>;
    },
    CartesianGrid: vazio,
    XAxis: vazio,
    Tooltip: vazio,
    YAxis: (p: { yAxisId?: string; domain?: unknown }) => { h.eixosY.push({ yAxisId: p.yAxisId, domain: p.domain }); return null; },
    Line: (p: { dataKey?: string; yAxisId?: string }) => { h.linhas.push({ dataKey: p.dataKey, yAxisId: p.yAxisId }); return null; },
  };
});

vi.mock('../overview/DashboardCard', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../overview/DashboardCard')>();
  return {
    ...actual,
    CardSelect: ({ value, onValueChange, options, testid }: {
      value: string; onValueChange: (v: string) => void; options: Array<{ value: string; label: string }>; testid?: string;
    }) => (
      <select data-testid={testid} value={value} onChange={(e) => onValueChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    ),
  };
});

const mockBreakdown = vi.fn();
vi.mock('@/hooks/business/useCSAT', () => ({
  useSatisfactionBreakdown: (...args: unknown[]) => mockBreakdown(...args),
}));

const mockUseNPSSurveys = vi.fn();
vi.mock('@/hooks/business/useNPSSurveys', () => ({
  NPS_SURVEY_LIMIT: 500,
  useNPSSurveys: () => mockUseNPSSurveys(),
  useNPSMetrics: () => ({ metrics: null, isLoading: false, error: null }),
}));

import { SatisfactionMetrics } from '../SatisfactionMetrics';

function diaLocal(diasAtras: number, hora = 12) {
  const d = new Date();
  d.setHours(hora, 0, 0, 0);
  d.setDate(d.getDate() - diasAtras);
  return d;
}

/** Timeline de 30 dias (padrão da tela), do mais antigo ao mais novo, como useCSAT monta. */
function timeline(csatHoje: number | null = null) {
  return Array.from({ length: 30 }, (_, i) => {
    const diasAtras = 29 - i;
    return { date: format(diaLocal(diasAtras), 'dd/MM'), csatPercent: diasAtras === 0 ? csatHoje : null, responses: 0 };
  });
}

function montar({ csatHoje = null as number | null, surveys = [] as Array<{ score: number; created_at: string }>, truncado = false } = {}) {
  mockBreakdown.mockReturnValue({
    data: {
      totalResponses: csatHoje === null ? 0 : 1, csatPercent: csatHoje, previousCsatPercent: null, trend: null, trendValue: 0,
      distribution: [], byAgent: [], byQueue: [], timeline: timeline(csatHoje),
    },
    isLoading: false, isError: false, refetch: vi.fn(),
  });
  mockUseNPSSurveys.mockReturnValue({
    surveys: surveys.map((s, i) => ({ id: `s${i}`, contact_id: 'c1', agent_id: null, feedback: null, survey_type: 'manual', ...s })),
    isTruncated: truncado,
  });
  return render(<SatisfactionMetrics />);
}

const hoje = format(new Date(), 'dd/MM');

describe('SatisfactionMetrics — série NPS no gráfico (DASH-063)', () => {
  beforeEach(() => {
    h.dados = [];
    h.linhas = [];
    h.eixosY = [];
  });

  it('modo "CSAT e NPS": desenha a série NPS no eixo próprio (−100 a 100) com o valor do dia', () => {
    montar({
      csatHoje: 80,
      surveys: [
        { score: 10, created_at: diaLocal(0, 9).toISOString() },
        { score: 9, created_at: diaLocal(0, 10).toISOString() },
        { score: 3, created_at: diaLocal(0, 11).toISOString() },
      ],
    });

    expect(h.linhas).toContainEqual({ dataKey: 'NPS', yAxisId: 'nps' });
    expect(h.linhas).toContainEqual({ dataKey: 'CSAT', yAxisId: 'csat' });
    expect(h.eixosY).toContainEqual({ yAxisId: 'nps', domain: [-100, 100] });
    expect(h.eixosY).toContainEqual({ yAxisId: 'csat', domain: [0, 100] });
    // (2 promotores − 1 detrator) / 3 = 33
    expect(h.dados.find((p) => p.date === hoje)?.NPS).toBe(33);
    expect(screen.getByRole('img', { name: /pontos de CSAT e NPS/ })).toBeTruthy();
  });

  it('modo "Somente CSAT": a série e o eixo de NPS somem', () => {
    montar({ csatHoje: 80, surveys: [{ score: 10, created_at: diaLocal(0).toISOString() }] });
    h.linhas = [];
    h.eixosY = [];

    fireEvent.change(screen.getByTestId('sat-chart-mode'), { target: { value: 'csat' } });

    expect(h.linhas.some((l) => l.dataKey === 'NPS')).toBe(false);
    expect(h.eixosY.some((e) => e.yAxisId === 'nps')).toBe(false);
    expect(h.linhas).toContainEqual({ dataKey: 'CSAT', yAxisId: 'csat' });
    expect(screen.getByRole('img', { name: /pontos de CSAT$/ })).toBeTruthy();
  });

  it('sem respostas NPS: todos os pontos ficam null e, sem CSAT, aparece o estado vazio', () => {
    montar();
    expect(screen.getByText('Ainda não há avaliações de satisfação neste período')).toBeTruthy();
    expect(h.linhas).toHaveLength(0);
  });

  it('só NPS no período: "CSAT e NPS" mostra o gráfico, "Somente CSAT" volta ao estado vazio', () => {
    montar({ surveys: [{ score: 10, created_at: diaLocal(2).toISOString() }] });
    expect(screen.queryByText('Ainda não há avaliações de satisfação neste período')).toBeNull();
    expect(h.dados.filter((p) => p.NPS !== null)).toHaveLength(1);

    fireEvent.change(screen.getByTestId('sat-chart-mode'), { target: { value: 'csat' } });
    expect(screen.getByText('Ainda não há avaliações de satisfação neste período')).toBeTruthy();
  });

  it('resposta fora da janela do período não vira ponto', () => {
    montar({ csatHoje: 80, surveys: [{ score: 10, created_at: diaLocal(45).toISOString() }] });
    expect(h.dados.every((p) => p.NPS === null)).toBe(true);
  });

  it('leitura truncada: o dia da resposta mais antiga carregada fica sem ponto e há aviso', () => {
    // Lista em ordem decrescente (como useNPSSurveys devolve); a última é a mais antiga lida.
    montar({
      csatHoje: 80,
      truncado: true,
      surveys: [
        { score: 10, created_at: diaLocal(0).toISOString() },
        { score: 0, created_at: diaLocal(3, 15).toISOString() },
        { score: 10, created_at: diaLocal(3, 9).toISOString() },
      ],
    });

    expect(h.dados.find((p) => p.date === hoje)?.NPS).toBe(100);
    expect(h.dados.find((p) => p.date === format(diaLocal(3), 'dd/MM'))?.NPS).toBeNull();
    expect(screen.getByTestId('sat-nps-truncado').textContent).toContain('500');
  });

  it('leitura truncada que já cobre o período inteiro: nenhum dia cortado, sem aviso', () => {
    montar({
      csatHoje: 80,
      truncado: true,
      surveys: [
        { score: 10, created_at: diaLocal(0).toISOString() },
        { score: 0, created_at: diaLocal(3).toISOString() },
        { score: 10, created_at: diaLocal(45).toISOString() },
      ],
    });

    expect(h.dados.find((p) => p.date === format(diaLocal(3), 'dd/MM'))?.NPS).toBe(-100);
    expect(screen.queryByTestId('sat-nps-truncado')).toBeNull();
  });
});
