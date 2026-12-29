import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

/**
 * `delete_department` existia no banco oficial sem nenhuma tela. O contrato dela
 * recusa de DUAS formas — retorno `department_in_use` com as contagens, e
 * `RAISE EXCEPTION` para o resto — e a tela precisa separar uma da outra: a
 * primeira é o convite a escolher destino, a segunda é erro de verdade.
 */

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: rpcMock },
}));

vi.mock('@/lib/logger', () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

import {
  useExcluirDepartamento,
  interpretarRetorno,
  mensagemDaExclusao,
} from '../useExcluirDepartamento';

describe('useExcluirDepartamento', () => {
  beforeEach(() => rpcMock.mockReset());

  it('sem destino NÃO manda p_move_to: é o default NULL que faz a RPC contar em vez de apagar', async () => {
    rpcMock.mockResolvedValue({ data: { ok: true, name: 'Vendas', moved_members: 0, moved_conversations: 0 }, error: null });
    const { result } = renderHook(() => useExcluirDepartamento());
    await act(async () => { await result.current.excluir('dep-1'); });
    expect(rpcMock).toHaveBeenCalledWith('delete_department', { p_department_id: 'dep-1' });
  });

  it('com destino manda p_move_to e devolve quantos foram movidos', async () => {
    rpcMock.mockResolvedValue({
      data: { ok: true, name: 'Vendas', moved_members: 3, moved_conversations: 1 },
      error: null,
    });
    const { result } = renderHook(() => useExcluirDepartamento());
    let r: Awaited<ReturnType<typeof result.current.excluir>> | undefined;
    await act(async () => { r = await result.current.excluir('dep-1', 'dep-2'); });
    expect(rpcMock).toHaveBeenCalledWith('delete_department', { p_department_id: 'dep-1', p_move_to: 'dep-2' });
    expect(r).toEqual({ tipo: 'excluido', nome: 'Vendas', membrosMovidos: 3, conversasMovidas: 1 });
  });

  it('department_in_use vira "em-uso" com as contagens, não erro', async () => {
    rpcMock.mockResolvedValue({
      data: { ok: false, error: 'department_in_use', members: 4, conversations: 2, queues: 1 },
      error: null,
    });
    const { result } = renderHook(() => useExcluirDepartamento());
    let r: Awaited<ReturnType<typeof result.current.excluir>> | undefined;
    await act(async () => { r = await result.current.excluir('dep-1'); });
    expect(r).toEqual({ tipo: 'em-uso', membros: 4, conversas: 2, filas: 1 });
  });

  it('42501 da RPC vira a frase de permissão', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: 'not_authorized', code: '42501' } });
    const { result } = renderHook(() => useExcluirDepartamento());
    let r: Awaited<ReturnType<typeof result.current.excluir>> | undefined;
    await act(async () => { r = await result.current.excluir('dep-1'); });
    expect(r).toEqual({ tipo: 'erro', mensagem: 'Só administrador pode excluir departamento.' });
  });

  it('marca excluindo durante a chamada e solta no fim', async () => {
    let liberar: (v: unknown) => void = () => {};
    const pendente = new Promise((resolve) => { liberar = resolve; });
    rpcMock.mockReturnValue(pendente);
    const { result } = renderHook(() => useExcluirDepartamento());

    let promessa: Promise<unknown> = Promise.resolve();
    act(() => { promessa = result.current.excluir('dep-1'); });
    expect(result.current.excluindo).toBe(true);

    liberar({ data: { ok: true, name: 'X' }, error: null });
    await act(async () => { await promessa; });
    expect(result.current.excluindo).toBe(false);
  });

  it('id vazio não chama a RPC', async () => {
    const { result } = renderHook(() => useExcluirDepartamento());
    await act(async () => { await result.current.excluir(''); });
    expect(rpcMock).not.toHaveBeenCalled();
  });
});

describe('interpretarRetorno', () => {
  it('bigint em texto não vira NaN nas contagens', () => {
    expect(interpretarRetorno({ ok: false, error: 'department_in_use', members: '4', conversations: '2', queues: '0' }))
      .toEqual({ tipo: 'em-uso', membros: 4, conversas: 2, filas: 0 });
    expect(interpretarRetorno({ ok: true, name: 'X', moved_members: '7', moved_conversations: '1' }))
      .toEqual({ tipo: 'excluido', nome: 'X', membrosMovidos: 7, conversasMovidas: 1 });
  });

  it('retorno nulo ou inesperado é erro, nunca sucesso silencioso', () => {
    expect(interpretarRetorno(null).tipo).toBe('erro');
    expect(interpretarRetorno('ok').tipo).toBe('erro');
    expect(interpretarRetorno({ ok: false, error: 'alguma_coisa' }).tipo).toBe('erro');
  });
});

describe('mensagemDaExclusao', () => {
  it('move_target_not_found não é confundido com department_not_found', () => {
    expect(mensagemDaExclusao({ message: 'move_target_not_found' })).toBe(
      'O departamento de destino não existe mais. Escolha outro.',
    );
    expect(mensagemDaExclusao({ message: 'department_not_found' })).toBe(
      'Este departamento não existe mais. Atualize a lista.',
    );
  });

  it('a recusa do índice único de conversa de departamento é explicada', () => {
    expect(mensagemDaExclusao({ message: 'move_target_already_has_department_conversation' })).toContain(
      'só uma pode existir por departamento',
    );
  });

  it('erro desconhecido cai na genérica', () => {
    expect(mensagemDaExclusao({ message: 'connection reset' })).toBe(
      'Não foi possível excluir o departamento. Tente de novo.',
    );
  });
});
