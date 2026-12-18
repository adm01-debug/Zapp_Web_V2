// Etapa 87 — `handleDragEnd` do Quadro extraído para uma FUNÇÃO PURA.
//
// Vive num arquivo `.ts` (e não no `.tsx` do componente) por dois motivos:
//   1. a regra da casa — o `react-refresh/only-export-components` do lint-ratchet
//      reprova exportar função de arquivo de componente, e isso viraria dívida nova;
//   2. a decisão do arrasto é regra de negócio (portão do Aguardando + trava de WIP
//      3/3) e precisa ser testável sem montar React nem o DnD.
//
// A função só DECIDE: não fala com toast, banco nem callback. Quem interpreta o
// veredito é o `TasksBoardMode` (`toast.error` no `blocked`, `onMove`/`onReorder`/
// `onRequestWaitingReason` nas demais ações).

import type { DropResult } from '@hello-pangea/dnd';
import type {
  WorkItemStatus,
  TransitionBlockReason,
} from '../../../hooks/tasks/workItem.types';
import { precisaMotivoDeEspera } from '../../../hooks/tasks/workItemMachine';
import { doingDoResponsavel, validarMovimento, type BloqueioDeColuna, type ColunaConfig } from '../../../hooks/tasks/colunasPorTime';
import type { WorkItemEquipe } from '../../../hooks/tasks/workItemExtra.types';

/** Opções levadas ao `onMove` — mesmo shape de `MoveOpts` (`index` persiste a
 *  ordem das duas colunas; `waitingReason` alimenta o portão do Aguardando;
 *  `coluna_id` grava a coluna nova mesmo quando o status não muda — A-02). */
export interface DragEndMoveOpts {
  index: number;
  waitingReason?: string;
  coluna_id?: string;
  /** A-05: quadro de time — o hook troca o limite pessoal de 3 pelo do quadro. */
  limitePorPessoa?: number | null;
}

/**
 * Veredito do arrasto. `action` é o discriminante:
 *  - `reorder`     — arrasto DENTRO da mesma coluna: recalcula `position` 0..n-1;
 *  - `move`        — transição de coluna liberada: leva item, destino e opts;
 *  - `need_reason` — Aguardando sem motivo: abre o Sheet em vez de escrever no banco;
 *  - `blocked`     — a máquina de estados ou o teto da coluna (A-02) recusou.
 *
 * `null` (nada a fazer) cobre o arrasto cancelado sem destino e o id que não está
 * em nenhuma coluna.
 */
export type DragEndResolution =
  | { action: 'reorder'; positions: Array<{ id: string; position: number }> }
  | { action: 'move'; item: WorkItemEquipe; to: WorkItemStatus; opts: DragEndMoveOpts }
  | { action: 'need_reason'; item: WorkItemEquipe }
  | { action: 'blocked'; reason: TransitionBlockReason | BloqueioDeColuna };

/**
 * Traduz um índice do RECORTE visível para a posição na coluna COMPLETA.
 *
 * Com filtro ativo o Quadro desenha só um subconjunto da coluna, mas a ordem é
 * gravada na coluna inteira (`persistPositions` do hook usa `bucketByStatus(items)`
 * sem filtro). O índice que a lib de DnD entrega conta só os cartões VISÍVEIS;
 * usá-lo cru reinsere o item na mesma posição da lista completa — o item cai
 * antes de um oculto e aparece onde o usuário não soltou.
 *
 * A âncora é o vizinho visível: soltar ANTES do k-ésimo cartão visível coloca o
 * item na posição completa desse cartão; soltar DEPOIS do último visível (índice
 * `>= visiveis.length`, inclusive a coluna visível vazia) anexa no fim da coluna
 * completa — os ocultos ficam onde estavam.
 */
export function indiceDeDestino(
  visiveis: WorkItemEquipe[],
  completas: WorkItemEquipe[],
  indiceVisivel: number,
): number {
  if (indiceVisivel >= visiveis.length) return completas.length;
  const vizinho = visiveis[indiceVisivel];
  const naCompleta = vizinho ? completas.findIndex((i) => i.id === vizinho.id) : -1;
  return naCompleta >= 0 ? naCompleta : Math.min(indiceVisivel, completas.length);
}

/**
 * Decide o que fazer com o resultado de um arrasto do Quadro.
 *
 * A-02: a origem/destino do arrasto é a COLUNA (`droppableId` = `coluna.id`,
 * não mais o status — duas colunas podem ter o mesmo status), então o veredito
 * passa pela MESMA regra pura de `colunasPorTime` (`validarMovimento`) que já
 * cobre a vitrine `TarefasExemplo`. Para o time sem colunas próprias
 * (`colunasPadraoTrilho`), `coluna.id === coluna.status`, então o resultado é
 * idêntico ao de antes da etapa.
 *
 * @param result        resultado do `onDragEnd` do `@hello-pangea/dnd`
 * @param colunas       as colunas do quadro (origem e destino saem daqui)
 * @param porColuna     cartões agrupados por `coluna.id` (`agruparPorColuna`)
 * @param doingCount    contagem REAL de "Fazendo" para a trava de WIP; sem ela,
 *                       soma as colunas com status `doing` (mesma regra de antes)
 * @param porColunaCompleta cartões SEM o recorte do filtro (lista completa do
 *                       hook); quando vem, o índice de destino é traduzido por
 *                       ela (#423)
 * @param limitePorPessoa A-05: presente = quadro de time; o limite pessoal de 3
 *                       sai e vale o `limite_por_pessoa` do quadro (nulo = sem
 *                       teto por pessoa), contando os `doing` do responsável
 */
export function resolveDragEnd(
  result: DropResult,
  colunas: readonly ColunaConfig[],
  porColuna: Record<string, WorkItemEquipe[]>,
  doingCount?: number,
  porColunaCompleta?: Record<string, WorkItemEquipe[]>,
  limitePorPessoa?: number | null,
): DragEndResolution | null {
  const { source, destination } = result;
  if (!destination) return null;

  const origem = colunas.find(c => c.id === source.droppableId);
  const destino = colunas.find(c => c.id === destination.droppableId);
  if (!origem || !destino) return null;
  const item = Object.values(porColuna)
    .flat()
    .find((i) => i.id === result.draggableId);
  if (!item) return null;

  // Reordenação dentro da mesma coluna: o WIP não se aplica (é o caso que a
  // etapa 52 destravou — reorganizar a própria coluna "Fazendo" cheia).
  if (origem.id === destino.id) {
    const coluna = [...(porColuna[origem.id] ?? [])];
    const [movido] = coluna.splice(source.index, 1);
    if (!movido) return null;
    coluna.splice(destination.index, 0, movido);
    return {
      action: 'reorder',
      positions: coluna.map((it, idx) => ({ id: it.id, position: idx })),
    };
  }

  // Aguardando sem motivo não escreve no banco — abre o Sheet pedindo o motivo.
  if (precisaMotivoDeEspera(item.waiting_reason, destino.status)) {
    return { action: 'need_reason', item };
  }

  const doingReal = limitePorPessoa !== undefined
    ? doingDoResponsavel(Object.values(porColunaCompleta ?? porColuna).flat(), item)
    : doingCount ?? colunas
      .filter(c => c.status === 'doing')
      .reduce((n, c) => n + (porColuna[c.id]?.length ?? 0), 0);
  const check = validarMovimento({
    item,
    destino,
    // Com filtro, a coluna visível é um recorte: o teto conta a coluna inteira.
    naColuna: ((porColunaCompleta ?? porColuna)[destino.id] ?? []).length,
    doingCount: doingReal,
    waitingReason: item.waiting_reason ?? undefined,
    ...(limitePorPessoa !== undefined ? { limitePorPessoa } : {}),
  });
  if (!check.ok) return { action: 'blocked', reason: check.reason };

  return {
    action: 'move',
    item,
    to: destino.status,
    opts: {
      // O índice de destino vai junto para persistir a ordem das duas colunas.
      // Com filtro (#423) ele é traduzido do recorte visível para a coluna
      // completa — é nessa que o hook reinsere o item.
      index: porColunaCompleta
        ? indiceDeDestino(porColuna[destino.id] ?? [], porColunaCompleta[destino.id] ?? [], destination.index)
        : destination.index,
      coluna_id: destino.id,
      ...(limitePorPessoa !== undefined ? { limitePorPessoa } : {}),
      ...(destino.status === 'waiting' && item.waiting_reason
        ? { waitingReason: item.waiting_reason }
        : {}),
    },
  };
}
