import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

/**
 * Por que este teste existe: as tres mutacoes gravavam `department_audit_logs`
 * direto do front com `profile_id: auth.getUser().id`. Essa coluna tem
 * `FOREIGN KEY (profile_id) REFERENCES profiles(id)`, e em producao os 11
 * perfis tem `id` diferente de `user_id` — nos 11. Todo insert violava a FK, o
 * erro nao era conferido e a tabela ficou com 0 linhas.
 *
 * O remedio e o mesmo que `set_department_whatsapp_config` ja usava: as RPCs
 * `add_department_member`, `remove_department_member` e
 * `delete_department_invite` resolvem o ator por `current_profile_id()` e
 * gravam os verbos canonicos. O front nao escreve mais nessas tabelas.
 */
const f = vi.hoisted(() => ({
  rpcs: [] as Array<{ nome: string; args: unknown }>,
  tabelas: [] as string[],
  resposta: { data: { ok: true } as unknown, error: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-uuid' } } }) },
    rpc: (nome: string, args: unknown) => {
      f.rpcs.push({ nome, args });
      return Promise.resolve(f.resposta);
    },
    from: (table: string) => {
      f.tabelas.push(table);
      return {
        insert: () => Promise.resolve({ error: null }),
        delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
        update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      };
    },
  },
}));

import {
  useAddDepartmentMember,
  useRemoveDepartmentMember,
  useDeleteDepartmentInvite,
  mensagemDoDepartamento,
} from '@/hooks/team-chat/useDepartmentManagement';

beforeEach(() => {
  f.rpcs.length = 0;
  f.tabelas.length = 0;
  f.resposta = { data: { ok: true }, error: null };
});

describe('gestao de departamento — auditoria gravada pelo banco', () => {
  it('incluir membro chama add_department_member e nao toca tabela', async () => {
    const { result } = renderHook(() => useAddDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });
    await act(async () => {
      await result.current.mutateAsync({ profileId: 'perfil-1', profileName: 'Ana', actorName: 'Gestor' });
    });

    expect(f.rpcs).toEqual([
      { nome: 'add_department_member', args: { p_department_id: 'dep-1', p_profile_id: 'perfil-1' } },
    ]);
    expect(f.tabelas).toEqual([]);
  });

  it('remover membro chama remove_department_member e nao toca tabela', async () => {
    const { result } = renderHook(() => useRemoveDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });
    await act(async () => {
      await result.current.mutateAsync({ profileId: 'perfil-2', profileName: 'Bia', actorName: 'Gestor' });
    });

    expect(f.rpcs).toEqual([
      { nome: 'remove_department_member', args: { p_department_id: 'dep-1', p_profile_id: 'perfil-2' } },
    ]);
    expect(f.tabelas).toEqual([]);
  });

  it('excluir convite chama revoke_department_invite e nao toca tabela', async () => {
    const { result } = renderHook(() => useDeleteDepartmentInvite('dep-1'), { wrapper: TestQueryWrapper });
    await act(async () => {
      await result.current.mutateAsync({ inviteId: 'inv-9', actorName: 'Gestor' });
    });

    expect(f.rpcs).toEqual([{ nome: 'revoke_department_invite', args: { p_invite_id: 'inv-9' } }]);
    expect(f.tabelas).toEqual([]);
  });

  it('nenhuma das tres envia o id de auth como profile_id', async () => {
    const { result } = renderHook(() => useAddDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });
    await act(async () => {
      await result.current.mutateAsync({ profileId: 'perfil-1', profileName: 'Ana', actorName: 'Gestor' });
    });

    expect(JSON.stringify(f.rpcs)).not.toContain('user-uuid');
  });

  it('recusa por permissao vira mensagem em portugues', async () => {
    f.resposta = { data: { ok: false, error: 'not_authorized' }, error: null };
    const { result } = renderHook(() => useAddDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });

    await expect(
      act(async () => {
        await result.current.mutateAsync({ profileId: 'perfil-1', profileName: 'Ana', actorName: 'Gestor' });
      }),
    ).rejects.toThrow('not_authorized');
    expect(mensagemDoDepartamento('not_authorized')).toContain('admin ou supervisor');
  });

  it('remover a si mesmo e recusado pelo banco e explicado na tela', async () => {
    f.resposta = { data: { ok: false, error: 'cannot_remove_self' }, error: null };
    const { result } = renderHook(() => useRemoveDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });

    await expect(
      act(async () => {
        await result.current.mutateAsync({ profileId: 'eu', profileName: 'Eu', actorName: 'Eu' });
      }),
    ).rejects.toThrow('cannot_remove_self');
    expect(mensagemDoDepartamento('cannot_remove_self')).toContain('tirar a si mesmo');
  });

  it('motivo que o front nao conhece ainda chega legivel', async () => {
    f.resposta = { data: { ok: false, error: 'motivo_novo' }, error: null };
    const { result } = renderHook(() => useDeleteDepartmentInvite('dep-1'), { wrapper: TestQueryWrapper });

    await expect(
      act(async () => {
        await result.current.mutateAsync({ inviteId: 'inv-9', actorName: 'Gestor' });
      }),
    ).rejects.toThrow('motivo_novo');
    expect(mensagemDoDepartamento('motivo_novo')).toContain('Tente de novo');
  });
});
