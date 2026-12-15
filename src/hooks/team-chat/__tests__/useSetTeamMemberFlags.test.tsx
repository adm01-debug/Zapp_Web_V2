import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * F66: fixar/arquivar gravam só na membership do próprio usuário. O UPDATE leva
 * apenas o campo enviado e 0 linhas (RLS tcm_update_own_prefs) vira erro — a
 * tela não pode mostrar como fixada uma conversa que o banco não mudou.
 */
const f = vi.hoisted(() => {
  const builder = { update: vi.fn(), eq: vi.fn(), select: vi.fn() };
  builder.update.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);
  return {
    builder,
    from: vi.fn(),
    toast: vi.fn(),
    invalidate: vi.fn(),
    captured: undefined as
      | undefined
      | {
          mutationFn: (vars: { conversationId: string; is_pinned?: boolean; is_archived?: boolean }) => Promise<unknown>;
          onSuccess?: () => void;
          onError?: () => void;
        },
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (t: string) => { f.from(t); return f.builder; } },
}));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ profile: { id: 'profile-self' } }) }));
vi.mock('@/hooks/ui/use-toast', () => ({ toast: f.toast }));
vi.mock('@tanstack/react-query', () => ({
  useMutation: (config: unknown) => {
    f.captured = config as NonNullable<typeof f.captured>;
    return { mutate: vi.fn(), mutateAsync: vi.fn() };
  },
  useQueryClient: () => ({ invalidateQueries: f.invalidate }),
}));

import { useSetTeamMemberFlags } from '@/hooks/team-chat/useTeamChatMutations';

describe('useSetTeamMemberFlags', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    f.builder.update.mockReturnValue(f.builder);
    f.builder.eq.mockReturnValue(f.builder);
  });

  it('fixar envia só is_pinned na membership do próprio usuário', async () => {
    f.builder.select.mockResolvedValue({ data: [{ id: 'mem-1' }], error: null });
    renderHook(() => useSetTeamMemberFlags());

    await expect(f.captured!.mutationFn({ conversationId: 'conv-1', is_pinned: true })).resolves.toBeUndefined();
    expect(f.from).toHaveBeenCalledWith('team_conversation_members');
    expect(f.builder.update).toHaveBeenCalledWith({ is_pinned: true });
    expect(f.builder.eq).toHaveBeenCalledWith('conversation_id', 'conv-1');
    expect(f.builder.eq).toHaveBeenCalledWith('profile_id', 'profile-self');
    expect(f.builder.select).toHaveBeenCalledWith('id');
  });

  it('arquivar envia só is_archived', async () => {
    f.builder.select.mockResolvedValue({ data: [{ id: 'mem-1' }], error: null });
    renderHook(() => useSetTeamMemberFlags());

    await f.captured!.mutationFn({ conversationId: 'conv-1', is_archived: false });
    expect(f.builder.update).toHaveBeenCalledWith({ is_archived: false });
  });

  it('0 linhas atualizadas vira erro e o toast destrutivo', async () => {
    f.builder.select.mockResolvedValue({ data: [], error: null });
    renderHook(() => useSetTeamMemberFlags());

    await expect(f.captured!.mutationFn({ conversationId: 'conv-1', is_pinned: true }))
      .rejects.toThrow('membership_update_blocked');
    f.captured!.onError?.();
    expect(f.toast).toHaveBeenCalledWith({ title: 'Erro ao atualizar a conversa', variant: 'destructive' });
  });

  it('sucesso invalida a lista de conversas', () => {
    renderHook(() => useSetTeamMemberFlags());
    f.captured!.onSuccess?.();
    expect(f.invalidate).toHaveBeenCalledWith({ queryKey: ['team-conversations'] });
  });
});
