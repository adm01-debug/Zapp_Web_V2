import { afterEach, describe, expect, it, vi } from 'vitest';

const KEY = 'sb-tnnn-auth-token';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  // o adapter guarda a sessao em memoria por modulo: recarrega sempre limpo

});

describe('supabaseStorage (E003)', () => {
  it('grava e le no localStorage quando ele funciona', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    const { supabaseStorage } = await import('@/lib/safeStorage');

    supabaseStorage.setItem(KEY, 'a');
    expect(store.get(KEY)).toBe('a');
    expect(supabaseStorage.getItem(KEY)).toBe('a');

    supabaseStorage.removeItem(KEY);
    expect(store.has(KEY)).toBe(false);
    expect(supabaseStorage.getItem(KEY)).toBeNull();
  });

  it('cai para memoria quando o localStorage lanca cota estourada', async () => {
    // o adapter congela o `localStorage` do primeiro uso no modulo, entao o
    // stub precisa estar no lugar antes do import: por isso um setup dedicado.
    vi.doMock('@/lib/safeStorage', async () => {
      const real = await vi.importActual<typeof import('@/lib/safeStorage')>('@/lib/safeStorage');
      return real;
    });
    const velho = new Map<string, string>([[KEY, 'sessao-de-outra-pessoa']]);
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: () => null,
        setItem: () => {
          throw new DOMException('quota', 'QuotaExceededError');
        },
        removeItem: (k: string) => void velho.delete(k),
      },
    });
    vi.resetModules();
    const { supabaseStorage } = await import('@/lib/safeStorage');

    expect(() => supabaseStorage.setItem(KEY, 'b')).not.toThrow();
    expect(supabaseStorage.getItem(KEY)).toBe('b');
    // o valor antigo sai do disco: ninguem reencontra a sessao anterior
    expect(velho.has(KEY)).toBe(false);
  });

  it('nao derruba o app quando o storage inteiro esta bloqueado', async () => {
    vi.stubGlobal('localStorage', undefined);
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    const { supabaseStorage } = await import('@/lib/safeStorage');
    supabaseStorage.removeItem(KEY);

    expect(supabaseStorage.getItem(KEY)).toBeNull();
    expect(() => supabaseStorage.setItem(KEY, 'c')).not.toThrow();
    expect(supabaseStorage.getItem(KEY)).toBe('c');
    supabaseStorage.removeItem(KEY);
    expect(supabaseStorage.getItem(KEY)).toBeNull();
  });
});
