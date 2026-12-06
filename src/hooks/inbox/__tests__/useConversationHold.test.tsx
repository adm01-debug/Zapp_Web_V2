import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';
import { useConversationHold } from '../useConversationHold';

/**
 * Posse da conversa (IA-108): `hold_conversation`,
 * `release_conversation_ownership` e `conversation_owner` existiam no banco sem
 * nenhum chamador no app (`conversation_ownership` com 0 linhas em produção).
 * Estes testes travam o contrato que a tela passa a usar — a conexão vem do
 * contato, a posse é lida pela RPC e o erro de permissão sobe em vez de virar
 * "robô liberado".
 */
const h = vi.hoisted(() => {
  const state = {
    connectionId: 'conn-1' as string | null,
    owner: null as string | null,
    rpcError: null as { message: string; code?: string } | null,
    holdReturn: '2026-12-06T18:00:00Z' as string | null,
    releaseReturn: true as boolean,
  };
  const maybeSingle = vi.fn(async () => ({
    data: { whatsapp_connection_id: state.connectionId },
    error: null,
  }));
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const rpc = vi.fn(async (fn: string) => {
    if (state.rpcError) return { data: null, error: state.rpcError };
    if (fn === 'conversation_owner') return { data: state.owner, error: null };
    if (fn === 'hold_conversation') return { data: state.holdReturn, error: null };
    return { data: state.releaseReturn, error: null };
  });
  return { state, from, select, eq, maybeSingle, rpc };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: h.from, rpc: h.rpc },
}));

describe('useConversationHold', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.state.connectionId = 'conn-1';
    h.state.owner = null;
    h.state.rpcError = null;
    h.state.holdReturn = '2026-12-06T18:00:00Z';
    h.state.releaseReturn = true;
  });

  it('lê a conexão do contato e pergunta ao banco quem é o dono', async () => {
    const { result } = renderHook(() => useConversationHold('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(h.from).toHaveBeenCalledWith('contacts');
    expect(h.select).toHaveBeenCalledWith('whatsapp_connection_id');
    expect(h.eq).toHaveBeenCalledWith('id', 'c1');
    expect(h.rpc).toHaveBeenCalledWith('conversation_owner', {
      p_contact_id: 'c1',
      p_connection_id: 'conn-1',
    });
    expect(result.current.temConexao).toBe(true);
    expect(result.current.isHeld).toBe(false);
  });

  it('dono "agent" significa robô em silêncio', async () => {
    h.state.owner = 'agent';
    const { result } = renderHook(() => useConversationHold('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isHeld).toBe(true));
  });

  it('contato sem conexão não consulta a posse', async () => {
    h.state.connectionId = null;
    const { result } = renderHook(() => useConversationHold('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.temConexao).toBe(false);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('sem contactId não consulta nada', async () => {
    renderHook(() => useConversationHold(undefined), { wrapper: TestQueryWrapper });
    await new Promise((r) => setTimeout(r, 0));
    expect(h.from).not.toHaveBeenCalled();
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('pausar grava a posse pelos minutos pedidos e devolve o prazo do servidor', async () => {
    const { result } = renderHook(() => useConversationHold('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    let prazo: string | null = null;
    await act(async () => { prazo = await result.current.pausarRobo(30); });
    expect(h.rpc).toHaveBeenCalledWith('hold_conversation', { p_contact_id: 'c1', p_minutes: 30 });
    expect(prazo).toBe('2026-12-06T18:00:00Z');
  });

  it('pausar sem conexão devolve null em vez de fingir que gravou', async () => {
    h.state.holdReturn = null;
    const { result } = renderHook(() => useConversationHold('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    let prazo: string | null = 'x';
    await act(async () => { prazo = await result.current.pausarRobo(30); });
    expect(prazo).toBeNull();
  });

  it('liberar encerra a posse pelo contato (sem precisar da conexão)', async () => {
    h.state.owner = 'agent';
    const { result } = renderHook(() => useConversationHold('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isHeld).toBe(true));
    let liberou = false;
    await act(async () => { liberou = await result.current.liberarRobo(); });
    expect(h.rpc).toHaveBeenCalledWith('release_conversation_ownership', { p_contact_id: 'c1' });
    expect(liberou).toBe(true);
  });

  it('liberar sem posse registrada devolve false', async () => {
    h.state.releaseReturn = false;
    const { result } = renderHook(() => useConversationHold('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    let liberou = true;
    await act(async () => { liberou = await result.current.liberarRobo(); });
    expect(liberou).toBe(false);
  });

  it('erro de permissão na RPC sobe para o chamador', async () => {
    const { result } = renderHook(() => useConversationHold('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    h.state.rpcError = { message: 'contato fora do escopo do usuário', code: '42501' };
    await expect(
      act(async () => { await result.current.pausarRobo(30); }),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
