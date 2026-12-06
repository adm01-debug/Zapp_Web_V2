import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';
import { useContactBlock } from '../useContactBlock';

/**
 * `contacts.blocked_at` + RPC `set_contact_blocked` existiam no banco desde
 * 12/10/2026 (migration 20261012213900) sem nenhuma tela: em produção,
 * `count(blocked_at) = 0` em 5.479 contatos. Estes testes travam o contrato que
 * a tela passa a usar — argumentos da RPC, estado vindo da resposta do servidor
 * e erro de permissão subindo em vez de virar "não bloqueado".
 */
const h = vi.hoisted(() => {
  const state = {
    blockedAt: null as string | null,
    selectError: null as { message: string; code?: string } | null,
    rpcError: null as { message: string; code?: string } | null,
    rpcReturn: null as string | null,
  };
  const maybeSingle = vi.fn(async () => ({
    data: state.selectError ? null : { blocked_at: state.blockedAt },
    error: state.selectError,
  }));
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const rpc = vi.fn(async () => ({ data: state.rpcReturn, error: state.rpcError }));
  return { state, from, select, eq, maybeSingle, rpc };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: h.from, rpc: h.rpc },
}));

describe('useContactBlock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.state.blockedAt = null;
    h.state.selectError = null;
    h.state.rpcError = null;
    h.state.rpcReturn = null;
  });

  it('lê blocked_at do contato e diz que está bloqueado', async () => {
    h.state.blockedAt = '2026-12-06T10:00:00Z';
    const { result } = renderHook(() => useContactBlock('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isBlocked).toBe(true));
    expect(result.current.blockedAt).toBe('2026-12-06T10:00:00Z');
    expect(h.from).toHaveBeenCalledWith('contacts');
    expect(h.select).toHaveBeenCalledWith('blocked_at');
    expect(h.eq).toHaveBeenCalledWith('id', 'c1');
  });

  it('contato sem carimbo não aparece como bloqueado', async () => {
    const { result } = renderHook(() => useContactBlock('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isBlocked).toBe(false);
    expect(result.current.blockedAt).toBeNull();
  });

  it('sem contactId não consulta o banco', async () => {
    renderHook(() => useContactBlock(undefined), { wrapper: TestQueryWrapper });
    await new Promise((r) => setTimeout(r, 0));
    expect(h.from).not.toHaveBeenCalled();
  });

  it('bloquear chama a RPC com os argumentos do contrato e guarda o instante do servidor', async () => {
    h.state.rpcReturn = '2026-12-06T11:22:33Z';
    const { result } = renderHook(() => useContactBlock('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => { await result.current.registrarBloqueio(true); });
    expect(h.rpc).toHaveBeenCalledWith('set_contact_blocked', {
      p_contact_id: 'c1',
      p_blocked: true,
    });
    await waitFor(() => expect(result.current.blockedAt).toBe('2026-12-06T11:22:33Z'));
    expect(result.current.isBlocked).toBe(true);
  });

  it('desbloquear volta o estado para não bloqueado', async () => {
    h.state.blockedAt = '2026-12-06T10:00:00Z';
    const { result } = renderHook(() => useContactBlock('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isBlocked).toBe(true));
    h.state.rpcReturn = null;
    await act(async () => { await result.current.registrarBloqueio(false); });
    expect(h.rpc).toHaveBeenCalledWith('set_contact_blocked', {
      p_contact_id: 'c1',
      p_blocked: false,
    });
    await waitFor(() => expect(result.current.isBlocked).toBe(false));
  });

  it('erro de permissão na RPC sobe para o chamador (não vira sucesso silencioso)', async () => {
    h.state.rpcError = { message: 'insufficient_privilege', code: '42501' };
    const { result } = renderHook(() => useContactBlock('c1'), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await expect(
      act(async () => { await result.current.registrarBloqueio(true); }),
    ).rejects.toMatchObject({ code: '42501' });
    expect(result.current.isBlocked).toBe(false);
  });
});
