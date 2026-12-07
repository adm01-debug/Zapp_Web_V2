/**
 * Ponte para o hospedeiro: ir para uma tela do app.
 * No Zapp é o `navigateToView` de `src/hooks/system/useNavigationHistory`.
 * Sem `navegacao.irParaTela` registrado, não faz nada.
 */
import { obterAdaptadorTarefas } from '../adapter';

export function navigateToView(tela: string): void {
  obterAdaptadorTarefas().navegacao?.irParaTela?.(tela);
}
