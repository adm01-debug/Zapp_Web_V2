import { describe, it, expect, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { ABAIXO_DE_XL, useMediaQuery } from '../useMediaQuery';

/** T77 — hook de media query usado pela Telefonia responsiva. */

const original = window.matchMedia;

function instalarMatchMedia(inicial: boolean) {
  const ouvintes = new Set<() => void>();
  const estado = { matches: inicial };
  window.matchMedia = ((query: string) => ({
    get matches() {
      return estado.matches;
    },
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: (_: string, fn: () => void) => ouvintes.add(fn),
    removeEventListener: (_: string, fn: () => void) => ouvintes.delete(fn),
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  return {
    ouvintes,
    mudar(valor: boolean) {
      estado.matches = valor;
      ouvintes.forEach((fn) => fn());
    },
  };
}

afterEach(() => {
  window.matchMedia = original;
});

describe('useMediaQuery', () => {
  it('lê o valor inicial de forma síncrona', () => {
    instalarMatchMedia(true);
    const { result } = renderHook(() => useMediaQuery(ABAIXO_DE_XL));
    expect(result.current).toBe(true);
  });

  it('reage ao change da media query e solta o ouvinte ao desmontar', () => {
    const mm = instalarMatchMedia(false);
    const { result, unmount } = renderHook(() => useMediaQuery(ABAIXO_DE_XL));
    expect(result.current).toBe(false);

    act(() => mm.mudar(true));
    expect(result.current).toBe(true);

    unmount();
    expect(mm.ouvintes.size).toBe(0);
  });

  it('a query de "abaixo de xl" é o complemento exato de min-width 1280px', () => {
    expect(ABAIXO_DE_XL).toBe('not all and (min-width: 1280px)');
  });
});
