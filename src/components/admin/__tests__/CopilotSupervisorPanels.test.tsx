/**
 * Painéis do supervisor do Copiloto RADAR: fila de pedidos de ajuda (CV-123) e revisão do
 * catálogo de objeções (CV-006/CV-139). Os hooks são dublados; o que se prova é a UI.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const ajuda = vi.hoisted(() => ({
  abertos: [] as unknown[],
  atendidos: [] as unknown[],
  isLoading: false,
  isError: false,
  marcarAtendido: vi.fn(),
  refetch: vi.fn(),
}));
const catalogo = vi.hoisted(() => ({
  entradas: [] as unknown[],
  isLoading: false,
  isError: false,
  revisar: vi.fn(),
  refetch: vi.fn(),
  filtro: '' as string,
}));
const abrirConversa = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/copilot/useCopilotHelpRequests', () => ({
  useHelpRequestQueue: () => ({ ...ajuda, atendendo: false }),
}));
vi.mock('@/hooks/copilot/useObjectionCatalog', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/hooks/copilot/useObjectionCatalog')>();
  return {
    ...original,
    useObjectionCatalog: (filtro: string) => {
      catalogo.filtro = filtro;
      return { ...catalogo, revisando: false };
    },
  };
});
vi.mock('@/lib/openContactChat', () => ({ openContactChat: abrirConversa }));

import { CopilotHelpQueue } from '../CopilotHelpQueue';
import { ObjectionCatalogReview } from '../ObjectionCatalogReview';

afterEach(() => {
  cleanup();
  ajuda.abertos = [];
  ajuda.atendidos = [];
  ajuda.isLoading = false;
  ajuda.isError = false;
  catalogo.entradas = [];
  catalogo.isLoading = false;
  catalogo.isError = false;
  vi.clearAllMocks();
});

const pedido = {
  id: 'h1',
  conversationId: 'c1',
  contactId: 'c1',
  contactName: 'Cliente Alfa',
  sellerName: 'Ana',
  createdAt: new Date(Date.now() - 10 * 60_000).toISOString(),
  resolvedAt: null,
  respostaMin: null,
  etapa: 'negociando',
  temperatura: 72,
};

describe('CopilotHelpQueue', () => {
  it('sem pedidos mostra o estado vazio', () => {
    render(<CopilotHelpQueue />);
    expect(screen.getByText('Nenhum pedido aberto')).toBeInTheDocument();
  });

  it('lista o pedido com o briefing, abre a conversa e marca atendido', () => {
    ajuda.abertos = [pedido];
    render(<CopilotHelpQueue />);

    expect(screen.getByText(/Cliente Alfa/)).toBeInTheDocument();
    expect(screen.getByText(/Etapa: Negociando/)).toBeInTheDocument();
    expect(screen.getByText(/Temperatura 72/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir conversa' }));
    expect(abrirConversa).toHaveBeenCalledWith('c1');
    fireEvent.click(screen.getByRole('button', { name: 'Marcar atendido' }));
    expect(ajuda.marcarAtendido).toHaveBeenCalledWith('h1');
  });

  it('mostra o tempo de resposta dos atendidos', () => {
    ajuda.atendidos = [{ ...pedido, id: 'h2', resolvedAt: new Date().toISOString(), respostaMin: 12 }];
    render(<CopilotHelpQueue />);
    expect(screen.getByText('respondido em 12 min')).toBeInTheDocument();
  });

  it('erro de leitura aparece com opção de tentar de novo', () => {
    ajuda.isError = true;
    render(<CopilotHelpQueue />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(ajuda.refetch).toHaveBeenCalled();
  });
});

describe('ObjectionCatalogReview', () => {
  const entrada = {
    id: 'o1',
    conversation_id: 'c1',
    objection_type: 'preco',
    treatment_text: 'Mostrei o custo por uso',
    submitted_by: 'u1',
    submitterName: 'Ana',
    status: 'pending_review',
    created_at: '2026-12-01T10:00:00Z',
    reviewed_by: null,
    reviewed_at: null,
  };

  it('abre filtrando pendentes e mostra o estado vazio', () => {
    render(<ObjectionCatalogReview />);
    expect(catalogo.filtro).toBe('pending_review');
    expect(screen.getByText('Nenhuma sugestão')).toBeInTheDocument();
  });

  it('aprova e rejeita uma sugestão pendente', () => {
    catalogo.entradas = [entrada];
    render(<ObjectionCatalogReview />);

    expect(screen.getByText('Mostrei o custo por uso')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Aprovar/ }));
    expect(catalogo.revisar).toHaveBeenCalledWith({ id: 'o1', decisao: 'approved' });
    fireEvent.click(screen.getByRole('button', { name: /Rejeitar/ }));
    expect(catalogo.revisar).toHaveBeenCalledWith({ id: 'o1', decisao: 'rejected' });
  });

  it('entrada já revisada não oferece aprovar de novo', () => {
    catalogo.entradas = [{ ...entrada, status: 'approved', reviewed_by: 'sup', reviewed_at: '2026-12-02T10:00:00Z' }];
    render(<ObjectionCatalogReview />);
    expect(screen.queryByRole('button', { name: /Aprovar/ })).toBeNull();
    expect(screen.getByText('Aprovada')).toBeInTheDocument();
  });
});
