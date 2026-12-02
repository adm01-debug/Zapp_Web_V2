import { useCallback, useSyncExternalStore } from 'react';

/**
 * Viewport abaixo do breakpoint `xl` do Tailwind (1280px). É o complemento exato
 * de `(min-width: 1280px)` — a 1280px cravados (Desktop do Playwright) NÃO casa.
 */
export const ABAIXO_DE_XL = 'not all and (min-width: 1280px)';
/** Viewport abaixo do breakpoint `sm` do Tailwind (640px): celular. */
export const ABAIXO_DE_SM = 'not all and (min-width: 640px)';

function temMatchMedia(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

/**
 * `true` enquanto a media query casa; reavalia no `change` da própria query.
 *
 * O valor inicial é síncrono (sem um primeiro render no layout errado) e vem do
 * `matchMedia` — não de `innerWidth`, como o `useIsMobile` — para a query ser a
 * mesma no navegador e no mock dos testes.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (avisar: () => void) => {
      if (!temMatchMedia()) return () => {};
      const mql = window.matchMedia(query);
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', avisar);
        return () => mql.removeEventListener('change', avisar);
      }
      // Safari < 14 só tem a API antiga.
      mql.addListener?.(avisar);
      return () => mql.removeListener?.(avisar);
    },
    [query],
  );
  const ler = useCallback(() => temMatchMedia() && window.matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, ler, () => false);
}
