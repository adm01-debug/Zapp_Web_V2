import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

/**
 * Painel "Base completa" (visão Analytics de Contatos).
 *
 * O que este arquivo prova: a tela mostra os números do SERVIDOR (total da base,
 * empresas, novos de 30 dias e crescimento), o interruptor de legados troca o recorte
 * pedido à RPC, e falha de leitura aparece como falha — nunca como base vazia.
 */

const mocks = vi.hoisted(() => ({
  chamadas: [] as boolean[],
  estado: {
    series: null as unknown,
    loading: true,
    isError: false,
    erro: null as string | null,
    refetch: vi.fn(),
    isRefetching: false,
  },
}));

vi.mock('@/hooks/contacts/useContactsStatsSeries', () => ({
  useContactsStatsSeries: (incluirLegado: boolean) => {
    mocks.chamadas.push(incluirLegado);
    return mocks.estado;
  },
}));

import { ContactBaseSeriesPanel } from '../ContactBaseSeriesPanel';

/** Resposta real de produção em 06/12/2026 (sem legados). */
const PRODUCAO = {
  empresasDistintas: 1,
  novosPorBloco30d: [0, 0, 186, 490, 187, 94, 175],
  totalAcumulado12s: [2125, 2504, 2509, 2511, 2515, 2515, 2703, 2728, 2728, 3404, 3684, 3860],
  empresasAcumulado12s: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  fornecedoresPorSemana12: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

beforeEach(() => {
  mocks.chamadas = [];
  mocks.estado = { series: null, loading: true, isError: false, erro: null, refetch: vi.fn(), isRefetching: false };
});

describe('ContactBaseSeriesPanel', () => {
  it('enquanto mede, não mostra número nenhum', () => {
    const { container } = render(<ContactBaseSeriesPanel />);
    expect(container.querySelector('[data-contacts-base="carregando"]')).not.toBeNull();
    expect(screen.getByText(/Medindo a base/)).toBeInTheDocument();
    expect(screen.queryByText('3860')).not.toBeInTheDocument();
  });

  it('falha de leitura aparece como falha, não como base vazia', () => {
    mocks.estado = {
      series: null,
      loading: false,
      isError: true,
      erro: 'Acesso negado. Você não tem permissão para executar esta ação.',
      refetch: vi.fn(),
      isRefetching: false,
    };
    const { container } = render(<ContactBaseSeriesPanel />);
    expect(container.querySelector('[data-contacts-base="falha"]')).not.toBeNull();
    expect(screen.getByText(/Acesso negado/)).toBeInTheDocument();
    expect(screen.queryByText('Contatos na base')).not.toBeInTheDocument();
  });

  it('mostra o total da base, as empresas, os novos de 30 dias e o crescimento', () => {
    mocks.estado = { series: PRODUCAO, loading: false, isError: false, erro: null, refetch: vi.fn(), isRefetching: false };
    render(<ContactBaseSeriesPanel />);

    expect(screen.getByText('Contatos na base')).toBeInTheDocument();
    // 3860 aparece duas vezes: no indicador e na barra da semana atual.
    expect(screen.getAllByText('3860').length).toBe(2);
    expect(screen.getByText('1132')).toBeInTheDocument(); // soma dos 7 blocos
    expect(screen.getByText('+1735')).toBeInTheDocument(); // 3860 - 2125
    expect(screen.getByText('últimos 6 dias')).toBeInTheDocument();
    expect(screen.getByText('esta semana')).toBeInTheDocument();
    expect(screen.getByText(/Nenhum fornecedor cadastrado/)).toBeInTheDocument();
  });

  it('o interruptor de legados muda o recorte pedido ao banco', () => {
    mocks.estado = { series: PRODUCAO, loading: false, isError: false, erro: null, refetch: vi.fn(), isRefetching: false };
    render(<ContactBaseSeriesPanel />);

    expect(mocks.chamadas[0]).toBe(false);
    fireEvent.click(screen.getByRole('switch'));
    expect(mocks.chamadas[mocks.chamadas.length - 1]).toBe(true);
  });

  it('série vazia não afirma que a base está vazia', () => {
    mocks.estado = {
      series: { ...PRODUCAO, totalAcumulado12s: [], novosPorBloco30d: [] },
      loading: false,
      isError: false,
      erro: null,
      refetch: vi.fn(),
      isRefetching: false,
    };
    render(<ContactBaseSeriesPanel />);
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.getByText(/Sem histórico de 12 semanas/)).toBeInTheDocument();
  });
});
