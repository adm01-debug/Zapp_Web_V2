import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { EntradaDeepLinkZapp } from '@/components/system/EntradaDeepLinkZapp';
import { consumirBroadcastPendente, limparBroadcastPendente } from '@/lib/broadcastPendente';
import { openContactChat } from '@/lib/openContactChat';
import { buscarRascunhoDoLink, buscarRascunhoDoZappComResultado } from '@/lib/rascunhoDeepLink';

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

vi.mock('@/lib/rascunhoDeepLink', () => ({
  buscarRascunhoDoLink: vi.fn(),
  buscarRascunhoDoZappComResultado: vi.fn(),
}));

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

  // E339 / #4086: link emitido pelo próprio Zapp (`?draft=<32 hex>`). O texto sai
  // pela edge com a sessão de quem clicou, nunca pela URL.
  describe('rascunho por referência do Zapp', () => {
    const REF = '0123456789abcdef0123456789abcdef';
    const URL_ZAPP = `https://zapp.example/?view=inbox&telefone=64999991234&draft=${REF}`;

    it('busca pela referência na edge do Zapp, não pela URL externa', async () => {
      linhas = [{ id: CONTATO, phone: '5564999991234' }];
      vi.mocked(buscarRascunhoDoZappComResultado).mockResolvedValue({ estado: 'ok', texto: 'Mensagem da referência' });
      irPara(`?view=inbox&telefone=64999991234&draft_url=${encodeURIComponent(URL_ZAPP)}&origem=finance&ref=42`);
      render(<EntradaDeepLinkZapp onNavigate={vi.fn()} />);

      await waitFor(() =>
        expect(openContactChat).toHaveBeenCalledWith(CONTATO, { rascunho: 'Mensagem da referência' }),
      );
      expect(buscarRascunhoDoZappComResultado).toHaveBeenCalledWith(URL_ZAPP);
      expect(buscarRascunhoDoLink).not.toHaveBeenCalled();
      expect(window.location.search).not.toContain('draft');
      expect(window.location.search).not.toContain(REF);
      expect(window.location.search).not.toContain('draft_url');
      expect(toastErro).not.toHaveBeenCalled();
    });

    it('referência inválida, vencida, consumida ou de outro usuário abre a conversa vazia com a mesma recusa genérica', async () => {
      linhas = [{ id: CONTATO, phone: '5564999991234' }];
      vi.mocked(buscarRascunhoDoZappComResultado).mockResolvedValue({ estado: 'recusado', motivo: 'indisponivel' });
      irPara(`?view=inbox&telefone=64999991234&draft_url=${encodeURIComponent(URL_ZAPP)}&origem=finance`);
      render(<EntradaDeepLinkZapp onNavigate={vi.fn()} />);

      await waitFor(() => expect(openContactChat).toHaveBeenCalledWith(CONTATO, { rascunho: null }));
      await waitFor(() => expect(toastErro).toHaveBeenCalledTimes(1));
      const [titulo, opcoes] = toastErro.mock.calls[0] as [string, { description?: string }];
      expect(titulo).toBe('Não foi possível abrir o rascunho do link');
      // A mesma mensagem para os três motivos: não revela qual deles recusou.
      expect(opcoes.description).toBe(
        'O rascunho veio de finance e não está mais disponível. A conversa abriu sem o texto.',
      );
      expect(`${titulo} ${opcoes.description}`.toLowerCase()).not.toMatch(/vencid|outro usu|consumid|inexistente/);
    });

    it('falha de rede avisa e orienta tentar de novo, sem abrir a conversa com texto parcial', async () => {
      linhas = [{ id: CONTATO, phone: '5564999991234' }];
      vi.mocked(buscarRascunhoDoZappComResultado).mockResolvedValue({ estado: 'falha', motivo: 'rede' });
      irPara(`?view=inbox&telefone=64999991234&draft_url=${encodeURIComponent(URL_ZAPP)}&origem=finance`);
      render(<EntradaDeepLinkZapp onNavigate={vi.fn()} />);

      await waitFor(() => expect(openContactChat).toHaveBeenCalledWith(CONTATO, { rascunho: null }));
      await waitFor(() => expect(toastErro).toHaveBeenCalledTimes(1));
      const [titulo, opcoes] = toastErro.mock.calls[0] as [string, { description?: string }];
      expect(titulo).toBe('Não foi possível buscar o rascunho do link agora');
      expect(opcoes.description).toMatch(/tente de novo/);
    });

    it('leva o rascunho da referência para o broadcast dos grupos', async () => {
      vi.mocked(buscarRascunhoDoZappComResultado).mockResolvedValue({ estado: 'ok', texto: 'Aviso por referência' });
      irPara(`?view=groups&grupos=${GRUPO}&draft_url=${encodeURIComponent(URL_ZAPP)}&origem=zapp`);
      const onNavigate = vi.fn();
      render(<EntradaDeepLinkZapp onNavigate={onNavigate} />);

      await waitFor(() => expect(onNavigate).toHaveBeenCalledWith('groups'));
      expect(consumirBroadcastPendente()).toEqual({
        grupos: [GRUPO],
        texto: 'Aviso por referência',
        meta: { origem: 'zapp', ref: null },
      });
    });
  });
});
