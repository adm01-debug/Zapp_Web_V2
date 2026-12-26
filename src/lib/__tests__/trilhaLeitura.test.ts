import { describe, it, expect, vi, beforeEach } from 'vitest';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import {
  registrarLeituraEmLote,
  ZAPP_BULK_READ_LIMIT,
  ZAPP_BULK_READ_HARD_CAP,
} from '../trilhaLeitura';

describe('ZAPP-11 trilha de leitura em lote', () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it('nao registra leitura no limiar ou abaixo dele', async () => {
    await expect(registrarLeituraEmLote('contacts', ZAPP_BULK_READ_LIMIT)).resolves.toBeNull();
    await expect(registrarLeituraEmLote('contacts', 1)).resolves.toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('registra leitura acima do limiar com a origem rest', async () => {
    rpc.mockResolvedValue({ data: 42, error: null });
    await expect(registrarLeituraEmLote('messages', 80)).resolves.toBe(42);
    expect(rpc).toHaveBeenCalledWith('registrar_leitura_em_lote', {
      p_tabela: 'messages',
      p_linhas: 80,
      p_origem: 'rest',
    });
  });

  it('nunca manda volume acima do teto real aceito pela RPC', async () => {
    rpc.mockResolvedValue({ data: 7, error: null });
    await registrarLeituraEmLote('contacts', 500);
    expect(rpc).toHaveBeenCalledWith('registrar_leitura_em_lote', {
      p_tabela: 'contacts',
      p_linhas: ZAPP_BULK_READ_HARD_CAP,
      p_origem: 'rest',
    });
  });

  it('erro devolvido pela RPC nao derruba a tela', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    await expect(registrarLeituraEmLote('profiles', 60)).resolves.toBeNull();
  });
});
