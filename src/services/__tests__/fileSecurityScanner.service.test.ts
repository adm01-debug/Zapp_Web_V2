import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: mocks.invoke } },
}));

<<<<<<< HEAD
import { FILE_SECURITY_CONTRACT, FileSecurityError, scanFileForSecurity } from '../fileSecurityScanner.service';
=======
import { FileSecurityError, scanFileForSecurity } from '../fileSecurityScanner.service';
>>>>>>> origin/main

const arquivo = () => new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'application/pdf' });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('scanFileForSecurity (E019)', () => {
<<<<<<< HEAD
  it('envia só contrato e carga, sem nome do arquivo nem caminho', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { veredito: 'limpo', liberado: true, motivo: null, analise_id: null }, error: null });
    await scanFileForSecurity(arquivo());

    expect(mocks.invoke).toHaveBeenCalledWith('file-security-scanner', {
      body: { contract: FILE_SECURITY_CONTRACT, data_base64: btoa(String.fromCharCode(1, 2, 3, 4)) },
    });
    const corpo = mocks.invoke.mock.calls[0][1].body as Record<string, unknown>;
    expect(Object.keys(corpo).sort()).toEqual(['contract', 'data_base64']);
=======
  it('envia só os bytes do arquivo, sem nome nem caminho', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { veredito: 'limpo', liberado: true, motivo: null, analise_id: null }, error: null });
    const anexo = arquivo();
    await scanFileForSecurity(anexo);

    expect(mocks.invoke).toHaveBeenCalledWith('file-security-scanner', { body: anexo });
>>>>>>> origin/main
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
