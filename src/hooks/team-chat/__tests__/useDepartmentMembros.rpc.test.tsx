import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

/**
 * Entrar/sair de departamento e revogar convite nascem no banco.
 *
 * Antes da correção (vermelho): o front dava `UPDATE profiles SET department_id` e
 * `INSERT department_audit_logs` direto. No banco oficial (17/12/2026) isso falhava de
 * dois jeitos — `department_audit_logs` só concede SELECT a `authenticated` (o INSERT de
 * auditoria era SEMPRE recusado, e o código nem olhava o erro) e a policy de escrita de
 * `department_invitations` é `is_admin` (supervisor não revogava convite nenhum). Sem
 * validação, ainda dava para tirar a si mesmo e para "remover" quem estava em outro
 * departamento. As RPCs canônicas (`add_department_member`, `remove_department_member`,
<<<<<<< HEAD
 * `revoke_department_invite`) são SECURITY DEFINER, aceitam admin ou supervisor, recusam
=======
 * `delete_department_invite`) são SECURITY DEFINER, aceitam admin ou supervisor, recusam
>>>>>>> origin/copilot/chore-resgate-features-261217
 * esses casos e gravam os verbos canônicos de auditoria.
 */
const f = vi.hoisted(() => ({
  rpcs: [] as Array<{ nome: string; args: unknown }>,
  tabelas: [] as string[],
  resposta: { data: { ok: true } as unknown, error: null as unknown },
  toasts: [] as Array<Record<string, unknown>>,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }) },
    rpc: (nome: string, args: unknown) => {
      f.rpcs.push({ nome, args });
      return Promise.resolve(f.resposta);
    },
    from: (table: string) => {
      f.tabelas.push(table);
      return {
        insert: () => Promise.resolve({ error: null }),
        update: () => ({ eq: () => Promise.resolve({ error: null }) }),
        delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
      };
    },
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({
  toast: (args: Record<string, unknown>) => { f.toasts.push(args); },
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
  f.toasts.length = 0;
  f.resposta = { data: { ok: true }, error: null };
});

describe('membros e convites de departamento — pelas RPCs canônicas', () => {
  it('adicionar membro chama add_department_member e não toca em tabela nenhuma', async () => {
    const { result } = renderHook(() => useAddDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });
    await act(async () => {
      await result.current.mutateAsync({ profileId: 'p-9', profileName: 'Ana', actorName: 'Dona' });
    });

    expect(f.rpcs).toEqual([
      { nome: 'add_department_member', args: { p_department_id: 'dep-1', p_profile_id: 'p-9' } },
    ]);
    expect(f.tabelas).toEqual([]);
  });

  it('remover membro chama remove_department_member e não toca em tabela nenhuma', async () => {
    const { result } = renderHook(() => useRemoveDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });
    await act(async () => {
      await result.current.mutateAsync({ profileId: 'p-9', profileName: 'Ana', actorName: 'Dona' });
    });

    expect(f.rpcs).toEqual([
      { nome: 'remove_department_member', args: { p_department_id: 'dep-1', p_profile_id: 'p-9' } },
    ]);
    expect(f.tabelas).toEqual([]);
  });

<<<<<<< HEAD
  it('revogar convite chama revoke_department_invite, sem DELETE direto na tabela', async () => {
=======
  it('revogar convite chama delete_department_invite, sem DELETE direto na tabela', async () => {
>>>>>>> origin/copilot/chore-resgate-features-261217
    const { result } = renderHook(() => useDeleteDepartmentInvite('dep-1'), { wrapper: TestQueryWrapper });
    await act(async () => {
      await result.current.mutateAsync({ inviteId: 'inv-1', actorName: 'Dona' });
    });

<<<<<<< HEAD
    expect(f.rpcs).toEqual([{ nome: 'revoke_department_invite', args: { p_invite_id: 'inv-1' } }]);
=======
    expect(f.rpcs).toEqual([{ nome: 'delete_department_invite', args: { p_invite_id: 'inv-1' } }]);
>>>>>>> origin/copilot/chore-resgate-features-261217
    expect(f.tabelas).toEqual([]);
  });

  it('recusa do banco ({ok:false}) vira erro e aviso na tela, sem passar como sucesso', async () => {
    f.resposta = { data: { ok: false, error: 'cannot_remove_self' }, error: null };
    const { result } = renderHook(() => useRemoveDepartmentMember('dep-1'), { wrapper: TestQueryWrapper });

    await expect(
      act(async () => {
        await result.current.mutateAsync({ profileId: 'eu', profileName: 'Eu', actorName: 'Eu' });
      }),
    ).rejects.toThrow('cannot_remove_self');

    expect(f.toasts).toEqual([
      { title: 'Você não pode tirar a si mesmo do departamento.', variant: 'destructive' },
    ]);
  });

  it('cada recusa do banco vira recado em português, e o desconhecido tem texto genérico', () => {
    expect(mensagemDoDepartamento('not_authorized')).toMatch(/admin ou supervisor/);
    expect(mensagemDoDepartamento('member_not_in_department')).toMatch(/não está neste departamento/);
    expect(mensagemDoDepartamento('invite_not_found')).toMatch(/já não existe/);
    expect(mensagemDoDepartamento('profile_not_found')).toMatch(/não encontrada/);
    expect(mensagemDoDepartamento('erro_que_nao_existe')).toBe('Não foi possível concluir. Tente de novo.');
    expect(mensagemDoDepartamento(null)).toBe('Não foi possível concluir. Tente de novo.');
  });
});
