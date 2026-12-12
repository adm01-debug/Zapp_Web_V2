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

  it('n\u00e3o grava sem rascunho salvo \u2014 criar disparo continua expl\u00edcito', async () => {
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

  it('n\u00e3o grava quando o conte\u00fado n\u00e3o mudou desde a carga', async () => {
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

  it('salva uma vez depois da pausa e deixa t\u00edtulo + texto + conex\u00e3o no servidor', async () => {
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
    // O ENVIO materializa de multiplix_blocks \u2014 o texto precisa ir para o bloco.
    expect(upsertMock).toHaveBeenCalledWith({ dispatchId: 'draft-1', text: 'Texto alterado', blockId: 'bloco-1' });
    expect(props.onBlockSaved).toHaveBeenCalledWith('bloco-1');
    expect(props.onSaved).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('saved');
    expect(result.current.dirty).toBe(false);
  });

  it('digitar r\u00e1pido gera uma \u00fanica grava\u00e7\u00e3o', async () => {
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

  it('n\u00e3o salva durante envio/in\u00edcio manual e retoma quando libera', async () => {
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

  it('falha mostra erro, mant\u00e9m o conte\u00fado sujo e reencontra a grava\u00e7\u00e3o na pr\u00f3xima edi\u00e7\u00e3o', async () => {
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

    // Sem la\u00e7o de retry: s\u00f3 a pr\u00f3xima edi\u00e7\u00e3o tenta de novo.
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
});
