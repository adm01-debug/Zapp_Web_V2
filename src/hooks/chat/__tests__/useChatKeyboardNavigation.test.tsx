import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';

import { useChatKeyboardNavigation } from '../useChatKeyboardNavigation';

// Prova dos dois defeitos corrigidos no hook antes de ele ser montado:
// Ctrl/Cmd+K nao pode ser sequestrado (a chave e da busca global) e o Esc com
// foco no compositor nao pode tirar o foco de quem esta digitando.

function disparar(alvo: EventTarget, key: string, opts: KeyboardEventInit = {}) {
  const evento = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...opts });
  alvo.dispatchEvent(evento);
  return evento;
}

const props = (extra: Record<string, unknown> = {}) => ({
  messagesCount: 5,
  ...extra,
});

describe('useChatKeyboardNavigation', () => {
  it('j e k navegam quando o foco esta fora de um campo', () => {
    const { result } = renderHook(() => useChatKeyboardNavigation(props()));

    act(() => {
      disparar(document.body, 'j');
    });
    expect(result.current.selectedMessageIndex).toBe(0);
    expect(result.current.isNavigating).toBe(true);

    act(() => {
      disparar(document.body, 'j');
    });
    expect(result.current.selectedMessageIndex).toBe(1);

    act(() => {
      disparar(document.body, 'k');
    });
    expect(result.current.selectedMessageIndex).toBe(0);
  });

  it('Ctrl+K nao e sequestrado pela navegacao', () => {
    const { result } = renderHook(() => useChatKeyboardNavigation(props()));

    let evento!: KeyboardEvent;
    act(() => {
      evento = disparar(document.body, 'k', { ctrlKey: true });
    });

    expect(result.current.selectedMessageIndex).toBeNull();
    expect(result.current.isNavigating).toBe(false);
    expect(evento.defaultPrevented).toBe(false);
  });

  it('Esc com foco no textarea nao tira o foco do compositor', () => {
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    textarea.focus();

    const { result } = renderHook(() => useChatKeyboardNavigation(props()));

    act(() => {
      disparar(textarea, 'Escape');
    });

    expect(document.activeElement).toBe(textarea);
    expect(result.current.isNavigating).toBe(false);

    textarea.remove();
  });

  it('ajusta a selecao quando a lista encolhe abaixo do indice selecionado', () => {
    let count = 5;
    const { result, rerender } = renderHook(() => useChatKeyboardNavigation(props({ messagesCount: count })));

    act(() => {
      disparar(document.body, 'End');
    });
    expect(result.current.selectedMessageIndex).toBe(4);

    count = 3;
    rerender();
    expect(result.current.selectedMessageIndex).toBe(2);

    count = 0;
    rerender();
    expect(result.current.selectedMessageIndex).toBeNull();
  });

  it('/ foca o campo de mensagem', () => {
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    const inputRef = { current: textarea };

    const { result } = renderHook(() => useChatKeyboardNavigation(props({ inputRef })));

    act(() => {
      disparar(document.body, '/');
    });

    expect(result.current.isNavigating).toBe(false);
    expect(result.current.selectedMessageIndex).toBeNull();
    expect(document.activeElement).toBe(textarea);

    textarea.remove();
  });
});