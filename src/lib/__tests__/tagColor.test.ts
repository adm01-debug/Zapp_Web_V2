/**
 * E27 ? cor da etiqueta derivada do nome.
 *
 * O defeito medido: `fetchInboxFilterTags` devolvia `#6366f1` para TODA etiqueta
 * (e `useGlobalSearchData` repetia o mesmo literal), entao duas etiquetas
 * diferentes ficavam visualmente identicas no filtro e na busca.
 *
 * O que este arquivo trava:
 *  - a mesma etiqueta tem sempre a mesma cor (estavel entre renders/sessoes);
 *  - etiquetas diferentes se separam na paleta (nao ha um tom unico);
 *  - todo tom da paleta passa no contraste AA como TEXTO sobre branco ? e o uso
 *    real e `style={{ color: tag.color }}` no chip do `GlobalSearch`.
 */
import { describe, it, expect } from 'vitest';
import { corDaEtiqueta, PALETA_DE_ETIQUETAS } from '../tagColor';

/** Luminancia relativa da WCAG a partir de um `hsl(h s% l%)` da paleta. */
function luminancia(hsl: string): number {
  const m = /hsl\((\d+) (\d+)% (\d+)%\)/.exec(hsl);
  expect(m, `cor fora do formato da paleta: ${hsl}`).not.toBeNull();
  const [h, s, l] = [Number(m![1]), Number(m![2]) / 100, Number(m![3]) / 100];
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const mm = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const canal = (v: number) => (v + mm <= 0.03928 ? (v + mm) / 12.92 : ((v + mm + 0.055) / 1.055) ** 2.4);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

function contrasteSobreBranco(hsl: string): number {
  return 1.05 / (luminancia(hsl) + 0.05);
}

describe('E27 ? corDaEtiqueta', () => {
  it('e estavel: a mesma etiqueta devolve sempre a mesma cor', () => {
    expect(corDaEtiqueta('VIP')).toBe(corDaEtiqueta('VIP'));
    expect(corDaEtiqueta('Comum')).toBe(corDaEtiqueta('Comum'));
  });

  it('espalha etiquetas diferentes pela paleta (nao ha tom unico)', () => {
    const amostra = ['VIP', 'Comum', 'Raro', 'Inadimplente', 'B2B', 'Suporte', 'Lead', 'Parceiro'];
    const cores = new Set(amostra.map(corDaEtiqueta));
    expect(cores.size).toBeGreaterThanOrEqual(4);
    for (const c of cores) expect(PALETA_DE_ETIQUETAS).toContain(c);
  });

  it('nome vazio devolve cor valida (nunca undefined)', () => {
    expect(PALETA_DE_ETIQUETAS).toContain(corDaEtiqueta(''));
  });

  it('todo tom da paleta passa em contraste AA (4,5:1) como texto sobre branco', () => {
    for (const cor of PALETA_DE_ETIQUETAS) {
      expect(contrasteSobreBranco(cor), cor).toBeGreaterThanOrEqual(4.5);
    }
  });
});
