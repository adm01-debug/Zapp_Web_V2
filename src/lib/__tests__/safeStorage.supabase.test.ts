import { afterEach, describe, expect, it, vi } from 'vitest';

const KEY = 'sb-tnnn-auth-token';

/** Storage em memoria, como o `localStorage` de um navegador normal. */
function storageFalso(comportamento: { falhaEscrita?: boolean; falhaLeitura?: boolean } = {}) {
  const dados = new Map<string, string>();
  return {
    dados,
    storage: {
      getItem: (k: string) => {
        if (comportamento.falhaLeitura) throw new DOMException('blocked', 'SecurityError');
        return dados.get(k) ?? null;
      },
      setItem: (k: string, v: string) => {
        if (comportamento.falhaEscrita) throw new DOMException('quota', 'QuotaExceededError');
        dados.set(k, v);
      },
      removeItem: (k: string) => void dados.delete(k),
    },
  };
}

async function carregarAdapter() {
  vi.resetModules();
  return import('@/lib/safeStorage');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('supabaseStorage (E003)', () => {
  it('grava e le no localStorage quando ele funciona', async () => {
    const { storage, dados } = storageFalso();
    vi.stubGlobal('localStorage', storage);
    const { supabaseStorage } = await carregarAdapter();

    supabaseStorage.setItem(KEY, 'a');
    expect(dados.get(KEY)).toBe('a');
    expect(supabaseStorage.getItem(KEY)).toBe('a');

    supabaseStorage.removeItem(KEY);
    expect(dados.has(KEY)).toBe(false);
    expect(supabaseStorage.getItem(KEY)).toBeNull();
  });

  it('cai para memoria quando a cota estoura e apaga o token antigo do disco', async () => {
    const { storage, dados } = storageFalso({ falhaEscrita: true });
    dados.set(KEY, 'sessao-de-outra-pessoa');
    vi.stubGlobal('localStorage', storage);
    // o jsdom troca `window.localStorage` pelo stub so na proxima leitura
    expect(window.localStorage.getItem('x')).toBeNull();
    const { supabaseStorage } = await carregarAdapter();

    expect(() => supabaseStorage.setItem(KEY, 'b')).not.toThrow();
    expect(supabaseStorage.getItem(KEY)).toBe('b');
    // o valor antigo sai do disco: ninguem reencontra a sessao anterior
    expect(dados.has(KEY)).toBe(false);
  });

  it('nao derruba o app quando o storage inteiro esta bloqueado', async () => {
    vi.stubGlobal('localStorage', storageFalso({ falhaLeitura: true, falhaEscrita: true }).storage);
    const { supabaseStorage } = await carregarAdapter();

    expect(supabaseStorage.getItem(KEY)).toBeNull();
    expect(() => supabaseStorage.setItem(KEY, 'c')).not.toThrow();
    expect(supabaseStorage.getItem(KEY)).toBe('c');
    supabaseStorage.removeItem(KEY);
    expect(supabaseStorage.getItem(KEY)).toBeNull();
  });
});
