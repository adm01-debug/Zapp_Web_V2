// DASH-085 — "Enviar agora" distingue enviado, parcial, já enviado no ciclo e
// dono sem permissão, em vez de anunciar "Relatório enviado" para tudo.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const { invokeMock, rpcMock, toastMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  rpcMock: vi.fn(),
  toastMock: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

vi.mock('sonner', () => ({ toast: toastMock }));

// DASH-017: a chave do cache leva o usuário logado.
const h = vi.hoisted(() => ({ userId: 'user-1' as string | null }));
vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: h.userId ? { id: h.userId } : null }),
}));

/** Cliente alternativo usado pelos testes de DASH-087 (que precisam gravar as chamadas). */
const supabaseBox = vi.hoisted(() => ({ override: null as unknown }));

vi.mock('@/integrations/supabase/client', () => {
  const builder = {
    select: () => builder,
    order: () => Promise.resolve({ data: [], error: null }),
  };
  return {
    supabase: {
      from: (...args: unknown[]) =>
        (supabaseBox.override as { from: (...a: unknown[]) => unknown } | null)?.from(...args) ?? builder,
      functions: { invoke: invokeMock },
      rpc: (...args: unknown[]) => rpcMock(...args),
    },
  };
});

import { useScheduledReportConfigs, scheduledReportsQueryKey } from '../useScheduledReportConfigs';

/** Erro de HTTP como o supabase-js entrega (FunctionsHttpError com `context`). */
function httpError(status: number, body: unknown) {
  const err = new Error('Edge Function returned a non-2xx status code') as Error & { context: unknown };
  err.context = { status, clone: () => ({ json: () => Promise.resolve(body) }) };
  return err;
}

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const invalidate = vi.spyOn(qc, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useScheduledReportConfigs(), { wrapper });
  return { ...hook, invalidate };
}

async function send(result: ReturnType<typeof setup>['result']) {
  await act(async () => {
    await result.current.sendNow.mutateAsync('cfg-1').catch(() => undefined);
  });
}

describe('useScheduledReportConfigs.sendNow (DASH-085)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.userId = 'user-1';
  });

  it('sent → toast de sucesso e chama a edge com o configId', async () => {
    invokeMock.mockResolvedValue({ data: { success: true, status: 'sent', delivered: 2, total: 2 }, error: null });
    const { result, invalidate } = setup();
    await send(result);
    expect(invokeMock).toHaveBeenCalledWith('send-scheduled-report', { body: { configId: 'cfg-1' } });
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Relatório enviado'));
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: scheduledReportsQueryKey('user-1') });
  });

  it('partial (207, success:false) → aviso com entregues/total, sem erro', async () => {
    invokeMock.mockResolvedValue({
      data: { success: false, status: 'partial', delivered: 1, total: 3, error: 'Falha no envio para um ou mais destinatários' },
      error: null,
    });
    const { result } = setup();
    await send(result);
    await waitFor(() => expect(toastMock.warning).toHaveBeenCalledWith('Enviado para 1 de 3 destinatários'));
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it('duplicate (200) → informa que já foi enviado no ciclo, sem anunciar envio', async () => {
    invokeMock.mockResolvedValue({
      data: { success: true, status: 'duplicate', deduplicated: true, reason: 'already_sent', delivered: 0, total: 0 },
      error: null,
    });
    const { result } = setup();
    await send(result);
    await waitFor(() => expect(toastMock.info).toHaveBeenCalledWith('Este relatório já foi enviado neste ciclo'));
    expect(toastMock.success).not.toHaveBeenCalled();
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it('forbidden (403) → erro claro lido do corpo do erro HTTP', async () => {
    invokeMock.mockResolvedValue({
      data: null,
      error: httpError(403, {
        success: false,
        status: 'forbidden',
        error: 'O criador deste relatório não tem mais permissão de envio',
      }),
    });
    const { result, invalidate } = setup();
    await send(result);
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith('O criador deste relatório não tem mais permissão de envio'),
    );
    expect(toastMock.success).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: scheduledReportsQueryKey('user-1') });
  });

  it('inativa (409 duplicate) → erro dizendo que nada foi enviado', async () => {
    invokeMock.mockResolvedValue({
      data: null,
      error: httpError(409, { success: false, status: 'duplicate', reason: 'inactive' }),
    });
    const { result } = setup();
    await send(result);
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith('Relatório inativo ou inexistente; nada foi enviado'),
    );
  });

  it('falha total (502) → mostra a mensagem da edge', async () => {
    invokeMock.mockResolvedValue({
      data: null,
      error: httpError(502, { success: false, status: 'failed', error: 'Falha no envio para todos os destinatários' }),
    });
    const { result } = setup();
    await send(result);
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('Falha no envio para todos os destinatários'));
  });

  it('erro de rede (sem corpo) → propaga a mensagem original', async () => {
    invokeMock.mockResolvedValue({ data: null, error: new Error('Failed to fetch') });
    const { result } = setup();
    await send(result);
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('Failed to fetch'));
    expect(toastMock.success).not.toHaveBeenCalled();
  });
});

describe('useScheduledReportConfigs — cache por usuário (DASH-017)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('a chave do cache carrega o usuário logado (ninguém vê a lista de outro)', () => {
    expect(scheduledReportsQueryKey('user-1')).toEqual(['scheduled-reports', 'user-1']);
    expect(scheduledReportsQueryKey('user-1')).not.toEqual(scheduledReportsQueryKey('user-2'));
    // Sessão encerrada não herda a chave de ninguém.
    expect(scheduledReportsQueryKey(null)).toEqual(['scheduled-reports', 'anon']);
  });

  it('a leitura e a invalidação usam a chave do usuário da sessão', async () => {
    h.userId = 'user-2';
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(qc, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useScheduledReportConfigs(), { wrapper });
    await act(async () => {
      await result.current.sendNow.mutateAsync('cfg-1').catch(() => undefined);
    });
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: scheduledReportsQueryKey('user-2') }),
    );
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['scheduled-reports'] });
  });
});

// DASH-087 — reativar recalcula o próximo envio e excluir confere as linhas afetadas.
describe('useScheduledReportConfigs (DASH-087)', () => {
  type Chamada = { tabela: string; acao: string; payload?: unknown; id?: string; colunas?: string };
  let chamadas: Chamada[];

  /** Builder mínimo que registra o que o hook pediu ao PostgREST. */
  function mockSupabase(deleteRows: Array<{ id: string }>) {
    chamadas = [];
    const builder = (tabela: string) => {
      const registro: Chamada = { tabela, acao: '' };
      chamadas.push(registro);
      const b: Record<string, unknown> = {
        select: (colunas?: string) => { registro.colunas = colunas; return b; },
        order: () => Promise.resolve({ data: [], error: null }),
        update: (payload: unknown) => { registro.acao = 'update'; registro.payload = payload; return b; },
        delete: () => { registro.acao = 'delete'; return b; },
        eq: (_col: string, id: string) => { registro.id = id; return b; },
        then: (resolve: (v: unknown) => unknown) =>
          Promise.resolve({ data: registro.acao === 'delete' ? deleteRows : null, error: null }).then(resolve),
      };
      return b;
    };
    return { from: (tabela: string) => builder(tabela) };
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    supabaseBox.override = null;
  });

  it('reativar grava novo next_send_at (o antigo mandaria o cron disparar na hora)', async () => {
    supabaseBox.override = mockSupabase([]);
    const { result } = setup();
    await act(async () => {
      await result.current.toggleActive.mutateAsync({ id: 'cfg-1', isActive: false, frequency: 'weekly' });
    });
    const update = chamadas.find((c) => c.acao === 'update');
    expect(update?.payload).toMatchObject({ is_active: true });
    const next = (update?.payload as { next_send_at?: string }).next_send_at;
    expect(typeof next).toBe('string');
    expect(new Date(next as string).getTime()).toBeGreaterThan(Date.now());
  });

  it('pausar não reescreve a data do próximo envio', async () => {
    supabaseBox.override = mockSupabase([]);
    const { result } = setup();
    await act(async () => {
      await result.current.toggleActive.mutateAsync({ id: 'cfg-1', isActive: true, frequency: 'weekly' });
    });
    const update = chamadas.find((c) => c.acao === 'update');
    expect(update?.payload).toEqual({ is_active: false });
  });

  it('excluir que não removeu linha (RLS/id inexistente) vira erro, não sucesso', async () => {
    supabaseBox.override = mockSupabase([]);
    const { result } = setup();
    await act(async () => {
      await result.current.deleteConfig.mutateAsync('cfg-1').catch(() => undefined);
    });
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith('Relatório não encontrado ou sem permissão para excluir'),
    );
    expect(toastMock.success).not.toHaveBeenCalledWith('Relatório removido');
    expect(chamadas.find((c) => c.acao === 'delete')?.colunas).toBe('id');
  });

  it('excluir que removeu a linha confirma a remoção', async () => {
    supabaseBox.override = mockSupabase([{ id: 'cfg-1' }]);
    const { result } = setup();
    await act(async () => {
      await result.current.deleteConfig.mutateAsync('cfg-1');
    });
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Relatório removido'));
  });
});

describe('useScheduledReportConfigs.releaseClaim (DASH-084)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.userId = 'user-1';
  });

  async function release(result: ReturnType<typeof setup>['result']) {
    await act(async () => {
      await result.current.releaseClaim.mutateAsync('cfg-1').catch(() => undefined);
    });
  }

  it('chama a RPC com o config id, invalida a lista e avisa o sucesso', async () => {
    rpcMock.mockResolvedValue({ data: { released: true }, error: null });
    const { result, invalidate } = setup();
    await release(result);
    expect(rpcMock).toHaveBeenCalledWith('release_scheduled_report_claim', { p_config_id: 'cfg-1' });
    await waitFor(() => expect(toastMock.success).toHaveBeenCalled());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: scheduledReportsQueryKey('user-1') });
  });

  it('config inexistente (released:false) vira erro, não sucesso', async () => {
    rpcMock.mockResolvedValue({ data: { released: false }, error: null });
    const { result } = setup();
    await release(result);
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('Relatório não encontrado; nada foi liberado'));
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it('erro da RPC (sem permissão) mostra a mensagem do banco', async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error('Sem permissao para liberar relatorio agendado.') });
    const { result } = setup();
    await release(result);
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('Sem permissao para liberar relatorio agendado.'));
  });
});
