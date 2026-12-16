import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

const { searchContacts, openContactChat, criarContatoDoDeepLink, toastMock } = vi.hoisted(() => ({
  searchContacts: vi.fn(),
  openContactChat: vi.fn(),
  criarContatoDoDeepLink: vi.fn(),
  toastMock: { error: vi.fn(), warning: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

vi.mock('@/services/contact.service', () => ({ ContactService: { searchContacts } }));
vi.mock('@/lib/deepLinkContato', () => ({ criarContatoDoDeepLink }));
vi.mock('@/lib/openContactChat', () => ({ openContactChat }));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@/lib/logger', () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

import { useDeepLinkTelefone } from '../useDeepLinkTelefone';

/** Troca a URL da página sem recarregar (igual ao que o navegador faz no deep link). */
function irPara(busca: string) {
  window.history.replaceState(null, '', `/${busca}`);
}

beforeEach(() => {
  searchContacts.mockReset();
  openContactChat.mockReset();
  criarContatoDoDeepLink.mockReset();
  criarContatoDoDeepLink.mockResolvedValue({ ok: true, contactId: 'c-novo', criado: true });
  Object.values(toastMock).forEach((f) => f.mockReset());
  irPara('');
});

afterEach(() => irPara(''));

describe('useDeepLinkTelefone — sem telefone na URL', () => {
  it('não busca nada quando a URL não tem ?telefone=', () => {
    irPara('?view=inbox');
    renderHook(() => useDeepLinkTelefone());
    expect(searchContacts).not.toHaveBeenCalled();
    expect(openContactChat).not.toHaveBeenCalled();
  });
});

describe('useDeepLinkTelefone — número recusado', () => {
  it('avisa e não busca quando o DDD não existe', () => {
    irPara('?view=inbox&telefone=2032654321');
    renderHook(() => useDeepLinkTelefone());
    expect(searchContacts).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalledWith('O DDD do telefone do link não existe.');
  });

  it('tira ?telefone= da URL mesmo quando o número é recusado', () => {
    irPara('?view=inbox&telefone=4321&origem=supply&ref=OC-1');
    renderHook(() => useDeepLinkTelefone());
    const params = new URLSearchParams(window.location.search);
    expect(params.get('telefone')).toBeNull();
    expect(params.get('origem')).toBeNull();
    expect(params.get('ref')).toBeNull();
    expect(params.get('view')).toBe('inbox');
  });
});

describe('useDeepLinkTelefone — contato encontrado', () => {
  it('normaliza o número, acha o contato e abre a conversa', async () => {
    searchContacts.mockResolvedValue({
      data: [{ id: 'c-1', phone: '5511987654321', name: 'Fulano' }],
      error: null,
    });
    irPara('?view=inbox&telefone=%2B55%20(11)%2098765-4321&origem=supply&ref=OC-9');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(openContactChat).toHaveBeenCalledWith('c-1', { rascunho: null }));
    expect(searchContacts).toHaveBeenCalledWith(
      expect.objectContaining({ search_term: '5511987654321' }),
    );
  });

  it('ignora resultado cujo telefone não é exatamente a chave', async () => {
    // ILIKE '%11987654321%' também casa com um contato de outro país/DDD.
    searchContacts.mockResolvedValue({
      data: [{ id: 'c-outro', phone: '35111987654321', name: 'Outro' }],
      error: null,
    });
    irPara('?view=inbox&telefone=11987654321');
    renderHook(() => useDeepLinkTelefone());
    // Não abre a conversa do contato de sufixo: trata como telefone sem contato.
    await waitFor(() => expect(criarContatoDoDeepLink).toHaveBeenCalledWith('5511987654321', { rascunho: null }));
    await waitFor(() => expect(openContactChat).toHaveBeenCalledWith('c-novo', { rascunho: null }));
    expect(openContactChat).not.toHaveBeenCalledWith('c-outro', expect.anything());
  });
});

describe('useDeepLinkTelefone — contato ausente ou falha', () => {
  it('cria o contato quando nenhum tem o telefone e abre a conversa', async () => {
    searchContacts.mockResolvedValue({ data: [], error: null });
    irPara('?view=inbox&telefone=11987654321');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(openContactChat).toHaveBeenCalledWith('c-novo', { rascunho: null }));
    expect(criarContatoDoDeepLink).toHaveBeenCalledWith('5511987654321', { rascunho: null });
    expect(toastMock.success).toHaveBeenCalledWith('Contato criado para este telefone.');
  });

  it('avisa quando a busca falha', async () => {
    searchContacts.mockResolvedValue({ data: null, error: { message: 'permissão' } });
    irPara('?view=inbox&telefone=11987654321');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(
      'Não foi possível buscar o contato deste telefone.',
    ));
    expect(openContactChat).not.toHaveBeenCalled();
  });
});

describe('useDeepLinkTelefone — reentrância', () => {
  it('busca uma única vez mesmo com o efeito remontando (StrictMode)', async () => {
    searchContacts.mockResolvedValue({
      data: [{ id: 'c-1', phone: '5511987654321' }],
      error: null,
    });
    irPara('?view=inbox&telefone=11987654321');
    const { rerender } = renderHook(() => useDeepLinkTelefone());
    rerender();
    await waitFor(() => expect(openContactChat).toHaveBeenCalledTimes(1));
    expect(searchContacts).toHaveBeenCalledTimes(1);
  });
});

describe('useDeepLinkTelefone — texto pré-preenchido', () => {
  it('leva o texto do link para openContactChat', async () => {
    searchContacts.mockResolvedValue({
      data: [{ id: 'c-1', phone: '5511987654321' }],
      error: null,
    });
    irPara('?view=inbox&telefone=11987654321&texto=Ol%C3%A1%2C%20seu%20t%C3%ADtulo%20venceu');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() =>
      expect(openContactChat).toHaveBeenCalledWith('c-1', { rascunho: 'Olá, seu título venceu' }),
    );
  });

  it('passa null quando o link não traz texto', async () => {
    searchContacts.mockResolvedValue({
      data: [{ id: 'c-1', phone: '5511987654321' }],
      error: null,
    });
    irPara('?view=inbox&telefone=11987654321');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(openContactChat).toHaveBeenCalledWith('c-1', { rascunho: null }));
  });

  it('texto só com espaços vale como ausente', async () => {
    searchContacts.mockResolvedValue({
      data: [{ id: 'c-1', phone: '5511987654321' }],
      error: null,
    });
    irPara('?view=inbox&telefone=11987654321&texto=%20%20%20');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(openContactChat).toHaveBeenCalledWith('c-1', { rascunho: null }));
  });

  it('corta texto acima de 2000 caracteres', async () => {
    searchContacts.mockResolvedValue({
      data: [{ id: 'c-1', phone: '5511987654321' }],
      error: null,
    });
    irPara(`?view=inbox&telefone=11987654321&texto=${'a'.repeat(2500)}`);
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(openContactChat).toHaveBeenCalled());
    expect(openContactChat.mock.calls[0][1].rascunho).toHaveLength(2000);
  });

  it('tira ?texto= e ?nome= da URL junto com os outros parâmetros', async () => {
    searchContacts.mockResolvedValue({ data: [], error: null });
    irPara('?view=inbox&telefone=11987654321&texto=oi&nome=Fulano');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(openContactChat).toHaveBeenCalled());
    const params = new URLSearchParams(window.location.search);
    expect(params.get('texto')).toBeNull();
    expect(params.get('nome')).toBeNull();
  });
});

describe('useDeepLinkTelefone — criação do contato', () => {
  beforeEach(() => {
    searchContacts.mockResolvedValue({ data: [], error: null });
  });

  it('passa para a criação o nome que a origem mandou', async () => {
    irPara('?view=inbox&telefone=11987654321&nome=Fornecedor%20Alfa&origem=supply');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() =>
      expect(criarContatoDoDeepLink).toHaveBeenCalledWith('5511987654321', { rascunho: 'Fornecedor Alfa' }),
    );
  });

  it('nome só com espaços vale como ausente', async () => {
    irPara('?view=inbox&telefone=11987654321&nome=%20%20');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(criarContatoDoDeepLink).toHaveBeenCalledWith('5511987654321', { rascunho: null }));
  });

  it('leva o texto do link para a conversa do contato criado', async () => {
    irPara('?view=inbox&telefone=11987654321&texto=Ol%C3%A1');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(openContactChat).toHaveBeenCalledWith('c-novo', { rascunho: 'Olá' }));
  });

  it('abre sem anunciar criação quando o contato já existia (corrida)', async () => {
    criarContatoDoDeepLink.mockResolvedValue({ ok: true, contactId: 'c-ja-existia', criado: false });
    irPara('?view=inbox&telefone=11987654321');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(openContactChat).toHaveBeenCalledWith('c-ja-existia', { rascunho: null }));
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it('não abre nada e explica quando não há conexão do WhatsApp ativa', async () => {
    criarContatoDoDeepLink.mockResolvedValue({ ok: false, motivo: 'sem_conexao' });
    irPara('?view=inbox&telefone=11987654321');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith(
        'Nenhuma conexão do WhatsApp está ativa — o contato não foi criado. Avise o admin para reconectar.',
      ),
    );
    expect(openContactChat).not.toHaveBeenCalled();
  });

  it('não ressuscita contato da lixeira', async () => {
    criarContatoDoDeepLink.mockResolvedValue({ ok: false, motivo: 'na_lixeira' });
    irPara('?view=inbox&telefone=11987654321');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith(
        'Este telefone pertence a um contato na lixeira. Restaure o contato para abrir a conversa.',
      ),
    );
    expect(openContactChat).not.toHaveBeenCalled();
  });

  it('explica quando o perfil de quem clicou não foi encontrado', async () => {
    criarContatoDoDeepLink.mockResolvedValue({ ok: false, motivo: 'sem_perfil' });
    irPara('?view=inbox&telefone=11987654321');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith(
        'Seu perfil não foi encontrado — o contato não foi criado. Entre novamente no Zapp.',
      ),
    );
    expect(openContactChat).not.toHaveBeenCalled();
  });

  it('explica a falha genérica da criação', async () => {
    criarContatoDoDeepLink.mockResolvedValue({ ok: false, motivo: 'erro' });
    irPara('?view=inbox&telefone=11987654321');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith('Não foi possível criar o contato deste telefone.'),
    );
    expect(openContactChat).not.toHaveBeenCalled();
  });
});
