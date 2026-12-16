import { chaveDoQuadro, type QuadroConfig } from '../../../hooks/tasks/colunasPorTime';

/** Chave do "quadro" das tarefas sem quadro (as pessoais), na URL e no seletor. */
export const CHAVE_SEM_QUADRO = 'pessoal';

interface Props {
  quadros: readonly QuadroConfig[];
  /** Chave do quadro à vista (`slug` ou id), ou `CHAVE_SEM_QUADRO`. */
  valor: string;
  onChange: (chave: string) => void;
}

/**
 * A-03 — seletor de quadro no topo do modo Quadro. Lista os quadros que a
 * pessoa vê (a RLS já recortou por time, cargo e departamento) e, por último,
 * as tarefas sem quadro (as pessoais), com as 5 colunas padrão.
 */
export function QuadroSelector({ quadros, valor, onChange }: Props) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-xs font-medium text-muted-foreground">
      Quadro
      <select
        data-testid="board-quadro-select"
        aria-label="Quadro"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-10 min-w-0 max-w-[16rem] rounded-lg border border-border/70 bg-input px-2 text-xs text-foreground"
      >
        {quadros.map((q) => (
          <option key={q.id} value={chaveDoQuadro(q)}>{q.nome}</option>
        ))}
        <option value={CHAVE_SEM_QUADRO}>Minhas tarefas sem quadro</option>
      </select>
    </label>
  );
}
