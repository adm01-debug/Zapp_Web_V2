import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

/**
 * Inclusao, remocao e exclusao de convite sao RPCs do banco. O INSERT direto em
 * `department_audit_logs` foi revogado de authenticated em 20260928530000, entao gravar a
 * auditoria pelo cliente falhava em silencio e a acao ficava fora da trilha.
 */
const f = vi.hoisted(() => ({
  rpcs: [] as Array<{ nome: string; args: unknown }>,
  tabelas: [] as string[],
  resposta: { data: { ok: true } as unknown, error: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (nome: string, args: unknown) => {
      f.rpcs.push({ nome, args });
      return Promise.resolve(f.resposta);
    },
    from: (table: string) => {
      f.tabelas.push(table);
      return { insert: () => Promise.resolve({ error: null }) };
    },
  },
}));

import {
  useAddDepartmentMember,
  useDeleteDepartmentInvite,
  useRemoveDepartmentMember,
} from '@/hooks/team-chat/useDepartmentManagement';

describe('membros e convite ? efeito e auditoria pela RPC', () => {
  beforeEach(() => {
    f.rpcs.length = 0;
    f.tabelas.length = 0;
    f.resposta = { data: { ok: true }, error: null };
  });

  it('exclui o convite por delete_department_invite sem tocar em tabela', async () => {
    const { result } = renderHook(() => useDeleteDepartmentInvite('dep-1'), { wrapper: TestQueryWrapper });

    await act(async () => {
      await result.current.mutateAsync({ inviteId: 'inv-1', actorName: 'Ana' });
    });

    expect(f.rpcs).toEqual([
      { nome: 'delete_department_invite', args: { p_invite_id: 'inv-1' } },
    ]);
    expect(f.tabelas).toEqual([]);
  });

  it('inclui o membro por add_department_member com departamento e perfil', async () => {
    const { result } = renderHook(() => useAddDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });

    await act(async () => {
      await result.current.mutateAsync({ profileId: 'prof-9', profileName: 'Bia', actorName: 'Ana' });
    });

    expect(f.rpcs).toEqual([
      { nome: 'add_department_member', args: { p_department_id: 'dep-1', p_profile_id: 'prof-9' } },
    ]);
    expect(f.tabelas).toEqual([]);
  });

  it('remove o membro por remove_department_member', async () => {
    const { result } = renderHook(() => useRemoveDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });

    await act(async () => {
      await result.current.mutateAsync({ profileId: 'prof-9', profileName: 'Bia', actorName: 'Ana' });
    });

    expect(f.rpcs).toEqual([
      { nome: 'remove_department_member', args: { p_department_id: 'dep-1', p_profile_id: 'prof-9' } },
    ]);
    expect(f.tabelas).toEqual([]);
  });

  it('propaga o erro devolvido pela RPC em vez de concluir em silencio', async () => {
    f.resposta = { data: { ok: false, error: 'not_authorized' }, error: null };
    const { result } = renderHook(() => useAddDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });

    await expect(
      result.current.mutateAsync({ profileId: 'prof-9', profileName: 'Bia', actorName: 'Ana' }),
    // O hook traduz o codigo do banco para o recado em portugues antes de lancar.
    ).rejects.toThrow('Só admin ou supervisor pode alterar os membros do departamento.');
  });
});
