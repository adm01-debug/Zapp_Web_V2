import { useEffect, useRef } from 'react';

/**
 * Relogio para telas que dependem da hora atual (idade de falha, janela de
 * confirmacao). Ler `Date.now()` durante o render quebra a pureza exigida pelo
 * React; aqui o hook devolve um leitor que consulta uma referencia atualizada
 * por temporizador, sem inscrever o componente (nao forca render a cada tique).
 */
export function useRelogio(intervaloMs = 60_000): () => number {
  const hora = useRef(Date.now());
  useEffect(() => {
    hora.current = Date.now();
    const id = setInterval(() => {
      hora.current = Date.now();
    }, intervaloMs);
    return () => clearInterval(id);
  }, [intervaloMs]);
  return () => hora.current;
}
