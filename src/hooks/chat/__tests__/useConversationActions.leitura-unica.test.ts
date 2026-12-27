import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

// Abrir uma conversa monta o hook em 5 lugares (lista, painel, cabeçalho, detalhes e
// compositor). Cada um consultava usuário, perfil, favoritos, fixadas e adiadas sozinho.
const banco = vi.hoisted(() => ({
  leituras: [] as string[],
  tabelas: { favorite_contacts: ['c-1'], pinned_conversations: [] as string[], conversation_snoozes: [] as string[] } as Record<string, string[]>,
  getSession: vi.fn(async () => ({ data: { session: { user: { id: 'user-1' } } }, error: null })),
  getUser: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => {
  const cadeia = (resultado: () => unknown) => {
    const obj: Record<string, unknown> = {};
    for (const m of ['eq', 'gt', 'single', 'maybeSingle']) obj[m] = vi.fn(() => obj);
    obj.then = (ok: (v: unknown) => void, erro?: (e: unknown) => void) => Promise.resolve().then(resultado).then(ok, erro);
    return obj;
  };
  return {
    supabase: {
      auth: { getSession: banco.getSession, getUser: banco.getUser },
      from: vi.fn((tabela: string) => ({
        select: vi.fn(() => {
          banco.leituras.push(tabela);
          return cadeia(() => (tabela === 'profiles'
            ? { data: { id: 'profile-1', user_id: 'user-1' }, error: null }
            : { data: (banco.tabelas[tabela] ?? []).map((contact_id) => ({ contact_id, snooze_until: '2100-01-01' })), error: null }));
        }),
        insert: vi.fn((linha: { contact_id: string }) => cadeia(() => {
          banco.tabelas[tabela].push(linha.contact_id);
          return { error: null };
        })),
      })),
    },
  };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/undoToast', () => ({ undoToast: vi.fn() }));

import { useConversationActions } from '@/hooks/chat/useConversationActions';
import { queryClient } from '@/lib/queryClient';

const contar = (tabela: string) => banco.leituras.filter((t) => t === tabela).length;

describe('useConversationActions — uma leitura para todas as instâncias', () => {
  beforeEach(() => {
    queryClient.clear();
    banco.leituras.length = 0;
    banco.tabelas = { favorite_contacts: ['c-1'], pinned_conversations: [], conversation_snoozes: [] };
  });

  it('5 instâncias consultam cada tabela uma vez e não vão ao servidor pelo usuário', async () => {
    const telas = Array.from({ length: 5 }, () => renderHook(() => useConversationActions()));
    await waitFor(() => telas.forEach((t) => expect(t.result.current.isFavorite('c-1')).toBe(true)));
    await waitFor(() => telas.forEach((t) => expect(t.result.current.profileId).toBe('profile-1')));
    // `profiles` 2 vezes: o perfil da sessão e a ficha do atendente (que aqui vem sem fixadas nem adiadas).
    expect(['profiles', 'favorite_contacts', 'pinned_conversations', 'conversation_snoozes'].map(contar)).toEqual([2, 1, 1, 1]);
    expect(banco.getUser).not.toHaveBeenCalled();
  });

  it('favoritar aparece nas outras instâncias e em quem monta depois, sem leitura velha', async () => {
    const lista = renderHook(() => useConversationActions());
    const painel = renderHook(() => useConversationActions());
    await waitFor(() => expect(painel.result.current.isFavorite('c-1')).toBe(true));
    await act(() => painel.result.current.favoriteContact('c-2'));
    await waitFor(() => expect(lista.result.current.isFavorite('c-2')).toBe(true));
    const depois = renderHook(() => useConversationActions());
    await waitFor(() => expect(depois.result.current.isFavorite('c-2')).toBe(true));
    expect(contar('favorite_contacts')).toBe(1);
  });

  it('outro usuário na mesma máquina não recebe os favoritos guardados do anterior', async () => {
    const primeiro = renderHook(() => useConversationActions());
    await waitFor(() => expect(primeiro.result.current.isFavorite('c-1')).toBe(true));
    primeiro.unmount();
    banco.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-2' } } }, error: null });
    banco.tabelas.favorite_contacts = [];
    const segundo = renderHook(() => useConversationActions());
    await waitFor(() => expect(contar('favorite_contacts')).toBe(2));
    expect(segundo.result.current.isFavorite('c-1')).toBe(false);
  });
});
