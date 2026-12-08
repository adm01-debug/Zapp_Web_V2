/**
 * useSupervisorQueueActions — as ações do painel de prioridades do supervisor.
 *
 * O defeito: o porte da V3 trouxe a fila priorizada e as regras, mas não as
 * ações — o board seria só leitura. Antes da correção (vermelho): o hook não
 * existia.
 *
 * Mock só no cliente Supabase: o hook real roda e o teste confere o `update` em
 * `contacts` e a invalidação das chaves que leem `assigned_to`.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';

const h = vi.hoisted(() => ({
  update: vi.fn(),
  match: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({ update: h.update }),
  },
}));
vi.mock('sonner', () => ({ toast: { success: h.toastSuccess, error: h.toastError } }));

import { useSupervisorQueueActions } from '../useSupervisorQueueActions';
import { createTestQueryClient } from '@/test/mocks/queryClient';

const CONTATO = '11111111-1111-4111-8111-111111111111';
const AGENTE = '22222222-2222-4222-8222-222222222222';
const FILA = '33333333-3333-4333-8333-333333333333';

let invalidar: ReturnType<typeof vi.fn>;

function montar() {
  const client = createTestQueryClient();
  invalidar = vi.fn().mockResolvedValue(undefined);
  client.invalidateQueries = invalidar as never;
  const wrapper = ({ children }: { children: ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
  return renderHook(() => useSupervisorQueueActions(), { wrapper });
}

beforeEach(() => {
  h.update.mockReset().mockReturnValue({ match: h.match });
  h.match.mockReset().mockResolvedValue({ error: null });
  h.toastSuccess.mockClear();
  h.toastError.mockClear();
});

describe('useSupervisorQueueActions', () => {
  it('dá a conversa a outro atendente e invalida as chaves que leem assigned_to', async () => {
    const { result } = montar();

    await act(async () => {
      await result.current.assignAgent(CONTATO, AGENTE);
    });

    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ assigned_to: AGENTE }),
    );
    expect(h.match).toHaveBeenCalledWith({ id: CONTATO });
    expect(h.toastSuccess).toHaveBeenCalledWith('Conversa redirecionada');
    await waitFor(() => expect(invalidar).toHaveBeenCalled());
    expect(invalidar.mock.calls.map((c) => c[0].queryKey)).toContainEqual(['contacts-search']);
  });

  it('mover de fila limpa o atendente (a conversa volta a ser distribuída)', async () => {
    const { result } = montar();

    await act(async () => {
      await result.current.moveQueue(CONTATO, FILA);
    });

    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ queue_id: FILA, assigned_to: null }),
    );
    expect(h.toastSuccess).toHaveBeenCalledWith('Conversa movida para a fila');
  });

  it('desatribuir sem fila nova apenas zera o atendente', async () => {
    const { result } = montar();

    await act(async () => {
      await result.current.assignAgent(CONTATO, null);
    });

    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ assigned_to: null }),
    );
    expect(h.toastSuccess).toHaveBeenCalledWith('Conversa desatribuída');
  });

  it('falha do servidor vira aviso na tela, sem derrubar a tela', async () => {
    h.match.mockResolvedValue({ error: { message: 'RLS negou' } });
    const { result } = montar();

    await act(async () => {
      await result.current.assignAgent(CONTATO, AGENTE);
    });

    expect(h.toastError).toHaveBeenCalledWith('Erro ao redirecionar conversa');
    expect(h.toastSuccess).not.toHaveBeenCalled();
    expect(invalidar).not.toHaveBeenCalled();
    expect(result.current.isPending).toBe(false);
  });
});
