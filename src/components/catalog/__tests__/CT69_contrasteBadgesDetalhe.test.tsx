/**
 * CT-69 (metade do diálogo) — as badges Novo/Top do `ProductDetailDialog`
 * fecham **4,5:1** de texto nos 4 temas, com o mesmo par de token do card.
 *
 * ── O defeito ─────────────────────────────────────────────────────────────
 * O card já tinha saído da paleta crua (CT69_contrasteBadges.test.tsx), mas o
 * diálogo de detalhe ainda pintava `bg-emerald-500` / `bg-orange-500` ×
 * `text-primary-foreground` — fora dos tokens do tema e abaixo de 4,5:1. Os
 * testes de contraste existentes fazem mock do diálogo, então ninguém via.
 *
 * ── O que este teste prova ────────────────────────────────────────────────
 * Renderiza o `ProductDetailDialog` REAL, lê o `className` final da badge (já
 * passado pelo `cn` do `Badge`) e resolve o par FUNDO×TEXTO contra os tokens
 * de `tokens.css` + `accessibility.css` nos 4 temas. Também exige que o hover
 * não volte ao `bg-primary/80` do Badge default (texto do token sobre o primary).
 *
 * ── O que NÃO prova ───────────────────────────────────────────────────────
 * Cor em pixel: o jsdom não carrega o CSS do app (mesmo limite do teste do card).
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, cleanup } from '@testing-library/react';
import { ProductDetailDialog } from '../ProductDetailDialog';
import type { ExternalProduct } from '@/hooks/integrations/useExternalCatalog';

if (typeof window.ResizeObserver === 'undefined') {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

const mockUseExternalProduct = vi.fn();
vi.mock('@/hooks/integrations/useExternalCatalog', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/integrations/useExternalCatalog')>(
    '@/hooks/integrations/useExternalCatalog'
  );
  return {
    ...actual,
    useExternalProduct: (...args: unknown[]) => mockUseExternalProduct(...args),
    useCatalogFavorites: () => ({ isFavorite: () => false, toggle: vi.fn() }),
  };
});

beforeEach(() => {
  mockUseExternalProduct.mockReturnValue({ data: undefined, isFetching: false });
});
afterEach(() => cleanup());

const produto = (o: Partial<ExternalProduct> = {}): ExternalProduct => ({
  id: 'p1', name: 'Caneta Bambu', description: null, short_description: null,
  sku: 'CB-001', sale_price: 12.5, suggested_price: null, stock_quantity: 100,
  primary_image_url: 'https://x/a.jpg', colors: null, brand: null,
  origin_country: null, min_quantity: null, dimensions_display: null, weight_g: null,
  combined_sizes: null, product_type: null, is_kit: false, is_active: true,
  is_stockout: false, allows_personalization: false, lead_time_days: null, supply_mode: null,
  category_id: null, supplier_id: null, slug: null, capacity_ml: null, ncm_code: null,
  categories: null, suppliers: null, images: [], variants: [],
  ...o,
} as unknown as ExternalProduct);

// ─── tokens reais dos 4 temas (mesmo leitor do teste do card) ─────────────
type Hsl = [number, number, number];

const tokensCss = fs.readFileSync(path.resolve(__dirname, '../../../styles/tokens.css'), 'utf8');
const acessibilidadeCss = fs.readFileSync(path.resolve(__dirname, '../../../styles/accessibility.css'), 'utf8');

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function bloco(css: string, seletor: string): Record<string, Hsl> {
  const re = new RegExp('(^|\\n)[ \\t]*' + escapar(seletor) + '[ \\t]*\\{', 'm');
  const achado = re.exec(css);
  if (!achado) throw new Error(`bloco \`${seletor}\` ausente no CSS do app`);
  const abre = css.indexOf('{', achado.index);
  let nivel = 1;
  let i = abre + 1;
  while (nivel > 0 && i < css.length) {
    if (css[i] === '{') nivel += 1;
    else if (css[i] === '}') nivel -= 1;
    i += 1;
  }
  const vars: Record<string, Hsl> = {};
  const valores = /--([a-z0-9-]+):\s*(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%\s*(?:!important\s*)?;/g;
  let m: RegExpExecArray | null;
  const corpo = css.slice(abre + 1, i - 1);
  while ((m = valores.exec(corpo))) vars[m[1]] = [Number(m[2]), Number(m[3]), Number(m[4])];
  return vars;
}

const raiz = bloco(tokensCss, ':root');
const escuroBase = bloco(tokensCss, '.dark');
const TEMAS: Record<string, Record<string, Hsl>> = {
  claro: raiz,
  escuro: { ...raiz, ...escuroBase },
  'claro+alto contraste': { ...raiz, ...bloco(acessibilidadeCss, '.high-contrast') },
  'escuro+alto contraste': { ...raiz, ...escuroBase, ...bloco(acessibilidadeCss, '.dark.high-contrast') },
};

function hslParaRgb([h, s, l]: Hsl): [number, number, number] {
  s /= 100;
  l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb: [number, number, number];
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return [(rgb[0] + m) * 255, (rgb[1] + m) * 255, (rgb[2] + m) * 255];
}

function luminancia([r, g, b]: [number, number, number]): number {
  const canal = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

function razaoToken(tema: Record<string, Hsl>, fundo: string, texto: string): number {
  if (!tema[fundo]) throw new Error(`--${fundo} não existe neste tema`);
  if (!tema[texto]) throw new Error(`--${texto} não existe neste tema`);
  const l1 = luminancia(hslParaRgb(tema[fundo]));
  const l2 = luminancia(hslParaRgb(tema[texto]));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const LIMIAR = 4.5;
const NOMES_DE_TOKEN = new Set(Object.keys(raiz));

/** Token do tema por trás de `bg-*`/`text-*` (sem prefixo de estado); `null` se não for token. */
function tokenDaClasse(classe: string): { papel: 'fundo' | 'texto'; token: string } | null {
  const m = /^(bg|text)-([a-z0-9-]+)$/.exec(classe);
  if (!m || !NOMES_DE_TOKEN.has(m[2])) return null;
  return { papel: m[1] === 'bg' ? 'fundo' : 'texto', token: m[2] };
}

function medirBadgeDoDialogo(flags: Partial<ExternalProduct>, rotulo: string) {
  render(<ProductDetailDialog product={produto(flags)} open onOpenChange={vi.fn()} />);
  const alvo = screen.getByText(rotulo);
  const classes = alvo.className.split(/\s+/);

  expect(
    /(^|\s)(bg|text)-(emerald|orange|rose|amber)-\d+(\s|$)/.test(alvo.className),
    `badge "${rotulo}" do diálogo voltou à paleta crua do Tailwind: ${alvo.className}`,
  ).toBe(false);

  const resolvidos = classes.map(tokenDaClasse).filter((r) => r !== null);
  const fundo = resolvidos.find((r) => r!.papel === 'fundo')?.token ?? null;
  const texto = resolvidos.find((r) => r!.papel === 'texto')?.token ?? null;
  expect(fundo, `badge "${rotulo}": o FUNDO não é token do tema (${alvo.className})`).not.toBeNull();
  expect(texto, `badge "${rotulo}": o TEXTO não é token do tema (${alvo.className})`).not.toBeNull();

  // O hover do Badge default (`hover:bg-primary/80`) não pode sobrar: no hover o
  // texto do token ficaria sobre o primary.
  expect(classes, `badge "${rotulo}" mantém o hover do primary`).not.toContain('hover:bg-primary/80');
  expect(classes).toContain(`hover:bg-${fundo}`);

  for (const [nome, tema] of Object.entries(TEMAS)) {
    const razao = razaoToken(tema, fundo!, texto!);
    expect(
      razao,
      `${rotulo} (diálogo) em "${nome}": --${fundo} × --${texto} = ${razao.toFixed(2)}:1 (limiar ${LIMIAR})`,
    ).toBeGreaterThanOrEqual(LIMIAR);
  }
  return { fundo, texto };
}

describe('CT-69 — contraste das badges Novo/Top do diálogo de detalhe (4,5:1 nos 4 temas)', () => {
  it('Novo (is_new) usa --success × --success-foreground e fecha 4,5:1', () => {
    expect(medirBadgeDoDialogo({ is_new: true }, 'Novo')).toEqual({ fundo: 'success', texto: 'success-foreground' });
  });

  it('Top (is_bestseller) usa --warning × --warning-foreground e fecha 4,5:1', () => {
    expect(medirBadgeDoDialogo({ is_bestseller: true }, 'Top')).toEqual({ fundo: 'warning', texto: 'warning-foreground' });
  });
});

describe('CT-69 — o medidor do diálogo não é vácuo', () => {
  it('a classe crua de antes (bg-emerald-500) não resolve a token do tema', () => {
    expect(tokenDaClasse('bg-emerald-500')).toBeNull();
    expect(tokenDaClasse('bg-orange-500')).toBeNull();
  });

  it('um par de token sem contraste reprova (texto da mesma cor do fundo)', () => {
    expect(razaoToken(TEMAS.claro, 'background', 'background')).toBeLessThan(LIMIAR);
  });
});
