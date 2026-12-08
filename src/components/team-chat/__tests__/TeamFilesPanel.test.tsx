import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({
  estado: {
    items: [] as unknown[],
    isLoading: false,
    isError: false,
    error: null as unknown,
    hasMore: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
  },
  filtros: [] as { search?: string | null; kind?: string | null }[],
}));

vi.mock('@/hooks/team-chat/useTeamFiles', () => ({
  useTeamFiles: (filtros: { search?: string | null; kind?: string | null }) => {
    h.filtros.push(filtros);
    return h.estado;
  },
}));

vi.mock('@/hooks/storage/useResolvedStorageUrl', () => ({
  useResolvedStorageUrl: () => ({ url: 'https://cdn.test/arquivo.png', isLoading: false, error: null, refresh: vi.fn() }),
}));

import { TeamFilesPanel } from '../TeamFilesPanel';

const arquivo = {
  id: 'f1',
  conversationId: 'c1',
  senderId: 'u1',
  senderName: 'Ana',
  name: 'briefing.pdf',
  mediaType: 'document',
  kind: 'document' as const,
  createdAt: '2026-03-04T12:00:00.000Z',
  source: 'supabase://media/briefing.pdf',
};

beforeEach(() => {
  h.estado = {
    items: [], isLoading: false, isError: false, error: null,
    hasMore: false, isFetchingNextPage: false, fetchNextPage: vi.fn(), refetch: vi.fn(),
  };
  h.filtros = [];
});

afterEach(() => { vi.useRealTimers(); });

describe('TeamFilesPanel', () => {
  it('avisa quando a conversa não tem arquivo', () => {
    render(<TeamFilesPanel />);
    expect(screen.getByText('Nenhum arquivo foi enviado nesta conversa')).toBeInTheDocument();
  });

  it('lista o arquivo com remetente, tipo e link assinado', () => {
    h.estado = { ...h.estado, items: [arquivo] };
    render(<TeamFilesPanel />);
    const link = screen.getByRole('link', { name: 'briefing.pdf' });
    expect(link).toHaveAttribute('href', 'https://cdn.test/arquivo.png');
    expect(screen.getByText(/Ana ·/)).toBeInTheDocument();
    expect(screen.getByLabelText('Baixar briefing.pdf')).toBeInTheDocument();
  });

  it('mostra erro com tentar novamente', () => {
    h.estado = { ...h.estado, isError: true };
    render(<TeamFilesPanel />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Tentar novamente'));
    expect(h.estado.refetch).toHaveBeenCalledTimes(1);
  });

  it('filtra por tipo ao apertar o chip', () => {
    render(<TeamFilesPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Imagens' }));
    expect(h.filtros[h.filtros.length - 1].kind).toBe('image');
  });

  it('pede a próxima página quando há mais arquivos', () => {
    h.estado = { ...h.estado, items: [arquivo], hasMore: true };
    render(<TeamFilesPanel />);
    fireEvent.click(screen.getByText('Carregar mais arquivos'));
    expect(h.estado.fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it('espera a digitação terminar antes de consultar', () => {
    vi.useFakeTimers();
    render(<TeamFilesPanel />);
    const campo = screen.getByLabelText('Buscar arquivo pelo nome');
    fireEvent.change(campo, { target: { value: 'brief' } });
    expect(h.filtros[h.filtros.length - 1].search).toBe('');
    act(() => { vi.advanceTimersByTime(350); });
    expect(h.filtros[h.filtros.length - 1].search).toBe('brief');
  });
});
