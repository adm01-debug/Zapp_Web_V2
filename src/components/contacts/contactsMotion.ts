/**
 * Movimento do módulo Contatos (RD-004).
 *
 * Fonte única das durações, curvas e da entrada da ficha: os componentes do
 * módulo importam daqui em vez de espalhar tempo solto. O movimento global do
 * app continua em `src/lib/motion.ts` (tokens ZAPP) — este arquivo é aditivo e
 * não reexporta nem renomeia nada de lá.
 *
 * Quem não quer animação: `useContactsFichaMotion()` devolve `initial: false`
 * quando `prefers-reduced-motion: reduce` está ligado. `initial: false` é a forma
 * do framer-motion de aplicar direto o alvo (`visible`, o estado final) no
 * primeiro paint, sem animar — por isso só o `initial` muda entre os dois modos.
 */
import { useMemo } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { Transition, Variants } from 'framer-motion';

/** Durações do módulo Contatos, em milissegundos — os três prazos do modelo. */
export const contactsDurationsMs = {
  micro: 120,
  hover: 220,
  portrait: 550,
} as const;

/** As mesmas durações em segundos, que é a unidade que o framer-motion usa. */
export const contactsDurations = {
  micro: contactsDurationsMs.micro / 1000,
  hover: contactsDurationsMs.hover / 1000,
  portrait: contactsDurationsMs.portrait / 1000,
} as const;

/** Curvas do módulo em array (framer-motion). */
export const contactsEase = {
  standard: [0.2, 0, 0, 1],
  portrait: [0.2, 0.8, 0.2, 1],
} as const;

/**
 * As mesmas curvas em CSS. `portrait` é cópia literal do modelo de Contatos
 * (`transition: transform .55s cubic-bezier(.2,.8,.2,1)` no retrato).
 */
export const contactsEaseCss = {
  standard: 'cubic-bezier(.2,0,0,1)',
  portrait: 'cubic-bezier(.2,.8,.2,1)',
} as const;

/** Deslocamento vertical da entrada da ficha, em px. */
export const CONTACTS_FICHA_DISTANCE = 12;

const contactsFichaTransition: Transition = {
  duration: contactsDurations.hover,
  ease: contactsEase.standard,
};

/** Entrada da ficha: aparece e sobe 12 px. O estado `visible` é o estado final. */
export const contactsFichaVariants: Variants = {
  hidden: { opacity: 0, y: CONTACTS_FICHA_DISTANCE },
  visible: { opacity: 1, y: 0, transition: contactsFichaTransition },
};

/** Nome do valor que desliga a animação de entrada (framer-motion: `initial: false`). */
export const contactsFichaReducedInitial = false as const;

/**
 * Props de movimento da ficha. Função pura para o teste variar o
 * `prefers-reduced-motion` sem depender do singleton do framer-motion.
 */
export function contactsFichaMotion(reduced: boolean) {
  return {
    initial: reduced ? contactsFichaReducedInitial : 'hidden',
    animate: 'visible',
    variants: contactsFichaVariants,
  } as const;
}

/** O que a tela usa: respeita `prefers-reduced-motion`. */
export function useContactsFichaMotion() {
  const reduzirMovimento = useReducedMotion() ?? false;
  return useMemo(() => contactsFichaMotion(reduzirMovimento), [reduzirMovimento]);
}
