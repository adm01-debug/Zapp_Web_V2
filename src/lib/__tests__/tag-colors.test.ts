import { describe, expect, it } from 'vitest';
import { getTagColor, TAG_PALETA } from '../tag-colors';

describe('getTagColor', () => {
  it('e deterministica: a mesma etiqueta tem sempre a mesma cor', () => {
    expect(getTagColor('VIP')).toBe(getTagColor('VIP'));
    expect(getTagColor('Cliente novo')).toBe(getTagColor('Cliente novo'));
  });

  it('nao devolve uma cor unica para toda etiqueta', () => {
    const cores = new Set(
      ['VIP', 'Comum', 'Raro', 'Urgente', 'Financeiro', 'Suporte', 'Lead', 'Recompra']
        .map(getTagColor),
    );
    expect(cores.size).toBeGreaterThan(1);
  });

  it('devolve cor no formato da paleta (hsl)', () => {
    expect(getTagColor('VIP')).toMatch(/^hsl\(\d+ 62% 30%\)$/);
  });

  it('etiqueta vazia cai na cor padrao em vez de quebrar', () => {
    expect(getTagColor('')).toBe(TAG_PALETA[0]);
  });
});

/**
 * O chip do GlobalSearch usa a cor como TEXTO sobre o fundo do card. A paleta
 * hex anterior reprovava AA (pior caso 3.09:1, a oliva #65a30d); a paleta hsl
 * de 30% de luminosidade garante >= 4,96:1 em qualquer matiz. Trava o piso.
 */
function luminancia(hsl: string): number {
  const m = /hsl\((\d+) (\d+)% (\d+)%\)/.exec(hsl);
  expect(m, `cor fora do formato da paleta: ${hsl}`).not.toBeNull();
  const [h, sat, l] = [Number(m![1]), Number(m![2]) / 100, Number(m![3]) / 100];
  const c = (1 - Math.abs(2 * l - 1)) * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const mm = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const canal = (v: number) => (v + mm <= 0.03928 ? (v + mm) / 12.92 : ((v + mm + 0.055) / 1.055) ** 2.4);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

describe('paleta de etiquetas - contraste', () => {
  it('todo tom passa em AA (4,5:1) como texto sobre branco', () => {
    for (const cor of TAG_PALETA) {
      const razao = 1.05 / (luminancia(cor) + 0.05);
      expect(razao, cor).toBeGreaterThanOrEqual(4.5);
    }
  });
});
