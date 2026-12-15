import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: h.rpc } }));
vi.mock('@/hooks/ui/use-toast', () => ({ toast: h.toast }));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

import { useSincronizarPromessas } from '../useSincronizarPromessas';
import { contactNotesKey } from '../useContactNotes';
import { conversationTabCountsKey } from '@/hooks/chat/useConversationTabCounts';

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(qc, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useSincronizarPromessas('c1'), { wrapper });
  return { result, invalidate };
}

describe('useSincronizarPromessas (IA-093)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('chama a RPC só com o contact_id e invalida notas e contadores das abas', async () => {
    h.rpc.mockResolvedValue({ data: 2, error: null });
    const { result, invalidate } = setup();

    await act(async () => { await result.current.mutateAsync(); });

    expect(h.rpc).toHaveBeenCalledWith('sincronizar_promessas_da_memoria', { p_contact_id: 'c1' });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: contactNotesKey('c1', 'u1') });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: conversationTabCountsKey('c1') });
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: '2 promessas importadas' }));
  });

  it('resposta 0 avisa "Nenhuma promessa nova"', async () => {
    h.rpc.mockResolvedValue({ data: 0, error: null });
    const { result } = setup();

    await act(async () => { await result.current.mutateAsync(); });

    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Nenhuma promessa nova' }));
  });

  it('erro da RPC mostra toast destrutivo e não invalida o cache', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'fora do escopo', code: '42501' } });
    const { result, invalidate } = setup();

    await act(async () => { await result.current.mutateAsync().catch(() => undefined); });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Erro ao importar promessas', variant: 'destructive' }));
    expect(invalidate).not.toHaveBeenCalled();
  });
});
