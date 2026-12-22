/**
 * IA-025 — toda saída de classificador tem de ser validada pelo ESTADO antes de
 * virar categoria. `classify-sticker` devolve `category` + `state`; estado
 * diferente de 'ok' (provedor fora, imagem recusada, baixa confiança) não é
 * conclusão. Antes do ajuste, o picker gravava `category` mesmo assim — uma
 * falha técnica virava categoria real ('outros').
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type React from 'react';

const mocks = vi.hoisted(() => ({
  storageFrom: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  getPublicUrl: vi.fn(),
  invoke: vi.fn(),
  tableFrom: vi.fn(),
  getUser: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  toastWarning: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: { from: mocks.storageFrom },
    functions: { invoke: mocks.invoke },
    from: mocks.tableFrom,
    auth: { getUser: mocks.getUser },
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
    info: mocks.toastInfo,
    warning: mocks.toastWarning,
  },
}));

import { useStickerPicker } from '../useStickerPicker';

function eventoDeArquivo(nome: string, tipo: string): React.ChangeEvent<HTMLInputElement> {
  const file = new File(['bytes-da-figurinha'], nome, { type: tipo });
  return { target: { files: [file] } } as unknown as React.ChangeEvent<HTMLInputElement>;
}

function tableChain() {
  const selectChain = {
    order: () => selectChain,
    range: () => Promise.resolve({ data: [], error: null }),
  };
  return {
    select: () => selectChain,
    insert: () => Promise.resolve({ error: null }),
    update: () => ({ eq: () => Promise.resolve({ error: null }) }),
    delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.storageFrom.mockImplementation((bucket: string) => ({
    upload: (path: string, file: unknown, opts: unknown) => mocks.upload(bucket, path, file, opts),
    remove: (paths: string[]) => mocks.remove(bucket, paths),
    getPublicUrl: (path: string) => mocks.getPublicUrl(bucket, path),
  }));
  mocks.upload.mockResolvedValue({ data: { path: 'x' }, error: null });
  mocks.remove.mockResolvedValue({ data: null, error: null });
  mocks.getPublicUrl.mockImplementation((bucket: string, path: string) => ({
    data: { publicUrl: `https://proj.supabase.co/storage/v1/object/public/${bucket}/${path}` },
  }));
  mocks.tableFrom.mockImplementation(() => tableChain());
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
});

async function selecionarWebp() {
  const { result } = renderHook(() => useStickerPicker(vi.fn()));
  act(() => { result.current.setOpen(true); });
  await act(async () => { result.current.handleFileSelect(eventoDeArquivo('pronta.webp', 'image/webp')); });
  return result;
}

describe('useStickerPicker — IA-025 (estado da classificação)', () => {
  it('state "ok" aplica a categoria devolvida e não avisa falha', async () => {
    mocks.invoke.mockResolvedValue({ data: { category: 'animais', state: 'ok' }, error: null });

    const result = await selecionarWebp();

    expect(result.current.pendingUpload?.aiCategory).toBe('animais');
    expect(result.current.pendingUpload?.selectedCategory).toBe('animais');
    expect(mocks.toastWarning).not.toHaveBeenCalled();
  });

  it('state diferente de "ok" não usa a categoria: fica no padrão "enviadas" e avisa', async () => {
    // O classificador devolve category:'outros' ao lado do estado — é falha, não conclusão.
    mocks.invoke.mockResolvedValue({ data: { category: 'outros', state: 'provider_error', error_code: 'PROVIDER_ERROR' }, error: null });

    const result = await selecionarWebp();

    expect(result.current.pendingUpload?.aiCategory).toBe('enviadas');
    expect(result.current.pendingUpload?.selectedCategory).toBe('enviadas');
    expect(mocks.toastWarning).toHaveBeenCalledWith('Figurinha salva, mas a classificação com IA não foi concluída.');
  });

  it('erro do invoke também não vira categoria', async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: { message: 'FunctionsHttpError' } });

    const result = await selecionarWebp();

    expect(result.current.pendingUpload?.aiCategory).toBe('enviadas');
    expect(mocks.toastWarning).toHaveBeenCalledTimes(1);
  });

  it('resposta legada sem "state" mantém o comportamento anterior', async () => {
    mocks.invoke.mockResolvedValue({ data: { category: 'animais' }, error: null });

    const result = await selecionarWebp();

    expect(result.current.pendingUpload?.aiCategory).toBe('animais');
    expect(mocks.toastWarning).not.toHaveBeenCalled();
  });
});
