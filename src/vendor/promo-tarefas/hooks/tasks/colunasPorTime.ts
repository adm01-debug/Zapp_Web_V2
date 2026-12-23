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

/** Tipo do quadro (A-03): quem vê é decidido pela RLS (`tarefas_pode_ver_quadro`). */
export type TipoQuadro = 'time' | 'cargo' | 'departamento' | 'rotina';

export interface QuadroConfig {
  id: string;
  sistema: string;
  time_id: string;
  nome: string;
  ativo: boolean;
  // A-03: opcionais para quem monta a config à mão (vitrine, testes) seguir valendo.
  tipo?: TipoQuadro;
  cargo_id?: string | null;
  departamento_id?: string | null;
  /** Nome curto do quadro na URL (`?quadro=<slug>`), único por sistema. */
  slug?: string | null;
  /** Ordem no seletor do modo Quadro. */
  posicao?: number;
  /** A-05: teto de cartões em `doing` por responsável NESTE quadro; nulo = sem teto por pessoa. */
  limite_por_pessoa?: number | null;
}

/** Quadros e colunas que a pessoa vê (a RLS já recortou), como a fonte devolve. */
export interface ConfigQuadros {
  quadros: QuadroConfig[];
  colunas: ColunaConfig[];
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

/**
 * A-03: os quadros ativos do sistema que a pessoa vê, na ordem do seletor
 * (`posicao`, depois nome). Quem vê o quê (time, cargo, departamento, rotina) é
 * a RLS do banco; aqui só ordena e tira os inativos.
 */
export function quadrosVisiveis(quadros: readonly QuadroConfig[], sistema?: string): QuadroConfig[] {
  return quadros
    .filter((q) => q.ativo && (sistema === undefined || q.sistema === sistema))
    .sort((a, b) => (a.posicao ?? 0) - (b.posicao ?? 0) || a.nome.localeCompare(b.nome));
}

/** Chave do quadro na URL: o `slug` quando existe, senão o id. */
export function chaveDoQuadro(quadro: QuadroConfig): string {
  return quadro.slug || quadro.id;
}

/** O quadro da URL (`?quadro=` com slug ou id); sem chave ou chave desconhecida, o 1º da lista. */
export function escolherQuadro(quadros: readonly QuadroConfig[], chave: string | null | undefined): QuadroConfig | null {
  if (chave) {
    const achado = quadros.find((q) => q.slug === chave || q.id === chave);
    if (achado) return achado;
  }
  return quadros[0] ?? null;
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
    // A-05: cartão retido (a regra pediu uma coluna cheia) fica fora das colunas
    // até entrar numa: contá-lo na coluna pedida faria a coluna passar do teto.
    if (item.coluna_retida_id && !item.coluna_id) {
      semColuna.push(item);
      continue;
    }
    const alvo =
      colunas.find((c) => c.id === item.coluna_id) ??
      colunas.find((c) => c.status === item.status) ??
      (item.status === 'cancelled' ? undefined : primeira);
    if (alvo) porColuna[alvo.id].push(item);
    else semColuna.push(item);
  }
  return { porColuna, semColuna };
}

export type BloqueioDeColuna = 'coluna_cheia' | 'limite_por_pessoa';

export interface PedidoMovimento {
  item: WorkItemEquipe;
  destino: ColunaConfig;
  /** Cartões já na coluna de destino. */
  naColuna: number;
  /**
   * Quadro pessoal (sem `limitePorPessoa`): os `doing` da pessoa, contra o limite
   * pessoal de 3 (`WIP_LIMITS`). Quadro de time (com `limitePorPessoa`): os
   * `doing` do RESPONSÁVEL do cartão neste quadro.
   */
  doingCount: number;
  waitingReason?: string;
  /**
   * A-05: presente = quadro de time. O limite pessoal de 3 deixa de valer e vale
   * o `limite_por_pessoa` do quadro (nulo = o quadro não limita por pessoa).
   * Ausente = quadro pessoal, como sempre.
   */
  limitePorPessoa?: number | null;
}

/** Máquina de estados do módulo + o teto (`limite_cartoes`) da coluna configurada. */
export function validarMovimento(p: PedidoMovimento): TransitionResult | { ok: false; reason: BloqueioDeColuna } {
  const jaEstaLa = p.item.coluna_id === p.destino.id;
  if (!jaEstaLa && p.destino.limite_cartoes !== null && p.naColuna >= p.destino.limite_cartoes) {
    return { ok: false, reason: 'coluna_cheia' };
  }
  if (p.limitePorPessoa === undefined) {
    return canTransition(p.item.status, p.destino.status, { doingCount: p.doingCount, waitingReason: p.waitingReason });
  }
  // Quadro de time: a máquina decide a transição sem o limite pessoal (doingCount 0)…
  const transicao = canTransition(p.item.status, p.destino.status, { doingCount: 0, waitingReason: p.waitingReason });
  if (!transicao.ok) return transicao;
  // …e o teto por pessoa é o do quadro, quando ele ligou um (o banco cobra o mesmo).
  if (p.destino.status === 'doing' && p.item.status !== 'doing' && p.limitePorPessoa !== null
      && p.doingCount >= p.limitePorPessoa) {
    return { ok: false, reason: 'limite_por_pessoa' };
  }
  return transicao;
}

/** A-05: `doing` do responsável do cartão neste quadro (o que o `limite_por_pessoa` conta). */
export function doingDoResponsavel(itens: readonly WorkItemEquipe[], item: WorkItemEquipe): number {
  return itens.filter((i) => i.id !== item.id && i.status === 'doing' && i.assigned_to === item.assigned_to).length;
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
