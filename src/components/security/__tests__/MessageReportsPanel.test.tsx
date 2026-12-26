import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

const h = vi.hoisted(() => ({
  lista: { data: [] as unknown[], error: null as unknown, count: 0 },
  atualizacao: { data: [{ id: 'r1' }] as unknown[], error: null as unknown },
  update: vi.fn(),
  eq: vi.fn(),
  abrir: vi.fn(),
  sucesso: vi.fn(),
  erro: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      let escrita = false;
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'order', 'limit', 'in']) q[m] = () => q;
      q.eq = (coluna: string, valor: unknown) => {
        h.eq(coluna, valor);
        return q;
      };
      q.update = (valores: unknown) => {
        escrita = true;
        h.update(valores);
        return q;
      };
      q.then = (ok: (v: unknown) => unknown) => {
        if (tabela === 'profiles') {
          return Promise.resolve({ data: [{ user_id: 'u1', name: 'Ana' }], error: null }).then(ok);
        }
        return Promise.resolve(escrita ? h.atualizacao : h.lista).then(ok);
      };
      return q;
    },
  },
}));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: { id: 'sup-1' } }) }));
vi.mock('@/lib/openContactChat', () => ({ openContactChat: h.abrir }));
vi.mock('sonner', () => ({ toast: { success: h.sucesso, error: h.erro } }));

import { MessageReportsPanel } from '../MessageReportsPanel';

const DENUNCIA = {
  id: 'r1',
  reporter_id: 'u1',
  reason: 'improprio',
  note: 'ofendeu o atendente',
  status: 'open',
  created_at: '2026-12-20T12:00:00Z',
  resolved_by: null,
  resolved_at: null,
  messages: {
    content: 'texto denunciado',
    caption: null,
    message_type: 'text',
    contact_id: 'c1',
    contacts: { name: 'Maria' },
  },
};

const montar = (
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) =>
  render(
    <QueryClientProvider client={client}>
      <MessageReportsPanel />
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.lista = { data: [DENUNCIA], error: null, count: 1 };
  h.atualizacao = { data: [{ id: 'r1' }], error: null };
});

describe('MessageReportsPanel', () => {
  it('lista motivo, observação, denunciante e trecho, e abre a conversa', async () => {
    montar();
    expect(await screen.findByText('texto denunciado')).toBeInTheDocument();
    expect(screen.getByText('Conteúdo impróprio')).toBeInTheDocument();
    expect(screen.getByText('Observação: ofendeu o atendente')).toBeInTheDocument();
    expect(screen.getByText(/Denunciada por Ana/)).toBeInTheDocument();
    expect(h.eq).toHaveBeenCalledWith('status', 'open');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir conversa com Maria' }));
    expect(h.abrir).toHaveBeenCalledWith('c1');
  });

  it('filtra por status', async () => {
    montar();
    await screen.findByText('texto denunciado');
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Descartadas' }));
    await waitFor(() => expect(h.eq).toHaveBeenCalledWith('status', 'dismissed'));
  });

  it.each([
    ['Resolver', 'resolved', 'Denúncia resolvida'],
    ['Descartar', 'dismissed', 'Denúncia descartada'],
  ])('%s só grava depois da confirmação', async (botao, status, aviso) => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: botao }));
    expect(h.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(h.sucesso).toHaveBeenCalledWith(aviso));
    expect(h.update).toHaveBeenCalledWith({
      status,
      resolved_by: 'sup-1',
      resolved_at: expect.any(String),
    });
    expect(h.eq).toHaveBeenCalledWith('id', 'r1');
  });

  it('UPDATE que afeta 0 linhas (RLS) vira erro visível', async () => {
    h.atualizacao = { data: [], error: null };
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Resolver' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(h.erro).toHaveBeenCalledWith(expect.stringContaining('Denúncia não atualizada')),
    );
    expect(h.sucesso).not.toHaveBeenCalled();
  });

  it('clique repetido em Confirmar grava uma vez só', async () => {
    montar();
    fireEvent.click(await screen.findByRole('button', { name: 'Resolver' }));
    const confirmar = screen.getByRole('button', { name: 'Confirmar' });
    fireEvent.click(confirmar);
    fireEvent.click(confirmar);
    await waitFor(() => expect(h.sucesso).toHaveBeenCalledTimes(1));
    expect(h.update).toHaveBeenCalledTimes(1);
    expect(h.erro).not.toHaveBeenCalled();
  });

  it('localização aparece como rótulo, não como o JSON das coordenadas', async () => {
    const messages = { ...DENUNCIA.messages, content: '{"latitude":1}', message_type: 'location' };
    h.lista = { data: [{ ...DENUNCIA, messages }], error: null, count: 1 };
    montar();
    expect(await screen.findByText('[Localização]')).toBeInTheDocument();
  });

  it('mostra o estado vazio', async () => {
    h.lista = { data: [], error: null, count: 0 };
    montar();
    expect(await screen.findByText('Nenhuma denúncia aberta')).toBeInTheDocument();
  });

  it('mostra o erro de carregamento com nova tentativa', async () => {
    h.lista = { data: null as unknown as unknown[], error: { message: 'falhou' }, count: 0 };
    montar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar');
    h.lista = { data: [DENUNCIA], error: null, count: 1 };
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('texto denunciado')).toBeInTheDocument();
  });

  it('rebusca ao voltar para a aba, apesar do cache longo do app', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 300_000, refetchOnMount: false } },
    });
    h.lista = { data: [], error: null, count: 0 };
    const primeira = montar(client);
    await screen.findByText('Nenhuma denúncia aberta');
    primeira.unmount();
    h.lista = { data: [DENUNCIA], error: null, count: 1 };
    montar(client);
    expect(await screen.findByText('texto denunciado')).toBeInTheDocument();
  });

  it('sem rede não afirma que a fila está vazia', () => {
    onlineManager.setOnline(false);
    try {
      montar();
      expect(screen.getByLabelText('Carregando denúncias')).toBeInTheDocument();
      expect(screen.queryByText('Nenhuma denúncia aberta')).not.toBeInTheDocument();
    } finally {
      onlineManager.setOnline(true);
    }
  });
});
