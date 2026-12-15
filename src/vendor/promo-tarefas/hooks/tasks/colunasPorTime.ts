/**
 * Colunas configuráveis por time (RB-002, peça 1).
 *
 * Origem: `Promo_Champions_V2.1/src/hooks/useMultiplePipelines.ts`
 * (`usePipelines` / `usePipelineStages` / `usePipelineDealsByPipeline`): cada
 * funil tem etapas ordenadas (`stage_order`), só as ativas entram e o cartão de
 * etapa desconhecida cai na primeira. Aqui o "funil" é o quadro do time
 * (`tarefa_quadros`) e a "etapa" é a coluna (`tarefa_colunas`), cada uma apontando
 * para um dos 6 status padrão. Puro: a leitura do banco é da fonte do sistema.
 */
import { applyTransition, canTransition } from './workItemMachine';
import { KANBAN_COLUMNS, type TransitionResult, type WorkItemStatus } from './workItem.types';
import type { WorkItemEquipe } from './workItemExtra.types';

export interface QuadroConfig {
  id: string;
  sistema: string;
  time_id: string;
  nome: string;
  ativo: boolean;
}

export interface ColunaConfig {
  id: string;
  quadro_id: string;
  nome: string;
  status: WorkItemStatus;
  posicao: number;
  /** Teto de cartões da coluna (`limite_cartoes`); nulo = sem teto. */
  limite_cartoes: number | null;
  ativo: boolean;
}

/** Quadro ativo do time num sistema (o primeiro por nome, para ser estável). */
export function quadroDoTime(quadros: readonly QuadroConfig[], sistema: string, timeId: string): QuadroConfig | null {
  return (
    quadros
      .filter((q) => q.ativo && q.sistema === sistema && q.time_id === timeId)
      .sort((a, b) => a.nome.localeCompare(b.nome))[0] ?? null
  );
}

/** Colunas ativas do quadro, na ordem configurada. */
export function colunasDoQuadro(colunas: readonly ColunaConfig[], quadroId: string): ColunaConfig[] {
  return colunas
    .filter((c) => c.ativo && c.quadro_id === quadroId)
    .sort((a, b) => a.posicao - b.posicao || a.nome.localeCompare(b.nome));
}

/** Colunas padrão (as 5 do módulo) para o time que ainda não configurou as suas. */
export function colunasPadrao(quadroId: string): ColunaConfig[] {
  return KANBAN_COLUMNS.map((c, i) => ({
    id: `${quadroId}:${c.status}`,
    quadro_id: quadroId,
    nome: c.label,
    status: c.status,
    posicao: i,
    limite_cartoes: null,
    ativo: true,
  }));
}

export interface CartoesPorColuna {
  porColuna: Record<string, WorkItemEquipe[]>;
  /** Fora de qualquer coluna (canceladas, ou quadro sem coluna alguma). */
  semColuna: WorkItemEquipe[];
}

/**
 * Distribui os cartões nas colunas: a `coluna_id` do cartão manda; sem ela vale a
 * primeira coluna com o mesmo status; status sem coluna cai na primeira (regra do
 * Champions para etapa desconhecida). Cancelada não tem coluna: é arquivo morto.
 */
export function agruparPorColuna(itens: readonly WorkItemEquipe[], colunas: readonly ColunaConfig[]): CartoesPorColuna {
  const porColuna: Record<string, WorkItemEquipe[]> = {};
  for (const c of colunas) porColuna[c.id] = [];
  const semColuna: WorkItemEquipe[] = [];
  const primeira = colunas[0];
  for (const item of itens) {
    const alvo =
      colunas.find((c) => c.id === item.coluna_id) ??
      colunas.find((c) => c.status === item.status) ??
      (item.status === 'cancelled' ? undefined : primeira);
    if (alvo) porColuna[alvo.id].push(item);
    else semColuna.push(item);
  }
  return { porColuna, semColuna };
}

export type BloqueioDeColuna = 'coluna_cheia';

export interface PedidoMovimento {
  item: WorkItemEquipe;
  destino: ColunaConfig;
  /** Cartões já na coluna de destino. */
  naColuna: number;
  doingCount: number;
  waitingReason?: string;
}

/** Máquina de estados do módulo + o teto (`limite_cartoes`) da coluna configurada. */
export function validarMovimento(p: PedidoMovimento): TransitionResult | { ok: false; reason: BloqueioDeColuna } {
  const jaEstaLa = p.item.coluna_id === p.destino.id;
  if (!jaEstaLa && p.destino.limite_cartoes !== null && p.naColuna >= p.destino.limite_cartoes) {
    return { ok: false, reason: 'coluna_cheia' };
  }
  return canTransition(p.item.status, p.destino.status, { doingCount: p.doingCount, waitingReason: p.waitingReason });
}

/** Move o cartão para a coluna (estado e `coluna_id`), imutável. */
export function moverParaColuna(
  item: WorkItemEquipe,
  destino: ColunaConfig,
  now: Date = new Date(),
  waitingReason?: string,
): WorkItemEquipe {
  const movido = item.status === destino.status ? item : applyTransition(item, destino.status, now);
  const espera = destino.status === 'waiting' ? { waiting_reason: waitingReason?.trim() || movido.waiting_reason } : {};
  return { ...item, ...movido, ...espera, coluna_id: destino.id };
}
