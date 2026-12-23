import { describe, expect, it } from 'vitest';
import { getTagColor } from '../tag-colors';

describe('getTagColor', () => {
  it('é determinística: a mesma etiqueta tem sempre a mesma cor', () => {
    expect(getTagColor('VIP')).toBe(getTagColor('VIP'));
    expect(getTagColor('Cliente novo')).toBe(getTagColor('Cliente novo'));
  });

  it('não devolve uma cor única para toda etiqueta', () => {
    const cores = new Set(
      ['VIP', 'Comum', 'Raro', 'Urgente', 'Financeiro', 'Suporte', 'Lead', 'Recompra']
        .map(getTagColor),
    );
    expect(cores.size).toBeGreaterThan(1);
  });

  it('devolve hex válido de 7 caracteres', () => {
    expect(getTagColor('VIP')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('etiqueta vazia cai na cor padrão em vez de quebrar', () => {
    expect(getTagColor('')).toBe('#6366f1');
  });
});
