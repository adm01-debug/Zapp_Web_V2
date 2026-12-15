import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

// TRA-005 / item 66 do BACKLOG_VERIFICADO:
//   "Excluir conexão pode esconder falha na GO e apagar o vínculo local".
// Audit ZAPP-15: excluir virou desativar — o vínculo local NUNCA é apagado; ele
// fica com `removed_at` e sai das listas. As provas passaram a exigir que nada
// use `delete()` e que o arquivamento só aconteça com o estado certo na tela.
const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn(),
  order: vi.fn(),
  deleteFn: vi.fn(),
  updateFn: vi.fn(),
  updateEq: vi.fn(),
  updateIs: vi.fn(),
  eq: vi.fn(),
  channel: vi.fn(),
  toast: vi.fn(),
  deleteInstance: vi.fn(),
  disconnectInstance: vi.fn(),
  logError: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => mocks.from(...args),
    channel: (...args: unknown[]) => mocks.channel(...args),
    removeChannel: vi.fn(),
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({
  toast: (...args: unknown[]) => mocks.toast(...args),
}));

vi.mock('@/lib/logger', () => ({
  log: {
    error: (...args: unknown[]) => mocks.logError(...args),
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  },
  getLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

// Mock do hook da Evolution API: é ele quem rejeita quando a GO recusa a
// exclusão (withToast relança o erro de callApi — ver useEvolutionApiCore).
vi.mock('@/hooks/integrations/useEvolutionApi', () => ({
  useEvolutionApi: () => ({
    isLoading: false,
    createConnection: vi.fn(),
    connectInstance: vi.fn(),
    getInstanceStatus: vi.fn(),
    disconnectInstance: vi.fn(),
    deleteInstance: (...args: unknown[]) => mocks.deleteInstance(...args),
    disconnectInstance: (...args: unknown[]) => mocks.disconnectInstance(...args),
  }),
}));

import { useConnectionsManager, type WhatsAppConnection } from '@/hooks/inbox/useConnectionsManager';

const CONNECTION: WhatsAppConnection = {
  id: 'c1',
  name: 'Vendas',
  phone_number: '5511999999999',
  instance_id: 'inst-1',
  status: 'connected',
  qr_code: null,
  is_default: true,
  created_at: '2026-10-05T00:00:00.000Z',
};

function toastTitles(): (string | undefined)[] {
  return mocks.toast.mock.calls.map((call) => (call[0] as { title?: string }).title);
}

async function mount() {
  const { result } = renderHook(() => useConnectionsManager());
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result;
}

beforeEach(() => {
  vi.clearAllMocks();
  // Audit ZAPP-15: a listagem filtra desativadas com `.is('removed_at', null)`.
  mocks.select.mockReturnValue({ is: () => ({ order: mocks.order }), order: mocks.order });
  mocks.order.mockResolvedValue({ data: [CONNECTION], error: null });
  mocks.eq.mockResolvedValue({ error: null });
  mocks.updateFn.mockReturnValue({ eq: mocks.updateEq });
  mocks.updateEq.mockReturnValue({ is: mocks.updateIs });
  mocks.updateIs.mockResolvedValue({ error: null });
  mocks.from.mockImplementation(() => ({
    select: mocks.select,
    delete: mocks.deleteFn,
    update: mocks.updateFn,
  }));
  mocks.channel.mockImplementation(() => ({ on: () => ({ subscribe: () => ({}) }) }));
  mocks.deleteInstance.mockResolvedValue({ ok: true });
  mocks.disconnectInstance.mockResolvedValue({ ok: true });
});

describe('useConnectionsManager.handleDelete (TRA-005)', () => {
  it('não perde o vínculo local quando a GO recusa encerrar a sessão', async () => {
    mocks.disconnectInstance.mockRejectedValue(new Error('Evolution GO recusou a desconexao'));
    const result = await mount();

    await act(async () => {
      await result.current.handleDelete(CONNECTION);
    });

    expect(mocks.disconnectInstance).toHaveBeenCalledWith('inst-1');
    // Nenhum caminho apaga a linha: o vínculo é arquivado, nunca removido.
    expect(mocks.deleteFn).not.toHaveBeenCalled();
    expect(mocks.updateEq).toHaveBeenCalledWith('id', 'c1');
    expect(mocks.updateIs).toHaveBeenCalledWith('removed_at', null);
    expect(mocks.updateFn).toHaveBeenCalledWith(expect.objectContaining({ status: 'disconnected' }));
  });

  it('marca desativação pendente quando o banco recusa o arquivamento do vínculo', async () => {
    mocks.disconnectInstance.mockResolvedValue({ ok: true });
    mocks.updateIs.mockResolvedValue({ error: { message: 'permission denied' } });
    const result = await mount();

    await act(async () => {
      await result.current.handleDelete(CONNECTION);
    });

    expect(mocks.disconnectInstance).toHaveBeenCalledWith('inst-1');
    expect(mocks.deleteFn).not.toHaveBeenCalled();
    expect(toastTitles()).toContain('Desativacao pendente');
    expect(toastTitles()).not.toContain('Conexao desativada');
    // Nada some da tela quando o banco recusa.
    expect(result.current.connections.map((c) => c.id)).toContain('c1');
  });

  it('confirma a desativação só quando a GO e o arquivamento local saem', async () => {
    mocks.disconnectInstance.mockResolvedValue({ ok: true });
    mocks.updateIs.mockResolvedValue({ error: null });
    const result = await mount();

    await act(async () => {
      await result.current.handleDelete(CONNECTION);
    });

    expect(mocks.disconnectInstance).toHaveBeenCalledWith('inst-1');
    expect(mocks.deleteFn).not.toHaveBeenCalled();
    expect(toastTitles()).toContain('Conexao desativada');
    expect(toastTitles()).not.toContain('Desativacao pendente');
    expect(result.current.connections.map((c) => c.id)).not.toContain('c1');
  });

  it('linha órfã sem instance_id: arquiva só o vínculo local, sem chamar a GO', async () => {
    const orphan: WhatsAppConnection = { ...CONNECTION, instance_id: null };
    const result = await mount();

    await act(async () => {
      await result.current.handleDelete(orphan);
    });

    expect(mocks.deleteInstance).not.toHaveBeenCalled();
    expect(mocks.deleteFn).not.toHaveBeenCalled();
    expect(mocks.updateEq).toHaveBeenCalledWith('id', 'c1');
    expect(toastTitles()).toContain('Conexao desativada');
  });
});
