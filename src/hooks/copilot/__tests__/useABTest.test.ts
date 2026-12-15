import { describe, it, expect } from 'vitest';
import { useABTest } from '../useABTest';

describe('useABTest', () => {
  it('atribui a mesma variante ao mesmo vendedor e teste', () => {
    const { result: a } = { result: useABTest('teste-x', ['a', 'b'], 'vendedor-1') };
    const b = useABTest('teste-x', ['a', 'b'], 'vendedor-1');
    expect(a.activeVariant).toBe(b.activeVariant);
  });

  it('isVariant reconhece so a variante ativa', () => {
    const r = useABTest('teste-y', ['controle', 'explicita'], 'vendedor-2');
    expect(r.isVariant(r.activeVariant)).toBe(true);
    const outra = r.activeVariant === 'controle' ? 'explicita' : 'controle';
    expect(r.isVariant(outra)).toBe(false);
  });

  it('distribui vendedores diferentes entre as variantes', () => {
    const vistas = new Set(
      ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8'].map(
        (v) => useABTest('dist', ['a', 'b'], v).activeVariant,
      ),
    );
    expect(vistas.size).toBeGreaterThan(1);
  });

  it('rejeita lista de variantes vazia', () => {
    expect(() => useABTest('vazio', [])).toThrow(/variants/);
  });

  it('recordExposure pode ser chamado sem efeito colateral visivel', () => {
    const r = useABTest('exp', ['a'], 'v');
    expect(() => r.recordExposure()).not.toThrow();
  });
});
