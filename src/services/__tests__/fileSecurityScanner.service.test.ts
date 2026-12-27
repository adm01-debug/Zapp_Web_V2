import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: mocks.invoke } },
}));

import { FileSecurityError, scanFileForSecurity } from '../fileSecurityScanner.service';

const arquivo = () => new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'application/pdf' });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('scanFileForSecurity (E019)', () => {
  it('envia só os bytes do arquivo, sem nome nem caminho', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { veredito: 'limpo', liberado: true, motivo: null, analise_id: null }, error: null });
    const anexo = arquivo();
    await scanFileForSecurity(anexo);

    expect(mocks.invoke).toHaveBeenCalledWith('file-security-scanner', { body: anexo });
  });

  it('informa a conversa na chamada, para o registro de bloqueio', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { veredito: 'limpo', liberado: true, motivo: null, analise_id: null }, error: null });
    const anexo = arquivo();
    await scanFileForSecurity(anexo, 'c-1');

    expect(mocks.invoke).toHaveBeenCalledWith('file-security-scanner?contact_id=c-1', { body: anexo });
  });

  it('veredito limpo libera', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { veredito: 'limpo', liberado: true, motivo: null, analise_id: null }, error: null });
    await expect(scanFileForSecurity(arquivo())).resolves.toMatchObject({ veredito: 'limpo', liberado: true });
  });

  it('veredito não liberado lança FileSecurityError com o motivo da edge', async () => {
    mocks.invoke.mockResolvedValueOnce({
      data: { veredito: 'malicioso', liberado: false, motivo: 'bloqueado', analise_id: 'a1' },
      error: null,
    });
    await expect(scanFileForSecurity(arquivo())).rejects.toMatchObject({ veredito: 'malicioso', liberado: false, message: 'bloqueado' });
  });

  it('HTTP 422 vira bloqueio, não erro técnico', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: null, error: Object.assign(new Error('edge'), { context: { status: 422 } }) });
    await expect(scanFileForSecurity(arquivo())).rejects.toBeInstanceOf(FileSecurityError);
  });

  it('falha de rede bloqueia (falha fechada)', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: null, error: new Error('network') });
    await expect(scanFileForSecurity(arquivo())).rejects.toMatchObject({ veredito: 'erro_tecnico', liberado: false });
  });

  it('resposta fora do contrato bloqueia', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { veredito: 'limpo' }, error: null });
    await expect(scanFileForSecurity(arquivo())).rejects.toMatchObject({ veredito: 'erro_tecnico' });
  });
});
