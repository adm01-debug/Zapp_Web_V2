import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

// `run_automations` encerra com `config.reason`; sem ele o padrão do executor é
// recusado por `close_conversation_atomic` e a conversa fica aberta. O editor não
// tem campo de motivo, então a gravação precisa preenchê-lo.

const { insert, update } = vi.hoisted(() => ({ insert: vi.fn(), update: vi.fn() }));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
      insert: (payload: unknown) => {
        insert(payload);
        return { select: () => ({ single: () => Promise.resolve({ data: {}, error: null }) }) };
      },
      update: (payload: unknown) => {
        update(payload);
        return { eq: () => Promise.resolve({ error: null }) };
      },
    }),
  },
}));

import { useAutomations } from '../useAutomations';
import { filterActionConfig } from '../automationConstants';

function renderAutomations() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderHook(() => useAutomations(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  }).result;
}

const close = { type: 'close_conversation', config: {} };
const closeResolved = { type: 'close_conversation', config: { reason: 'resolved' } };

describe('useAutomations — motivo de encerramento da ação "Fechar Conversa"', () => {
  beforeEach(() => {
    insert.mockReset();
    update.mockReset();
  });

  it('criação (e duplicação) grava reason="resolved" sem mexer nas outras ações', async () => {
    const result = renderAutomations();
    const message = { type: 'send_message', config: { message: 'Tchau' } };

    await act(() => result.current.createMutation.mutateAsync({ actions: [message, close] }));

    expect(insert.mock.calls[0][0].actions).toEqual([message, closeResolved]);
  });

  it('edição grava reason="resolved" e preserva um motivo já existente', async () => {
    const result = renderAutomations();
    const spam = { type: 'close_conversation', config: { reason: 'spam' } };

    await act(() => result.current.updateMutation.mutateAsync({ id: 'a1', actions: [close, spam] }));

    expect(update.mock.calls[0][0].actions).toEqual([closeResolved, spam]);
  });

  it('gatilho de inatividade grava reason="inactivity" (sem pesquisa de satisfação)', async () => {
    const result = renderAutomations();

    await act(() => result.current.createMutation.mutateAsync({ trigger_type: 'time_inactive', actions: [close] }));

    expect(insert.mock.calls[0][0].actions).toEqual([{ type: 'close_conversation', config: { reason: 'inactivity' } }]);
  });

  it('ligar/desligar não injeta actions no update', async () => {
    const result = renderAutomations();

    await act(() => result.current.updateMutation.mutateAsync({ id: 'a1', is_active: false }));

    expect(update.mock.calls[0][0]).toEqual({ is_active: false });
  });

  it('trocar o tipo da ação remove reason', () => {
    expect(filterActionConfig('send_message', { reason: 'resolved' })).toEqual({});
  });
});
