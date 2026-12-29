import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * QA5-10/F46: a policy tcm_delete_own_or_admin barra o DELETE do último owner (0
 * linhas, sem erro). Sair e remover passaram para as RPCs SECURITY DEFINER
 * leave_team_group (promove o membro mais antigo / exclui o grupo do único membro)
 * e remove_team_member (regra de dono/criador), cada uma com exceção nomeada.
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
          onSuccess?: (result?: unknown) => void;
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
  LEAVE_GROUP_ERROR_MESSAGES,
  REMOVE_MEMBER_ERROR_MESSAGES,
  useLeaveConversation,
  useRemoveConversationMember,
} from '@/hooks/team-chat/useTeamChatMutations';
import { supabase } from '@/integrations/supabase/client';

describe('useLeaveConversation — RPC leave_team_group (promove dono)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.captured = undefined;
  });

  it('chama a RPC e não faz DELETE direto (a policy barra o último dono)', async () => {
    f.rpc.mockResolvedValue({ data: { ok: true, left: true, group_deleted: false, new_owner: null }, error: null });
    renderHook(() => useLeaveConversation());

    await expect(f.captured!.mutationFn({ conversationId: 'conv-1' }))
      .resolves.toEqual({ group_deleted: false, new_owner: null });
    expect(f.rpc).toHaveBeenCalledWith('leave_team_group', { p_conversation_id: 'conv-1' });
    expect(supabase.from).not.toHaveBeenCalled();
    expect(f.builder.delete).not.toHaveBeenCalled();
  });

  it('último dono sai: devolve o novo dono e o toast avisa a passagem da propriedade', async () => {
    f.rpc.mockResolvedValue({ data: { ok: true, left: true, group_deleted: false, new_owner: 'profile-b' }, error: null });
    renderHook(() => useLeaveConversation());

    const result = await f.captured!.mutationFn({ conversationId: 'conv-1' });
    expect(result).toEqual({ group_deleted: false, new_owner: 'profile-b' });
    f.captured!.onSuccess?.(result);
    expect(f.toast).toHaveBeenCalledWith({
      title: 'Você saiu do grupo',
      description: 'A propriedade passou para outro membro.',
    });
  });

  it('único membro sai: o grupo é excluído e o toast diz isso', async () => {
    f.rpc.mockResolvedValue({ data: { ok: true, left: true, group_deleted: true, conversation_id: 'conv-1' }, error: null });
    renderHook(() => useLeaveConversation());

    const result = await f.captured!.mutationFn({ conversationId: 'conv-1' });
    expect(result).toEqual({ group_deleted: true, new_owner: null });
    f.captured!.onSuccess?.(result);
    expect(f.toast).toHaveBeenCalledWith({ title: 'Grupo excluído', description: 'Você era o único membro.' });
  });

  it('membro comum sai: toast simples', () => {
    renderHook(() => useLeaveConversation());
    f.captured!.onSuccess?.({ group_deleted: false, new_owner: null });
    expect(f.toast).toHaveBeenCalledWith({ title: 'Você saiu do grupo' });
  });

  const casos: Array<[string, string]> = [
    ['not_authenticated', 'Sua sessão expirou. Entre de novo para sair do grupo.'],
    ['conversation_not_found', 'Este grupo não existe mais.'],
    ['not_a_group_conversation', 'Só é possível sair de grupos.'],
    ['not_a_member', 'Você já não faz parte deste grupo.'],
    ['canal_de_avisos_nao_permite_sair', 'Não dá para sair do canal de avisos do sistema.'],
  ];

  it('mapeia toda exceção da versão viva da RPC', () => {
    expect(Object.keys(LEAVE_GROUP_ERROR_MESSAGES).sort()).toEqual(casos.map(([c]) => c).sort());
  });

  it.each(casos)('exceção %s vira o toast próprio', async (codigo, mensagem) => {
    const pgError = { message: codigo, code: 'P0001', details: '', hint: '' };
    f.rpc.mockResolvedValue({ data: null, error: pgError });
    renderHook(() => useLeaveConversation());

    let erro: unknown;
    await f.captured!.mutationFn({ conversationId: 'conv-1' }).catch((e) => { erro = e; });
    expect(erro).toBe(pgError);
    f.captured!.onError?.(erro);
    expect(f.toast).toHaveBeenCalledWith({ title: mensagem, variant: 'destructive' });
  });

  it('erro desconhecido cai na mensagem genérica', () => {
    renderHook(() => useLeaveConversation());
    f.captured!.onError?.(new Error('fetch failed'));
    expect(f.toast).toHaveBeenCalledWith({ title: 'Erro ao sair do grupo', variant: 'destructive' });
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
