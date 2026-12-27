/**
 * E008 - falha de envio nao pode virar sucesso silencioso.
 *
 * Comportamentos provados:
 *  - a barra de envio e indeterminada (sem percentual) e o texto diz a fase real;
 *    nunca aparece "0%" parado durante o upload;
 *  - quando o upload falha, o erro fica na tela junto com o arquivo e a legenda,
 *    e "Enviar" reenvia o MESMO arquivo (nada e apagado).
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { FileUploader, type FileUploaderRef } from '../FileUploader';

const mocks = vi.hoisted(() => ({
  toastInfo: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  upload: vi.fn(),
  getPublicUrl: vi.fn(),
  remove: vi.fn(),
  sendOutboundMessage: vi.fn(),
  scanFileForSecurity: vi.fn(),
}));

// O fluxo de upload passa pelo antivirus (E019) ANTES de gravar no bucket:
// useFileUploadLogic chama scanFileForSecurity, que faz
// supabase.functions.invoke('file-security-scanner'). O mock do client abaixo
// so declara `auth` e `storage`, entao sem este mock a chamada estoura com
// "Cannot read properties of undefined (reading 'invoke')" e os tres casos
// morrem por timeout antes de chegar na assercao. Mesmo padrao de
// useFileUploadLogic.test.tsx e FileUploader.retry-envio.test.tsx.
vi.mock('@/services/fileSecurityScanner.service', async () => {
  const real = await vi.importActual<typeof import('@/services/fileSecurityScanner.service')>('@/services/fileSecurityScanner.service');
  return { ...real, scanFileForSecurity: mocks.scanFileForSecurity };
});

vi.mock('sonner', () => ({
  toast: {
    info: mocks.toastInfo,
    success: mocks.toastSuccess,
    error: mocks.toastError,
    warning: vi.fn(),
  },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
    storage: {
      from: () => ({
        upload: mocks.upload,
        getPublicUrl: mocks.getPublicUrl,
        remove: mocks.remove,
      }),
    },
  },
}));

vi.mock('@/services/outbound-message.service', () => ({
  sendOutboundMessage: mocks.sendOutboundMessage,
}));

// O contrato aqui e o progresso/erro do envio, nao a checagem de bytes (U8), que tem
// teste proprio e exige leitura real de arquivo.
vi.mock('@/utils/whatsappFileTypes', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/utils/whatsappFileTypes')>();
  return { ...real, validateFileContent: () => Promise.resolve({ valid: true }) };
});

vi.mock('@/lib/logger', () => ({
  log: { debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const CONTACT_ID = 'contact-e008';

function arquivo(nome = 'contrato.pdf', tipo = 'application/pdf') {
  return new File(['%PDF-1.4 conteudo'], nome, { type: tipo });
}

function montar() {
  const ref = createRef<FileUploaderRef>();
  render(
    <TooltipProvider>
      <FileUploader ref={ref} contactId={CONTACT_ID} />
    </TooltipProvider>,
  );
  return ref;
}

async function abrirCom(ref: ReturnType<typeof montar>, file: File) {
  await act(async () => {
    ref.current?.handleExternalFile(file);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.upload.mockResolvedValue({ error: null });
  mocks.getPublicUrl.mockImplementation((path: string) => ({
    data: { publicUrl: `https://exemplo.invalid/storage/v1/object/public/whatsapp-media/${path}` },
  }));
  mocks.remove.mockResolvedValue({ error: null });
  mocks.sendOutboundMessage.mockResolvedValue({ id: 'msg-1' });
  // Antivirus limpo por padrao: estes casos medem o progresso e o erro do UPLOAD,
  // nao o bloqueio do scanner (esse tem cobertura em useFileUploadLogic.test.tsx).
  mocks.scanFileForSecurity.mockResolvedValue({ veredito: 'limpo' });
});

describe('E008 - envio de anexo: progresso honesto e erro visivel', () => {
  it('mostra barra indeterminada e a fase real, sem percentual durante o upload', async () => {
    let liberar: (valor: unknown) => void = () => {};
    mocks.upload.mockImplementationOnce(() => new Promise((resolve) => { liberar = resolve; }));

    const ref = montar();
    await abrirCom(ref, arquivo());

    const enviar = await screen.findByRole('button', { name: /^Enviar$/i });
    await act(async () => { enviar.click(); });

    await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/0%/)).toBeNull();
    // Fase de upload (indeterminada) e depois a de envio: nenhuma das duas inventa %.

    expect(screen.getByLabelText(/Enviando contrato\.pdf/)).toBeTruthy();

    await act(async () => {
      liberar({ error: null });
      await Promise.resolve();
    });
  });

  it('mantem o erro na tela com o arquivo e a legenda quando o envio falha', async () => {
    mocks.upload.mockResolvedValueOnce({ error: { message: 'bucket indisponivel' } });

    const ref = montar();
    await abrirCom(ref, arquivo());

    const enviar = await screen.findByRole('button', { name: /^Enviar$/i });
    await act(async () => { enviar.click(); });

    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/bucket indisponivel/i));
    expect(screen.getByText(/O arquivo e a legenda continuam aqui/)).toBeTruthy();
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalled();
    // dialogo continua aberto com o mesmo arquivo para nova tentativa
    expect(screen.getByText('contrato.pdf')).toBeTruthy();
    expect(mocks.sendOutboundMessage).not.toHaveBeenCalled();
  });

  it('tentar de novo reaproveita o arquivo e limpa o erro', async () => {
    mocks.upload.mockResolvedValueOnce({ error: { message: 'timeout' } });

    const ref = montar();
    await abrirCom(ref, arquivo());
    const enviar = await screen.findByRole('button', { name: /^Enviar$/i });
    await act(async () => { enviar.click(); });
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());

    await act(async () => { screen.getByRole('button', { name: /^Enviar$/i }).click(); });

    await waitFor(() => expect(mocks.sendOutboundMessage).toHaveBeenCalledTimes(1));
    const envio = mocks.sendOutboundMessage.mock.calls[0][0] as { contactId: string; messageType: string };
    expect(envio.contactId).toBe(CONTACT_ID);
    expect(envio.messageType).toBe('document');
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});