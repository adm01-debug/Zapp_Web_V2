/**
 * IA-025 — o áudio gerado por IA salvo na biblioteca só recebe a categoria do
 * classificador quando ele confirma `state: 'ok'`. Falha técnica (estado
 * diferente de 'ok' ou erro do invoke) NÃO pode ser anunciada como categoria
 * concluída: o áudio entra como 'outros' e o aviso diz que a classificação não
 * foi concluída.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  insert: vi.fn(),
  upload: vi.fn(),
  getPublicUrl: vi.fn(),
  getUser: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
  toastWarning: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => mocks.invoke(...args) },
    from: (tabela: string) => {
      if (tabela !== 'audio_memes') throw new Error(`tabela inesperada no teste: ${tabela}`);
      return { insert: (payload: unknown) => mocks.insert(payload) };
    },
    storage: {
      from: (bucket: string) => ({
        upload: (path: string, blob: unknown, opts: unknown) => mocks.upload(bucket, path, blob, opts),
        getPublicUrl: (path: string) => mocks.getPublicUrl(bucket, path),
        remove: () => Promise.resolve({ data: null, error: null }),
      }),
    },
    auth: { getUser: () => mocks.getUser() },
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

import { AIGenerateDialog } from '../AIGenerateDialog';

class FakeAudio {
  src: string;
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  constructor(src: string) { this.src = src; }
}

function Harness() {
  const [open, setOpen] = useState(true);
  return <AIGenerateDialog open={open} onOpenChange={setOpen} onSaved={() => {}} />;
}

const fakes = vi.hoisted(() => ({ classify: vi.fn(async (): Promise<{ data: unknown; error: unknown }> => ({ data: null, error: null })) }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
  mocks.upload.mockResolvedValue({ error: null });
  mocks.getPublicUrl.mockImplementation((bucket: string, path: string) => ({
    data: { publicUrl: `https://proj.supabase.co/storage/v1/object/public/${bucket}/${path}` },
  }));
  mocks.insert.mockResolvedValue({ error: null });
  mocks.invoke.mockImplementation((fn: string) => {
    if (fn === 'elevenlabs-sfx') return Promise.resolve({ data: { audioContent: 'QUJD' }, error: null });
    if (fn === 'classify-audio-meme') return fakes.classify();
    return Promise.resolve({ data: null, error: { message: `função inesperada: ${fn}` } });
  });
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ blob: () => Promise.resolve(new Blob(['mp3'], { type: 'audio/mpeg' })) })));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function gerarESalvar() {
  render(<Harness />);
  fireEvent.change(screen.getByPlaceholderText(/Risada de vilão/), { target: { value: 'Trovão distante' } });
  fireEvent.click(screen.getByRole('button', { name: /gerar preview/i }));
  await waitFor(() => expect(screen.getByRole('button', { name: /salvar na biblioteca/i })).toBeTruthy());
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /salvar na biblioteca/i }));
  });
  await waitFor(() => expect(mocks.insert).toHaveBeenCalledTimes(1));
  return mocks.insert.mock.calls[0][0] as Record<string, unknown>;
}

describe('AIGenerateDialog — IA-025 (estado da classificação)', () => {
  it('state "ok" grava a categoria devolvida e anuncia sucesso', async () => {
    fakes.classify.mockResolvedValue({ data: { category: 'engracado', state: 'ok' }, error: null });

    const payload = await gerarESalvar();

    expect(payload.category).toBe('engracado');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Áudio salvo como "engracado"');
    expect(mocks.toastWarning).not.toHaveBeenCalled();
  });

  it('state "low_confidence" não anuncia categoria concluída: grava "outros" e avisa', async () => {
    fakes.classify.mockResolvedValue({ data: { category: 'outros', state: 'low_confidence', error_code: 'INVALID_CATEGORY' }, error: null });

    const payload = await gerarESalvar();

    expect(payload.category).toBe('outros');
    expect(mocks.toastWarning).toHaveBeenCalledWith('Áudio salvo, mas a classificação com IA não foi concluída — categoria "outros".');
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('erro do invoke do classificador também avisa em vez de anunciar sucesso', async () => {
    fakes.classify.mockResolvedValue({ data: null, error: { message: 'FunctionsHttpError' } });

    const payload = await gerarESalvar();

    expect(payload.category).toBe('outros');
    expect(mocks.toastWarning).toHaveBeenCalledTimes(1);
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('resposta legada sem "state" mantém o comportamento anterior', async () => {
    fakes.classify.mockResolvedValue({ data: { category: 'engracado' }, error: null });

    const payload = await gerarESalvar();

    expect(payload.category).toBe('engracado');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Áudio salvo como "engracado"');
  });
});
