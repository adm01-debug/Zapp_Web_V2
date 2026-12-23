import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMultiplixDraftAutosave, AUTOSAVE_DELAY_MS } from '../useMultiplixDraftAutosave';
import { updateMultiplixDraft, upsertMultiplixTextBlock } from '../useMultiplixReview';

vi.mock('../useMultiplixReview', () => ({
  updateMultiplixDraft: vi.fn(),
  upsertMultiplixTextBlock: vi.fn(),
}));

const updateMock = vi.mocked(updateMultiplixDraft);
const upsertMock = vi.mocked(upsertMultiplixTextBlock);

type Props = Parameters<typeof useMultiplixDraftAutosave>[0];

const baseProps = (override: Partial<Props> = {}): Props => ({
  draftId: 'draft-1',
  name: 'Campanha de outubro',
  text: 'Texto inicial',
  whatsappConnectionId: 'conn-1',
  blockId: 'bloco-1',
  enabled: true,
  onBlockSaved: vi.fn(),
  onSaved: vi.fn(),
  ...override,
});

describe('useMultiplixDraftAutosave (F78)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    updateMock.mockReset().mockResolvedValue(undefined as never);
    upsertMock.mockReset().mockResolvedValue('bloco-1');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('não grava sem rascunho salvo — criar disparo continua explícito', async () => {
    const { rerender } = renderHook((props: Props) => useMultiplixDraftAutosave(props), {
      initialProps: baseProps({ draftId: null }),
    });
    rerender(baseProps({ draftId: null, text: 'Texto alterado' }));

    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 3);
    });

    expect(updateMock).not.toHaveBeenCalled();
    expect(upsertMock).not.toHaveBeenCalled();
  });

  it('não grava quando o conteúdo não mudou desde a carga', async () => {
    const { rerender } = renderHook((props: Props) => useMultiplixDraftAutosave(props), {
      initialProps: baseProps(),
    });
    rerender(baseProps({ name: 'Outro nome' }));
    rerender(baseProps());

    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2);
    });

    expect(updateMock).not.toHaveBeenCalled();
  });

  it('salva uma vez depois da pausa e deixa título + texto + conexão no servidor', async () => {
    const props = baseProps();
    const { result, rerender } = renderHook((p: Props) => useMultiplixDraftAutosave(p), {
      initialProps: props,
    });
    rerender({ ...props, text: 'Texto alterado' });

    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    });

    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledWith('draft-1', {
      name: 'Campanha de outubro',
      messageTemplate: 'Texto alterado',
      whatsappConnectionId: 'conn-1',
    });
    // O ENVIO materializa de multiplix_blocks — o texto precisa ir para o bloco.
    expect(upsertMock).toHaveBeenCalledWith({ dispatchId: 'draft-1', text: 'Texto alterado', blockId: 'bloco-1' });
    expect(props.onBlockSaved).toHaveBeenCalledWith('bloco-1');
    expect(props.onSaved).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('saved');
    expect(result.current.dirty).toBe(false);
  });

  it('digitar rápido gera uma única gravação', async () => {
    const props = baseProps();
    const { rerender } = renderHook((p: Props) => useMultiplixDraftAutosave(p), { initialProps: props });

    rerender({ ...props, text: 'A' });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS / 2);
    });
    rerender({ ...props, text: 'AB' });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS / 2);
    });
    rerender({ ...props, text: 'ABC' });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    });

    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(upsertMock).toHaveBeenCalledWith({ dispatchId: 'draft-1', text: 'ABC', blockId: 'bloco-1' });
  });

  it('não salva durante envio/início manual e retoma quando libera', async () => {
    const props = baseProps();
    const { rerender } = renderHook((p: Props) => useMultiplixDraftAutosave(p), { initialProps: props });

    rerender({ ...props, text: 'Texto alterado', enabled: false });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2);
    });
    expect(updateMock).not.toHaveBeenCalled();

    rerender({ ...props, text: 'Texto alterado', enabled: true });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    });
    expect(updateMock).toHaveBeenCalledTimes(1);
  });

  it('falha mostra erro, mantém o conteúdo sujo e reencontra a gravação na próxima edição', async () => {
    updateMock.mockRejectedValueOnce(new Error('rede caiu'));
    const props = baseProps();
    const { result, rerender } = renderHook((p: Props) => useMultiplixDraftAutosave(p), { initialProps: props });

    rerender({ ...props, text: 'Texto alterado' });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    });

    expect(result.current.status).toBe('error');
    expect(result.current.error).toBe('rede caiu');
    expect(result.current.dirty).toBe(true);
    expect(upsertMock).not.toHaveBeenCalled();

    // Sem laço de retry: só a próxima edição tenta de novo.
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2);
    });
    expect(updateMock).toHaveBeenCalledTimes(1);

    rerender({ ...props, text: 'Texto alterado 2' });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    });
    expect(updateMock).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('saved');
    expect(result.current.dirty).toBe(false);
  });

  it('texto vazio não sobrescreve o rascunho bom no servidor', async () => {
    const props = baseProps();
    const { result, rerender } = renderHook((p: Props) => useMultiplixDraftAutosave(p), { initialProps: props });

    rerender({ ...props, text: '   ' });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2);
    });

    expect(updateMock).not.toHaveBeenCalled();
    expect(upsertMock).not.toHaveBeenCalled();
    // Continua sujo: o operador vê que falta conteúdo, e o botão manual segue disponível.
    expect(result.current.dirty).toBe(true);
  });

  it('texto acima do teto da conexão espera a correção', async () => {
    const props = baseProps({ maxChars: 5 });
    const { rerender } = renderHook((p: Props) => useMultiplixDraftAutosave(p), { initialProps: props });

    rerender({ ...props, text: 'texto acima do teto' });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2);
    });
    expect(updateMock).not.toHaveBeenCalled();

    rerender({ ...props, text: 'ok' });
    await act(async () => {
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    });
    expect(updateMock).toHaveBeenCalledTimes(1);
  });

  it('esconder a aba grava na hora, sem esperar o debounce', async () => {
    const props = baseProps();
    const { rerender } = renderHook((p: Props) => useMultiplixDraftAutosave(p), { initialProps: props });
    rerender({ ...props, text: 'Texto alterado' });

    const visibilidade = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    visibilidade.mockRestore();

    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(upsertMock).toHaveBeenCalledWith({ dispatchId: 'draft-1', text: 'Texto alterado', blockId: 'bloco-1' });
  });
});