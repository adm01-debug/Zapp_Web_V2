import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ estado: vi.fn() }));

vi.mock('@/hooks/analytics/useSentimentSummary', () => ({
  useSentimentSummary: (days: number) => h.estado(days),
}));

import { SentimentSummaryCard } from '../SentimentSummaryCard';

const BASE = {
  periodoDias: 7,
  inicio: '2026-11-30T03:00:00+00:00',
  fim: '2026-12-06T12:00:00+00:00',
  total: 10,
  positivos: 6,
  neutros: 3,
  negativos: 1,
  media: 72,
  transcricoes: 4,
  anterior: { total: 8, positivos: 2, neutros: 3, negativos: 3, media: 50, transcricoes: 2 },
};

function estado(over: Record<string, unknown> = {}) {
  return { data: BASE, loading: false, error: null, isError: false, dias: 7, refetch: vi.fn(), ...over };
}

beforeEach(() => {
  h.estado.mockReset();
  h.estado.mockReturnValue(estado());
});

describe('SentimentSummaryCard', () => {
  it('mostra total, média, distribuição e transcrições do período', () => {
    render(<SentimentSummaryCard days={7} />);

    expect(screen.getByTestId('resumo-sentimento-total')).toHaveTextContent('10');
    expect(screen.getByTestId('resumo-sentimento-media')).toHaveTextContent('72%');
    expect(screen.getByTestId('resumo-sentimento-transcricoes')).toHaveTextContent('4');
    expect(screen.getByTestId('resumo-sentimento-distribuicao')).toHaveTextContent('6 pos.');
    expect(screen.getByTestId('resumo-sentimento-distribuicao')).toHaveTextContent('1 neg.');
  });

  it('compara com o período anterior em porcentagem', () => {
    render(<SentimentSummaryCard days={7} />);

    // 10 análises contra 8 do bloco anterior = +25%.
    expect(screen.getByTestId('resumo-sentimento-dados')).toHaveTextContent('+25%');
    // 4 transcrições contra 2 = +100%.
    expect(screen.getByTestId('resumo-sentimento-dados')).toHaveTextContent('+100%');
    expect(screen.getByTestId('resumo-sentimento-dados')).toHaveTextContent('anterior: 50%');
  });

  it('sem período anterior não inventa variação', () => {
    h.estado.mockReturnValue(estado({ data: { ...BASE, anterior: null } }));

    render(<SentimentSummaryCard days={7} />);

    expect(screen.getByTestId('resumo-sentimento-dados')).toHaveTextContent('sem base anterior');
    expect(screen.getByTestId('resumo-sentimento-dados')).not.toHaveTextContent('%vs. anterior');
  });

  it('média ausente mostra traço, não 0%', () => {
    h.estado.mockReturnValue(estado({ data: { ...BASE, media: null } }));

    render(<SentimentSummaryCard days={7} />);

    expect(screen.getByTestId('resumo-sentimento-media')).toHaveTextContent('—');
  });

  it('carregando mostra esqueleto', () => {
    h.estado.mockReturnValue(estado({ data: null, loading: true }));

    render(<SentimentSummaryCard days={7} />);

    expect(screen.getByTestId('resumo-sentimento-carregando')).toBeInTheDocument();
    expect(screen.queryByTestId('resumo-sentimento-dados')).toBeNull();
  });

  it('erro aparece como alerta com a mensagem da RPC', () => {
    h.estado.mockReturnValue(estado({ data: null, isError: true, error: new Error('permission denied') }));

    render(<SentimentSummaryCard days={7} />);

    const alerta = screen.getByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível calcular o resumo do período.');
    expect(alerta).toHaveTextContent('permission denied');
  });

  it('período sem análise mostra vazio, não zeros', () => {
    h.estado.mockReturnValue(estado({ data: { ...BASE, total: 0 } }));

    render(<SentimentSummaryCard days={7} />);

    expect(screen.getByTestId('resumo-sentimento-vazio')).toBeInTheDocument();
    expect(screen.queryByTestId('resumo-sentimento-dados')).toBeNull();
  });

  it('repassa a janela em dias para o hook', () => {
    render(<SentimentSummaryCard days={30} />);

    expect(h.estado).toHaveBeenCalledWith(30);
  });
});
