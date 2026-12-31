import { useCallback, useSyncExternalStore } from 'react';

/**
 * Relogio para telas que dependem da hora atual (idade de falha, janela de
 * confirmacao). Ler `Date.now()` durante o render quebra a pureza exigida pelo
 * React e nao re-renderiza quando o tempo passa; aqui a hora vem de uma fonte
 * externa com `useSyncExternalStore`, que reavalia a cada `intervaloMs`.
 */
export function useRelogio(intervaloMs = 60_000): number {
  const inscrever = useCallback(
    (notificar: () => void) => {
      const id = setInterval(notificar, intervaloMs);
      return () => clearInterval(id);
    },
    [intervaloMs],
  );
  return useSyncExternalStore(inscrever, () => Date.now(), () => Date.now());
}