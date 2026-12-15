/**
 * Ponte para o hospedeiro: registro de erro.
 * No Zapp é o `log` de `src/lib/logger` (com redação de dados pessoais).
 * Sem `log` registrado, usa `console.error`.
 */
import { obterAdaptadorTarefas } from '../adapter';

export const log = {
  error(...args: unknown[]): void {
    const destino = obterAdaptadorTarefas().log;
    if (destino) destino.error(...args);
    else console.error(...args);
  },
};
