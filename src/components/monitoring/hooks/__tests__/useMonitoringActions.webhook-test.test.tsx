/**
 * Testes de `testWebhookDelivery` em `src/components/monitoring/hooks/useMonitoringActions.ts`.
 *
 * A fronteira dublada é o cliente Supabase (rede/banco); o CÓDIGO REAL do hook roda. O duplo
 * reproduz só o encadeamento do PostgREST usado aqui: `select().eq().maybeSingle()` e
 * `delete().eq().select()`.
 *
 * O caso que importa: o teste de webhook grava uma mensagem DE VERDADE na inbox de produção e
 * conta com o delete para limpá-la. `messages` tem GRANT DELETE para `authenticated` mas nenhuma
 * policy de DELETE, e nesse caso o PostgREST devolve sucesso com zero linhas afetadas — nunca um
 * erro. Por isso o hook olha as linhas afetadas, e não `error`: é a única forma de descobrir que a
 * mensagem continua lá.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

type RespostaDelete = { data: Array<{ id: string }> | null; error: unknown };

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  maybeSingle: vi.fn(),
  deleteResposta: { data: [] as Array<{ id: string }> | null, error: null } as RespostaDelete,
  deleteChamado: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  SUPABASE_URL: 'https://exemplo.supabase.co',
  supabase: {
    functions: { invoke: (...args: unknown[]) => mocks.invoke(...args) },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => mocks.maybeSingle() }) }),
      delete: () => ({
        eq: (_coluna: string, valor: unknown) => ({
          select: () => {
            mocks.deleteChamado(valor);
            return Promise.resolve(mocks.deleteResposta);
          },
        }),
      }),
    }),
  },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

import { useMonitoringActions } from '../useMonitoringActions';

describe('useMonitoringActions — testWebhookDelivery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.invoke.mockResolvedValue({ data: {}, error: null });
    mocks.maybeSingle.mockResolvedValue({ data: { id: 'msg-1' }, error: null });
    mocks.deleteResposta = { data: [{ id: 'msg-1' }], error: null };
  });

  it('avisa que a mensagem de teste continuou na inbox quando o delete não apaga nada', async () => {
    // RLS barrando o DELETE: PostgREST devolve sucesso com zero linhas, sem erro algum.
    mocks.deleteResposta = { data: [], error: null };
    const { result } = renderHook(() => useMonitoringActions(vi.fn()));

    await act(async () => {
      await result.current.testWebhookDelivery('PRINCIPAL');
    });

    expect(mocks.deleteChamado).toHaveBeenCalledWith('msg-1');
    // O webhook funcionou, então o status segue sucesso — mas o painel não pode mentir sobre a sobra.
    expect(result.current.webhookTest.status).toBe('success');
    expect(result.current.webhookTest.message).toContain('NÃO pôde ser apagada');
    expect(result.current.webhookTest.message).toContain('continua na inbox');
  });

  it('não avisa nada quando o delete apaga a mensagem de teste', async () => {
    const { result } = renderHook(() => useMonitoringActions(vi.fn()));

    await act(async () => {
      await result.current.testWebhookDelivery('PRINCIPAL');
    });

    expect(result.current.webhookTest.status).toBe('success');
    expect(result.current.webhookTest.message).toContain('Webhook processou');
    expect(result.current.webhookTest.message).not.toContain('continua na inbox');
  });

  it('não tenta apagar nada quando a mensagem nem chegou a persistir', async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useMonitoringActions(vi.fn()));

    await act(async () => {
      await result.current.testWebhookDelivery('PRINCIPAL');
    });

    expect(mocks.deleteChamado).not.toHaveBeenCalled();
    expect(result.current.webhookTest.status).toBe('error');
    expect(result.current.webhookTest.message).toBe('Mensagem não persistida');
  });

  it('trata `data` nulo do delete como mensagem que sobrou', async () => {
    // Defensivo: se o PostgREST devolver `data: null`, não dá para afirmar que apagou.
    mocks.deleteResposta = { data: null, error: null };
    const { result } = renderHook(() => useMonitoringActions(vi.fn()));

    await act(async () => {
      await result.current.testWebhookDelivery('PRINCIPAL');
    });

    expect(result.current.webhookTest.message).toContain('continua na inbox');
  });

  it('reporta falha quando a edge do webhook recusa a chamada', async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: new Error('edge fora do ar') });
    const { result } = renderHook(() => useMonitoringActions(vi.fn()));

    await act(async () => {
      await result.current.testWebhookDelivery('PRINCIPAL');
    });

    expect(mocks.deleteChamado).not.toHaveBeenCalled();
    expect(result.current.webhookTest.status).toBe('error');
    expect(result.current.webhookTest.message).toBe('Mensagem não persistida');
  });
});
