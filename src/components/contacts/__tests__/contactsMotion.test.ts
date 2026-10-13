/**
 * RD-004 — Movimento do módulo Contatos.
 *
 * Prova os itens do cartão, um caso por afirmação:
 *  durações (ms e s), curva do retrato (texto do modelo e array equivalente),
 *  variantes da ficha (hidden e visible, passo a passo), alternativa reduzida,
 *  o helper lendo `useReducedMotion` (só o `initial` muda), o arquivo não ser
 *  cópia de `src/lib/motion.ts` e não mexer em cookie nem em localStorage.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as movimentoGlobal from '@/lib/motion';
import * as contatos from '../contactsMotion';

// `useReducedMotion` lê um singleton inicializado uma única vez; trocar o
// matchMedia no meio do arquivo não surte efeito. Só o hook é substituído — o
// resto do framer-motion segue real (mesmo padrão de SocialProof.test.tsx).
const reduceMotion = { value: false };

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return { ...actual, useReducedMotion: () => reduceMotion.value };
});

const fonte = () =>
  readFileSync(path.resolve(__dirname, '../contactsMotion.ts'), 'utf8');

beforeEach(() => {
  reduceMotion.value = false;
});

describe('contactsMotion — movimento do módulo Contatos (RD-004)', () => {
  it('1. exporta exatamente as três durações de 120, 220 e 550 ms', () => {
    expect(contatos.contactsDurationsMs).toEqual({ micro: 120, hover: 220, portrait: 550 });
    expect(Object.values(contatos.contactsDurationsMs).sort((a, b) => a - b)).toEqual([120, 220, 550]);
  });

  it('2. as durações em segundos são as mesmas, só na unidade do framer-motion', () => {
    expect(contatos.contactsDurations.micro * 1000).toBe(contatos.contactsDurationsMs.micro);
    expect(contatos.contactsDurations.hover * 1000).toBe(contatos.contactsDurationsMs.hover);
    expect(contatos.contactsDurations.portrait * 1000).toBe(contatos.contactsDurationsMs.portrait);
    expect(contatos.contactsDurations.hover).toBe(0.22);
  });

  it('3. a curva do retrato é a do modelo, no texto e no array equivalente', () => {
    expect(contatos.contactsEaseCss.portrait).toBe('cubic-bezier(.2,.8,.2,1)');
    expect(Array.from(contatos.contactsEase.portrait)).toEqual([0.2, 0.8, 0.2, 1]);

    // O array é o MESMO movimento do texto: mesmos 4 números, na mesma ordem.
    const numerosDoTexto = contatos.contactsEaseCss.portrait
      .replace('cubic-bezier(', '')
      .replace(')', '')
      .split(',')
      .map((n) => Number(n));
    expect(numerosDoTexto).toEqual(Array.from(contatos.contactsEase.portrait));
  });

  it('4. a ficha começa invisível (opacity 0)', () => {
    expect(contatos.contactsFichaVariants.hidden).toEqual({
      opacity: 0,
      y: contatos.CONTACTS_FICHA_DISTANCE,
    });
  });

  it('5. a ficha começa deslocada em 12 px', () => {
    expect(contatos.CONTACTS_FICHA_DISTANCE).toBe(12);
    expect(contatos.contactsFichaVariants.hidden).toMatchObject({ y: 12 });
  });

  it('6. o estado final da ficha é visível e na posição (opacity 1, y 0)', () => {
    expect(contatos.contactsFichaVariants.visible).toMatchObject({ opacity: 1, y: 0 });
  });

  it('7. a transição da ficha usa a duração do módulo, não número solto', () => {
    const transicao = (contatos.contactsFichaVariants.visible as {
      transition?: { duration?: number };
    }).transition;
    expect(transicao?.duration).toBe(contatos.contactsDurations.hover);
  });

  it('8. a alternativa reduzida não anima: initial false', () => {
    expect(contatos.contactsFichaMotion(false).initial).toBe('hidden');
    expect(contatos.contactsFichaMotion(true).initial).toBe(false);
  });

  it('9. a alternativa reduzida entrega o estado final', () => {
    const reduzido = contatos.contactsFichaMotion(true);
    expect(reduzido.animate).toBe('visible');
    expect(reduzido.variants.visible).toMatchObject({ opacity: 1, y: 0 });
  });

  it('10. o helper usa o useReducedMotion do framer-motion', () => {
    expect(fonte()).toMatch(
      /import\s*\{[^}]*\buseReducedMotion\b[^}]*\}\s*from\s*'framer-motion'/,
    );
    expect(fonte()).toMatch(/=\s*useReducedMotion\(\)/);
  });

  it('11. com reduzir ligado, a única regra que muda é o initial', () => {
    const { result, rerender } = renderHook(() => contatos.useContactsFichaMotion());
    const normal = result.current as Record<string, unknown>;

    reduceMotion.value = true;
    rerender();
    const reduzido = result.current as Record<string, unknown>;

    expect(normal.initial).toBe('hidden');
    expect(reduzido.initial).toBe(false);

    const chaves = [...new Set([...Object.keys(normal), ...Object.keys(reduzido)])].sort();
    expect(chaves).toContain('animate');
    for (const chave of chaves) {
      if (chave === 'initial') continue;
      expect(reduzido[chave]).toEqual(normal[chave]);
    }
  });

  it('12. não é cópia do movimento global: nenhum export se repete', () => {
    const comuns = Object.keys(contatos).filter((nome) => nome in movimentoGlobal);
    expect(comuns).toEqual([]);

    expect(Object.keys(contatos).length).toBeGreaterThan(0);
    expect(movimentoGlobal.zappMotion).toBeDefined();
    expect(fonte()).not.toMatch(/\bzappMotion\b|\bzappTransition\b|\bzappSubviewVariants\b/);
  });

  it('13. não mexe em cookie nem em localStorage', () => {
    const conteudo = fonte();
    expect(conteudo).not.toMatch(/document\.cookie/);
    expect(conteudo).not.toMatch(/localStorage|sessionStorage/);
  });
});
