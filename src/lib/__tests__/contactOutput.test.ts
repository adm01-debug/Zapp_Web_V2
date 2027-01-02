import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRpc = vi.fn();
const mockWriteText = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...a: unknown[]) => mockToastError(...a),
    success: (...a: unknown[]) => mockToastSuccess(...a),
  },
}));

vi.mock('@/lib/logger', () => ({
  getLogger: () => ({ error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() }),
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

import { copiarDadoDeContato, CONTATO_COPIA_BLOQUEADA } from '@/lib/contactOutput';

const semPolicy = () => mockRpc.mockImplementation((fn: string) => {
  if (fn === 'get_my_protection_policy') return Promise.resolve({ data: [], error: null });
  return Promise.resolve({ error: null });
});

const policy = (bloquear_copia: boolean) => mockRpc.mockImplementation((fn: string) => {
  if (fn === 'get_my_protection_policy') {
    return Promise.resolve({
      data: [{ bloquear_copia, bloquear_impressao: true, marca_dagua: true, mascarar_contato: true, limite_fichas_hora: 100, origem: 'padrao' }],
      error: null,
    });
  }
  return Promise.resolve({ error: null });
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(navigator, { clipboard: { writeText: mockWriteText } });
  mockWriteText.mockResolvedValue(undefined);
});

describe('copiarDadoDeContato (E191)', () => {
  it('sem permissão (bloquear_copia=true) nega: NÃO escreve na área de transferência e avisa', async () => {
    policy(true);
    const ok = await copiarDadoDeContato('11999998888', { kind: 'telefone', contatoId: 'c1' });
    expect(ok).toBe(false);
    expect(mockWriteText).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledWith(CONTATO_COPIA_BLOQUEADA);
    expect(mockRpc).not.toHaveBeenCalledWith('log_audit_event', expect.anything());
  });

  it('sem sessão / política ilegível (RPC devolve vazio) nega por padrão', async () => {
    semPolicy();
    const ok = await copiarDadoDeContato('a@b.com', { kind: 'email' });
    expect(ok).toBe(false);
    expect(mockWriteText).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledWith(CONTATO_COPIA_BLOQUEADA);
  });

  it('com permissão copia e grava trilha contact_data_copied', async () => {
    policy(false);
    const ok = await copiarDadoDeContato('a@b.com', { kind: 'email', contatoId: 'c1' });
    expect(ok).toBe(true);
    expect(mockWriteText).toHaveBeenCalledWith('a@b.com');
    expect(mockRpc).toHaveBeenCalledWith('log_audit_event', expect.objectContaining({
      p_action: 'contact_data_copied',
      p_entity_type: 'contact',
      p_entity_id: 'c1',
      p_details: { kind: 'email' },
    }));
    expect(mockToastSuccess).toHaveBeenCalled();
  });

  it('erro na leitura da política nega (fail-closed)', async () => {
    mockRpc.mockRejectedValue(new Error('offline'));
    const ok = await copiarDadoDeContato('11999998888', { kind: 'telefone' });
    expect(ok).toBe(false);
    expect(mockWriteText).not.toHaveBeenCalled();
  });

  it('erro na trilha não impede a cópia já autorizada', async () => {
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_my_protection_policy') {
        return Promise.resolve({ data: [{ bloquear_copia: false, bloquear_impressao: true, marca_dagua: true, mascarar_contato: true, limite_fichas_hora: 100, origem: 'padrao' }], error: null });
      }
      return Promise.reject(new Error('trilha fora'));
    });
    const ok = await copiarDadoDeContato('a@b.com', { kind: 'email' });
    expect(ok).toBe(true);
    expect(mockWriteText).toHaveBeenCalledWith('a@b.com');
  });

  it('dois cliques ao mesmo tempo com política liberada copiam os dois', async () => {
    policy(false);
    const [a, b] = await Promise.all([
      copiarDadoDeContato('a@b.com', { kind: 'email' }),
      copiarDadoDeContato('11999998888', { kind: 'telefone' }),
    ]);
    expect(a).toBe(true);
    expect(b).toBe(true);
    expect(mockWriteText).toHaveBeenCalledTimes(2);
  });

  it('texto vazio ainda passa pelo gate e não grava trilha se a cópia falhar', async () => {
    policy(false);
    mockWriteText.mockRejectedValue(new Error('negado'));
    const ok = await copiarDadoDeContato('', { kind: 'telefone' });
    expect(ok).toBe(false);
    expect(mockRpc).not.toHaveBeenCalledWith('log_audit_event', expect.anything());
  });
});
