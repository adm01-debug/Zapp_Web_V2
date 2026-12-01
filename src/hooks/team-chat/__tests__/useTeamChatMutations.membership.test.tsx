import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * QA5-10: a policy tcm_delete_own_or_admin filtra a linha do último owner sem erro —
 * o DELETE volta 0 linhas e a tela mostrava sucesso numa saída/remoção que não
 * aconteceu. O leave pede .select('id') e trata 0 linhas como erro; a remoção de
 * membro passou para a RPC remove_team_member (a policy barrava o criador comum).
 */
const f = vi.hoisted(() => {
  const builder = {
    delete: vi.fn(),
    eq: vi.fn(),
    select: vi.fn(),
  };
  builder.delete.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);
  return {
    builder,
    rpc: vi.fn(),
    toast: vi.fn(),
    captured: undefined as
      | undefined
      | {
          mutationFn: (vars: { conversationId: string; profileId?: string }) => Promise<unknown>;
          onError?: (error?: unknown) => void;
          onSuccess?: () => void;
        },
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(() => f.builder), rpc: f.rpc },
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'profile-self' } }),
}));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: f.toast }));

vi.mock('@tanstack/react-query', () => ({
  useMutation: (config: { mutationFn: unknown }) => {
    f.captured = config as NonNullable<typeof f.captured>;
    return { mutate: vi.fn(), mutateAsync: vi.fn() };
  },
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

import {
  REMOVE_MEMBER_ERROR_MESSAGES,
  useLeaveConversation,
  useRemoveConversationMember,
} from '@/hooks/team-chat/useTeamChatMutations';
import { supabase } from '@/integrations/supabase/client';

describe('useLeaveConversation — DELETE filtrado pela RLS (0 linhas)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.captured = undefined;
    f.builder.delete.mockReturnValue(f.builder);
    f.builder.eq.mockReturnValue(f.builder);
  });

  it('rejeita com membership_delete_blocked quando o DELETE não removeu nada (último dono)', async () => {
    f.builder.select.mockResolvedValue({ data: [], error: null });
    renderHook(() => useLeaveConversation());

    await expect(f.captured!.mutationFn({ conversationId: 'conv-1' }))
      .rejects.toThrow('membership_delete_blocked');
    expect(f.builder.select).toHaveBeenCalledWith('id');
  });

  it('o erro da mutationFn dispara o toast destrutivo (a tela mostra erro, não sucesso)', async () => {
    f.builder.select.mockResolvedValue({ data: [], error: null });
    renderHook(() => useLeaveConversation());

    await expect(f.captured!.mutationFn({ conversationId: 'conv-1' })).rejects.toThrow();
    f.captured!.onError?.();
    expect(f.toast).toHaveBeenCalledWith({ title: 'Erro ao sair do grupo', variant: 'destructive' });
  });

  it('resolve quando a linha foi removida de verdade', async () => {
    f.builder.select.mockResolvedValue({ data: [{ id: 'mem-1' }], error: null });
    renderHook(() => useLeaveConversation());

    await expect(f.captured!.mutationFn({ conversationId: 'conv-1' })).resolves.toBeUndefined();
  });

  it('propaga erro do PostgREST', async () => {
    f.builder.select.mockResolvedValue({ data: null, error: new Error('rls') });
    renderHook(() => useLeaveConversation());

    await expect(f.captured!.mutationFn({ conversationId: 'conv-1' })).rejects.toThrow('rls');
  });
});

describe('useRemoveConversationMember — RPC remove_team_member', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.captured = undefined;
  });

  it('chama a RPC com p_conversation_id/p_profile_id e não faz DELETE direto (policy barra o criador)', async () => {
    f.rpc.mockResolvedValue({ data: { ok: true, removed: true }, error: null });
    renderHook(() => useRemoveConversationMember());

    await expect(f.captured!.mutationFn({ conversationId: 'conv-1', profileId: 'profile-alvo' }))
      .resolves.toEqual({ conversationId: 'conv-1' });
    expect(f.rpc).toHaveBeenCalledWith('remove_team_member', {
      p_conversation_id: 'conv-1',
      p_profile_id: 'profile-alvo',
    });
    expect(supabase.from).not.toHaveBeenCalled();
    expect(f.builder.delete).not.toHaveBeenCalled();
  });

  it('sucesso mostra "Membro removido"', () => {
    renderHook(() => useRemoveConversationMember());
    f.captured!.onSuccess?.();
    expect(f.toast).toHaveBeenCalledWith({ title: 'Membro removido' });
  });

  const casos: Array<[string, string]> = [
    ['not_authenticated', 'Sua sessão expirou. Entre de novo para remover membros.'],
    ['cannot_remove_self', 'Você não pode remover a si mesmo. Use "Sair do grupo".'],
    ['conversation_not_found', 'Este grupo não existe mais.'],
    ['not_a_group_conversation', 'Só é possível remover membros de grupos.'],
    ['actor_not_a_member', 'Você não faz mais parte deste grupo.'],
    ['not_authorized', 'Só o dono ou o criador do grupo pode remover membros.'],
    ['target_not_a_member', 'Esta pessoa já não faz parte do grupo.'],
    ['cannot_remove_owner', 'Só um dono do grupo pode remover outro dono.'],
  ];

  it('mapeia toda exceção da versão viva da RPC', () => {
    expect(Object.keys(REMOVE_MEMBER_ERROR_MESSAGES).sort()).toEqual(casos.map(([c]) => c).sort());
  });

  it.each(casos)('exceção %s vira o toast próprio', async (codigo, mensagem) => {
    const pgError = { message: codigo, code: 'P0001', details: '', hint: '' };
    f.rpc.mockResolvedValue({ data: null, error: pgError });
    renderHook(() => useRemoveConversationMember());

    let erro: unknown;
    await f.captured!.mutationFn({ conversationId: 'conv-1', profileId: 'profile-alvo' }).catch((e) => { erro = e; });
    expect(erro).toBe(pgError);
    f.captured!.onError?.(erro);
    expect(f.toast).toHaveBeenCalledWith({ title: mensagem, variant: 'destructive' });
  });

  it('erro desconhecido cai na mensagem genérica', () => {
    renderHook(() => useRemoveConversationMember());
    f.captured!.onError?.(new Error('fetch failed'));
    expect(f.toast).toHaveBeenCalledWith({ title: 'Erro ao remover membro', variant: 'destructive' });
  });
});
