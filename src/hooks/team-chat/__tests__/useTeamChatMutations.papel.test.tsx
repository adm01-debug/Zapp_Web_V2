import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Papel do membro no grupo: `set_team_member_role` é SECURITY DEFINER porque a
 * policy de `team_conversation_members` não deixa um dono comum mexer na linha de
 * outro, e porque a regra de negócio ("não rebaixar o último dono") vive no banco.
 * Aqui o alvo é o contrato: argumentos exatos e cada exceção virando recado PT-BR.
 */
const f = vi.hoisted(() => ({
  rpc: vi.fn(),
  toast: vi.fn(),
  captured: undefined as
    | undefined
    | {
        mutationFn: (vars: { conversationId: string; profileId: string; role: string }) => Promise<unknown>;
        onError?: (error?: unknown) => void;
        onSuccess?: (result?: unknown) => void;
      },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn(), rpc: f.rpc },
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
  SET_MEMBER_ROLE_ERROR_MESSAGES,
  setMemberRoleErrorMessage,
  useSetTeamMemberRole,
} from '@/hooks/team-chat/useTeamChatMutations';

describe('useSetTeamMemberRole — RPC set_team_member_role', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.captured = undefined;
  });

  it('chama a RPC com conversa, perfil e papel novo', async () => {
    f.rpc.mockResolvedValue({ data: null, error: null });
    renderHook(() => useSetTeamMemberRole());

    await expect(f.captured!.mutationFn({ conversationId: 'conv-1', profileId: 'p-2', role: 'admin' }))
      .resolves.toEqual({ conversationId: 'conv-1' });
    expect(f.rpc).toHaveBeenCalledWith('set_team_member_role', {
      p_conversation_id: 'conv-1',
      p_profile_id: 'p-2',
      p_new_role: 'admin',
    });
  });

  it('erro da RPC sobe (não devolve sucesso silencioso)', async () => {
    f.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    renderHook(() => useSetTeamMemberRole());

    await expect(f.captured!.mutationFn({ conversationId: 'conv-1', profileId: 'p-2', role: 'owner' }))
      .rejects.toMatchObject({ message: 'permission denied' });
  });

  it('sucesso avisa que o papel mudou', () => {
    renderHook(() => useSetTeamMemberRole());
    f.captured!.onSuccess?.();

    expect(f.toast).toHaveBeenCalledWith({ title: 'Papel do membro atualizado' });
  });

  it('último dono rebaixado vira recado que diz o que fazer', () => {
    renderHook(() => useSetTeamMemberRole());
    f.captured!.onError?.(new Error('last_owner_must_transfer_ownership'));

    expect(f.toast).toHaveBeenCalledWith({
      title: SET_MEMBER_ROLE_ERROR_MESSAGES.last_owner_must_transfer_ownership,
      variant: 'destructive',
    });
  });

  it('mapeia as exceções da RPC, inclusive o papel inválido', () => {
    expect(setMemberRoleErrorMessage(new Error('permission denied')))
      .toBe(SET_MEMBER_ROLE_ERROR_MESSAGES['permission denied']);
    expect(setMemberRoleErrorMessage(new Error('invalid role: chefe'))).toBe('Papel inválido.');
    expect(setMemberRoleErrorMessage(new Error('vazou algo novo'))).toBe('Erro ao mudar o papel do membro');
    expect(setMemberRoleErrorMessage(null)).toBe('Erro ao mudar o papel do membro');
  });
});
