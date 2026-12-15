/**
 * Contrato do hook da carga da equipe: UMA chamada à RPC `agent_workload()` (sem
 * argumentos), o mapa indexado por `profile_id`, `last_send_at` nulo preservado
 * como nulo (nunca uma data inventada) e o erro do banco repassado para a tela
 * decidir o rótulo.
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

import { useAgentWorkload } from '@/hooks/agents/useAgentWorkload';

describe('useAgentWorkload', () => {
  beforeEach(() => {
    h.state.calls = [];
    h.state.data = null;
    h.state.error = null;
  });

  it('chama a RPC agent_workload uma vez, sem argumentos, e indexa por profile_id', async () => {
    h.state.data = [
      { profile_id: 'p1', open_chats: 3, waiting_chats: 2, last_send_at: '2026-12-01T10:00:00Z' },
      { profile_id: 'p2', open_chats: 0, waiting_chats: 0, last_send_at: null },
    ];

    const { result } = renderHook(() => useAgentWorkload(), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(h.state.calls).toEqual([{ name: 'agent_workload', args: undefined }]);
    expect(result.current.workload.p1.waiting_chats).toBe(2);
    expect(result.current.workload.p1.open_chats).toBe(3);
    expect(result.current.workload.p1.last_send_at).toBe('2026-12-01T10:00:00Z');
    // Sem envio na janela é ausência de dado, não uma data qualquer.
    expect(result.current.workload.p2.last_send_at).toBeNull();
    // Atendente que não veio na resposta não vira zero silencioso.
    expect(result.current.workload.p3).toBeUndefined();
  });

  it('repassa o erro do banco e deixa o mapa vazio (a tela mostra indisponível)', async () => {
    h.state.error = { code: '42501', message: 'agent_workload: acesso restrito a admin ou supervisor' };

    const { result } = renderHook(() => useAgentWorkload(), { wrapper: TestQueryWrapper });
    await waitFor(() => expect(result.current.error).not.toBeNull());

    expect(result.current.workload).toEqual({});
  });
});
