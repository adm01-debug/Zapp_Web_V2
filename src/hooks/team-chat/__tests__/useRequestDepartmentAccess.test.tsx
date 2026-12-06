/**
 * Contrato do pedido de acesso a departamento.
 *
 * A RPC `request_department_access` responde `{ok:false, error}` com HTTP 200: se
 * o hook olhasse só o `error` do PostgREST, uma recusa passaria como sucesso e a
 * tela diria "pedido registrado" sem nada ter sido registrado.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

const h = vi.hoisted(() => {
  const state = {
    calls: [] as Array<{ name: string; args: unknown }>,
    data: null as unknown,
    error: null as { code?: string; message: string } | null,
  };
  return { state };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (name: string, args?: unknown) => {
      h.state.calls.push({ name, args });
      return Promise.resolve(
        h.state.error ? { data: null, error: h.state.error } : { data: h.state.data, error: null },
      );
    },
  },
}));

import { useRequestDepartmentAccess } from '@/hooks/team-chat/useRequestDepartmentAccess';

function renderMutation() {
  return renderHook(() => useRequestDepartmentAccess(), { wrapper: TestQueryWrapper });
}

describe('useRequestDepartmentAccess', () => {
  beforeEach(() => {
    h.state.calls = [];
    h.state.data = null;
    h.state.error = null;
  });

  it('chama a RPC com p_department_id e resolve quando o banco responde ok', async () => {
    h.state.data = { ok: true };

    const { result } = renderMutation();
    result.current.mutate({ departmentId: 'dep-suporte' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(h.state.calls).toEqual([
      { name: 'request_department_access', args: { p_department_id: 'dep-suporte' } },
    ]);
  });

  it('recusa com HTTP 200 NÃO passa como sucesso — vira erro com texto da tela', async () => {
    h.state.data = { ok: false, error: 'department_not_found' };

    const { result } = renderMutation();
    result.current.mutate({ departmentId: 'dep-fantasma' });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.isSuccess).toBe(false);
    expect((result.current.error as Error).message).toBe('Departamento não encontrado');
  });

  it('código de erro desconhecido cai na mensagem genérica, sem vazar o código do banco', async () => {
    h.state.data = { ok: false, error: 'algum_motivo_novo_do_banco' };

    const { result } = renderMutation();
    result.current.mutate({ departmentId: 'dep-suporte' });
    await waitFor(() => expect(result.current.isError).toBe(true));

    const mensagem = (result.current.error as Error).message;
    expect(mensagem).toBe('Não foi possível enviar o pedido de acesso');
    expect(mensagem).not.toContain('algum_motivo_novo_do_banco');
  });

  it('erro de transporte do PostgREST também falha (não dá pedido por registrado)', async () => {
    h.state.error = { code: '42501', message: 'permission denied' };

    const { result } = renderMutation();
    result.current.mutate({ departmentId: 'dep-suporte' });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.isSuccess).toBe(false);
  });
});
