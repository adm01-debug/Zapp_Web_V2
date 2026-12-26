import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { EntradaDeepLinkZapp } from '@/components/system/EntradaDeepLinkZapp';
import { consumirBroadcastPendente, limparBroadcastPendente } from '@/lib/broadcastPendente';
import { openContactChat } from '@/lib/openContactChat';
import { buscarRascunhoDoLink } from '@/lib/rascunhoDeepLink';

/**
 * Consumo do link externo (Promo Finance → Zapp).
 *
 * Caso que este teste protege: o link precisa (1) abrir a conversa do contato
 * certo com o texto pronto, (2) abrir o broadcast quando traz grupos e (3) sair
 * da URL: se ficar, F5 e o botão voltar reaplicam a mensagem já usada.
 */

const GRUPO = '11111111-1111-4111-8111-111111111111';
const CONTATO = 'contato-1';

let linhas: Array<{ id: string; phone: string | null }> = [];

vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.ilike = () => chain;
  chain.limit = () => Promise.resolve({ data: linhas, error: null });
  return { supabase: { from: () => chain } };
});

vi.mock('@/lib/rascunhoDeepLink', () => ({ buscarRascunhoDoLink: vi.fn() }));

vi.mock('@/lib/openContactChat', () => ({ openContactChat: vi.fn() }));

vi.mock('@/lib/logger', () => ({
  log: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

const toastErro = vi.fn();
vi.mock('sonner', () => ({ toast: { error: (...a: unknown[]) => toastErro(...a), info: vi.fn() } }));

function irPara(search: string) {
  window.history.replaceState({}, '', `/${search}`);
}

describe('EntradaDeepLinkZapp', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    linhas = [];
    limparBroadcastPendente();
    toastErro.mockClear();
    irPara('');
  });

  it('abre a conversa do contato do link com o texto pronto', async () => {
    linhas = [{ id: CONTATO, phone: '5564999991234' }];
    irPara('?view=inbox&telefone=(64)%2099999-1234&texto=Segue%20a%20cobran%C3%A7a&origem=finance');

    const onNavigate = vi.fn();
    render(<EntradaDeepLinkZapp onNavigate={onNavigate} />);

    await waitFor(() =>
      expect(openContactChat).toHaveBeenCalledWith(CONTATO, { rascunho: 'Segue a cobrança' }),
    );
    expect(window.location.search).not.toContain('telefone');
    expect(window.location.search).not.toContain('texto');
    expect(window.location.search).toContain('view=inbox');
  });

  it('não abre nada quando o telefone não é de nenhum contato', async () => {
    irPara('?view=inbox&telefone=64999991234&texto=oi');
    const onNavigate = vi.fn();
    render(<EntradaDeepLinkZapp onNavigate={onNavigate} />);

    await waitFor(() => expect(window.location.search).not.toContain('telefone'));
    expect(openContactChat).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  // Caso que este teste protege: contato nao encontrado falhava em silencio (so
  // um log) e quem clicou no link achava que a mensagem estava no compositor.
  it('avisa na tela quando o telefone do link nao e de nenhum contato', async () => {
    irPara('?view=inbox&telefone=64999991234&texto=oi&origem=finance');
    render(<EntradaDeepLinkZapp onNavigate={vi.fn()} />);

    await waitFor(() => expect(toastErro).toHaveBeenCalled());
    expect(toastErro.mock.calls[0][0]).toContain('Nenhum contato');
  });

  it('leva os grupos do link para o broadcast', async () => {
    irPara(`?view=groups&grupos=${GRUPO}&texto=Aviso%20geral&origem=loggi&ref=COT-42`);
    const onNavigate = vi.fn();
    render(<EntradaDeepLinkZapp onNavigate={onNavigate} />);

    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith('groups'));
    expect(consumirBroadcastPendente()).toEqual({ grupos: [GRUPO], texto: 'Aviso geral', meta: { origem: 'loggi', ref: 'COT-42' } });
  });

  // Caso que este teste protege: o emissor manda `draft_url` e espera que o texto
  // chegue no compositor, sem o conteudo passar pela URL.
  it('busca o rascunho em draft_url quando o texto nao vem na URL', async () => {
    linhas = [{ id: CONTATO, phone: '5564999991234' }];
    vi.mocked(buscarRascunhoDoLink).mockResolvedValue('Ola Joaquim, sua cobranca vence amanha');
    const rascunho = 'https://finance.example/api/rascunho/42';
    irPara(`?view=inbox&telefone=64999991234&draft_url=${encodeURIComponent(rascunho)}&origem=finance&ref=42`);
    render(<EntradaDeepLinkZapp onNavigate={vi.fn()} />);

    await waitFor(() =>
      expect(openContactChat).toHaveBeenCalledWith(CONTATO, {
        rascunho: 'Ola Joaquim, sua cobranca vence amanha',
      }),
    );
    expect(buscarRascunhoDoLink).toHaveBeenCalledWith(rascunho, 'finance', '42');
    expect(window.location.search).not.toContain('draft_url');
  });

  it('nao busca o rascunho quando o texto ja veio na URL', async () => {
    linhas = [{ id: CONTATO, phone: '5564999991234' }];
    irPara(`?view=inbox&telefone=64999991234&texto=oi&draft_url=${encodeURIComponent('https://finance.example/api/r/1')}`);
    render(<EntradaDeepLinkZapp onNavigate={vi.fn()} />);

    await waitFor(() => expect(openContactChat).toHaveBeenCalledWith(CONTATO, { rascunho: 'oi' }));
    expect(buscarRascunhoDoLink).not.toHaveBeenCalled();
  });

  it('abre a conversa vazia, sem erro na tela, quando o rascunho falha', async () => {
    linhas = [{ id: CONTATO, phone: '5564999991234' }];
    vi.mocked(buscarRascunhoDoLink).mockResolvedValue(null);
    irPara(`?view=inbox&telefone=64999991234&draft_url=${encodeURIComponent('https://finance.example/api/r/1')}`);
    render(<EntradaDeepLinkZapp onNavigate={vi.fn()} />);

    await waitFor(() => expect(openContactChat).toHaveBeenCalledWith(CONTATO, { rascunho: null }));
    expect(toastErro).not.toHaveBeenCalled();
  });

  it('leva o rascunho buscado para o broadcast dos grupos', async () => {
    vi.mocked(buscarRascunhoDoLink).mockResolvedValue('Aviso do rascunho');
    irPara(`?view=groups&grupos=${GRUPO}&draft_url=${encodeURIComponent('https://finance.example/api/r/2')}&origem=loggi`);
    const onNavigate = vi.fn();
    render(<EntradaDeepLinkZapp onNavigate={onNavigate} />);

    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith('groups'));
    expect(consumirBroadcastPendente()).toEqual({
      grupos: [GRUPO],
      texto: 'Aviso do rascunho',
      meta: { origem: 'loggi', ref: null },
    });
  });

  it('ignora link sem destinatário', async () => {
    irPara('?view=inbox');
    const onNavigate = vi.fn();
    render(<EntradaDeepLinkZapp onNavigate={onNavigate} />);

    await Promise.resolve();
    expect(openContactChat).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
  });
});
