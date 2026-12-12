import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

const { searchContacts, openContactChat, toastMock } = vi.hoisted(() => ({
  searchContacts: vi.fn(),
  openContactChat: vi.fn(),
  toastMock: { error: vi.fn(), warning: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

vi.mock('@/services/contact.service', () => ({ ContactService: { searchContacts } }));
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
    await waitFor(() => expect(openContactChat).toHaveBeenCalledWith('c-1'));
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
    await waitFor(() => expect(toastMock.warning).toHaveBeenCalled());
    expect(openContactChat).not.toHaveBeenCalled();
  });
});

describe('useDeepLinkTelefone — contato ausente ou falha', () => {
  it('avisa quando nenhum contato tem o telefone', async () => {
    searchContacts.mockResolvedValue({ data: [], error: null });
    irPara('?view=inbox&telefone=11987654321');
    renderHook(() => useDeepLinkTelefone());
    await waitFor(() => expect(toastMock.warning).toHaveBeenCalled());
    expect(openContactChat).not.toHaveBeenCalled();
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
