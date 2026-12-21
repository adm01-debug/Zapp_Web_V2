// Etapas 094–098 — o que o Quadro decide FORA do React: a ordem das colunas, a
// vizinha de cada uma, o movimento por teclado (com as MESMAS travas do arrasto)
// e as sombras de rolagem do trilho.
//
// Vive num `.ts` (e não no `.tsx` do componente) pela mesma razão do
// `resolveDragEnd`: é regra testável sem montar React, e exportar função de
// arquivo de componente reprova no `react-refresh/only-export-components`.

import type { DropResult } from '@hello-pangea/dnd';
import { KANBAN_COLUMNS } from '../../../hooks/tasks/workItem.types';
import type { ColunaConfig } from '../../../hooks/tasks/colunasPorTime';
import type { WorkItemEquipe } from '../../../hooks/tasks/workItemExtra.types';
import { resolveDragEnd, type DragEndResolution } from './resolveDragEnd';

/**
 * Etapa A-02 (RB-002) — as 5 colunas do time que ainda não configurou as
 * suas. O `id` é o PRÓPRIO status (não `${quadroId}:${status}` de
 * `colunasPadrao`, que é para um quadro real): é o que mantém `droppableId`,
 * `data-board-column` e as abas da tela estreita com os MESMOS valores de
 * sempre enquanto nenhum time tiver colunas próprias (A-03).
 */
export function colunasPadraoTrilho(): ColunaConfig[] {
  return KANBAN_COLUMNS.map((c, i) => ({
    id: c.status,
    quadro_id: '',
    nome: c.label,
    status: c.status,
    posicao: i,
    limite_cartoes: null,
    ativo: true,
  }));
}

/** Coluna vizinha na direção pedida (pela POSIÇÃO no quadro); `null` nas pontas do trilho. */
export function colunaVizinha(colunas: readonly ColunaConfig[], atualId: string, passo: -1 | 1): ColunaConfig | null {
  const i = colunas.findIndex(c => c.id === atualId);
  if (i < 0) return null;
  const j = i + passo;
  return j >= 0 && j < colunas.length ? colunas[j] : null;
}

/**
 * Etapa 097/A-02 — movimento por teclado (Alt+←/→) decidido pela MESMA função
 * pura do arrasto (`resolveDragEnd`), para o teclado não ter trava própria:
 * limite de "Fazendo" cheio e coluna cheia continuam recusando e "Aguardando"
 * sem motivo continua abrindo o painel pedindo o motivo. O `DropResult` é
 * montado aqui a partir do item e das colunas — a origem é a coluna real do
 * item e o destino entra no fim da coluna alvo (o teclado não escolhe posição).
 */
export function resolverMoverPorTeclado(
  item: WorkItemEquipe,
  destino: ColunaConfig,
  colunas: readonly ColunaConfig[],
  porColuna: Record<string, WorkItemEquipe[]>,
  doingCount?: number,
  porColunaCompleta?: Record<string, WorkItemEquipe[]>,
  limitePorPessoa?: number | null,
): DragEndResolution | null {
  const origemId = item.coluna_id ?? colunas.find(c => c.status === item.status)?.id ?? destino.id;
  const sourceIndex = Math.max((porColuna[origemId] ?? []).findIndex(i => i.id === item.id), 0);
  const result = {
    draggableId: item.id,
    type: 'DEFAULT',
    source: { droppableId: origemId, index: sourceIndex },
    destination: { droppableId: destino.id, index: (porColuna[destino.id] ?? []).length },
    reason: 'DROP',
    mode: 'FLUID',
    combine: null,
  } as unknown as DropResult;
  return resolveDragEnd(result, colunas, porColuna, doingCount, porColunaCompleta, limitePorPessoa);
}

/** Etapa 098 — sombra das bordas: só onde ainda há conteúdo escondido no trilho. */
export function bordasDeRolagem(medida: {
  scrollLeft: number;
  clientWidth: number;
  scrollWidth: number;
}): { esq: boolean; dir: boolean } {
  const esq = medida.scrollLeft > 1;
  const dir = medida.scrollLeft + medida.clientWidth < medida.scrollWidth - 1;
  return { esq, dir };
}
