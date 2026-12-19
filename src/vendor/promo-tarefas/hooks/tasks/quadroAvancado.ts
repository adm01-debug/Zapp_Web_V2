/**
 * Raias, ações em lote e filtros salvos do quadro (RB-002, peça 4).
 *
 * Origem: `Fast_Gravacoes_V2/src/pages/KanbanBoard.tsx` —
 *  - `swimlaneGroups` (agrupa o quadro por um atributo, esconde raia vazia, "Sem X"
 *    por último);
 *  - `handleBulkAction` (valida TODOS os cartões antes de mexer em qualquer um;
 *    aplica com `Promise.allSettled` e conta as falhas);
 *  - filtros guardados em `localStorage` com `safeGetItem` (leitura que nunca quebra),
 *    aqui nomeados e em lista.
 * Puro: o armazenamento entra por parâmetro; nada de React nem de banco.
 */
import { applyTransition, canTransition } from './workItemMachine';
import { DEFAULT_FILTERS, type TasksFilters } from './workItemFilters';
import { podeConcluir } from './checklistObrigatorio';
import type { Priority, WorkItemStatus } from './workItem.types';
import type { WorkItemEquipe } from './workItemExtra.types';

// ---------------------------------------------------------------------------
// Raias
// ---------------------------------------------------------------------------

export type RaiaModo = 'none' | 'responsavel' | 'prioridade' | 'time';

export interface Raia {
  id: string;
  rotulo: string;
  itens: WorkItemEquipe[];
}

const ORDEM_PRIORIDADE: Priority[] = ['urgent', 'high', 'medium', 'low'];
const ROTULO_PRIORIDADE: Record<Priority, string> = { urgent: 'Urgente', high: 'Alta', medium: 'Média', low: 'Baixa' };
const SEM = '__sem__';

/** Agrupa em raias; raia vazia some. `nomes` traduz id de pessoa/time em rótulo. */
export function agruparEmRaias(
  itens: readonly WorkItemEquipe[],
  modo: RaiaModo,
  nomes: Readonly<Record<string, string>> = {},
): Raia[] | null {
  if (modo === 'none') return null;
  const chaveDe = (i: WorkItemEquipe): string =>
    (modo === 'responsavel' ? i.assigned_to : modo === 'time' ? i.time_id : i.priority) || SEM;
  const grupos = new Map<string, WorkItemEquipe[]>();
  for (const i of itens) {
    const k = chaveDe(i);
    grupos.set(k, [...(grupos.get(k) ?? []), i]);
  }
  const rotulo = (k: string): string =>
    k === SEM
      ? modo === 'time' ? 'Sem time' : 'Sem responsável'
      : modo === 'prioridade' ? ROTULO_PRIORIDADE[k as Priority] ?? k : nomes[k] ?? k;
  const chaves = [...grupos.keys()].sort((a, b) => {
    if (a === SEM || b === SEM) return a === SEM ? 1 : -1;
    if (modo === 'prioridade') return ORDEM_PRIORIDADE.indexOf(a as Priority) - ORDEM_PRIORIDADE.indexOf(b as Priority);
    return rotulo(a).localeCompare(rotulo(b), 'pt-BR');
  });
  return chaves.map((k) => ({ id: k, rotulo: rotulo(k), itens: grupos.get(k) ?? [] }));
}

// ---------------------------------------------------------------------------
// Ações em lote
// ---------------------------------------------------------------------------

export type AcaoEmLote =
  | { tipo: 'mover'; para: WorkItemStatus; motivoEspera?: string }
  | { tipo: 'delegar'; para: string }
  | { tipo: 'prioridade'; para: Priority };

export type MotivoRecusaLote =
  | 'invalid_transition' | 'wip_full' | 'waiting_reason_required' | 'checklist_obrigatorio'
  | 'campo_travado' | 'responsavel_invalido';

export interface RecusaLote { id: string; titulo: string; motivo: MotivoRecusaLote }

export interface PlanoLote {
  /** Novo estado de cada cartão, na ordem em que foram selecionados. */
  alteracoes: Array<{ id: string; antes: WorkItemEquipe; depois: WorkItemEquipe }>;
}

/**
 * Valida o lote INTEIRO antes de mexer em qualquer cartão (como o FG): uma recusa
 * cancela tudo e devolve a lista. O limite de "Fazendo" conta os que o próprio
 * lote já levou para lá.
 */
export function planejarLote(
  todos: readonly WorkItemEquipe[],
  ids: readonly string[],
  acao: AcaoEmLote,
  now: Date = new Date(),
): { ok: true; plano: PlanoLote } | { ok: false; recusas: RecusaLote[] } {
  const escolhidos = ids.map((id) => todos.find((i) => i.id === id)).filter((i): i is WorkItemEquipe => !!i);
  const recusas: RecusaLote[] = [];
  const alteracoes: PlanoLote['alteracoes'] = [];
  let doing = todos.filter((i) => i.status === 'doing' && !ids.includes(i.id)).length;

  for (const antes of escolhidos) {
    const recusar = (motivo: MotivoRecusaLote) => recusas.push({ id: antes.id, titulo: antes.title, motivo });
    if (acao.tipo === 'mover') {
      const r = canTransition(antes.status, acao.para, { doingCount: doing, waitingReason: acao.motivoEspera });
      if (!r.ok) { recusar(r.reason); continue; }
      if (acao.para === 'done') {
        const c = podeConcluir(antes.checklist);
        if (!c.ok) { recusar(c.reason); continue; }
      }
      // os escolhidos que já estão em Fazendo ficaram fora da contagem-base: entram aqui
      if (acao.para === 'doing') doing += 1;
      const movido = applyTransition(antes, acao.para, now);
      alteracoes.push({
        id: antes.id, antes,
        depois: { ...antes, ...movido, ...(acao.para === 'waiting' ? { waiting_reason: acao.motivoEspera!.trim() } : {}) },
      });
    } else if (acao.tipo === 'delegar') {
      if (!acao.para.trim()) { recusar('responsavel_invalido'); continue; }
      if (antes.campos_travados?.some((c) => c === 'assigned_to' || c === 'responsavel_id')) { recusar('campo_travado'); continue; }
      if (antes.status === 'done' || antes.status === 'cancelled') { recusar('invalid_transition'); continue; }
      alteracoes.push({ id: antes.id, antes, depois: { ...antes, assigned_to: acao.para } });
    } else {
      if (antes.campos_travados?.includes('priority') || antes.campos_travados?.includes('prioridade')) { recusar('campo_travado'); continue; }
      alteracoes.push({ id: antes.id, antes, depois: { ...antes, priority: acao.para } });
    }
  }
  return recusas.length > 0 ? { ok: false, recusas } : { ok: true, plano: { alteracoes } };
}

export interface ResultadoLote {
  feitos: string[];
  falhas: Array<{ id: string; erro: string }>;
}

/** Aplica o plano com `allSettled`: uma falha não impede as outras, e todas são contadas. */
export async function executarLote(
  plano: PlanoLote,
  aplicar: (id: string, depois: WorkItemEquipe) => Promise<void>,
): Promise<ResultadoLote> {
  const r = await Promise.allSettled(plano.alteracoes.map((a) => aplicar(a.id, a.depois)));
  const resultado: ResultadoLote = { feitos: [], falhas: [] };
  r.forEach((x, i) => {
    const id = plano.alteracoes[i].id;
    if (x.status === 'fulfilled') resultado.feitos.push(id);
    else resultado.falhas.push({ id, erro: x.reason instanceof Error ? x.reason.message : String(x.reason) });
  });
  return resultado;
}

// ---------------------------------------------------------------------------
// Filtros salvos
// ---------------------------------------------------------------------------

export interface FiltroSalvo {
  id: string;
  nome: string;
  filtros: TasksFilters;
  raia: RaiaModo;
}

export interface ArmazenamentoSimples {
  getItem(chave: string): string | null;
  setItem(chave: string, valor: string): void;
}

export const MAX_FILTROS_SALVOS = 20;
export const MAX_NOME_FILTRO = 40;
export const CHAVE_FILTROS_SALVOS = 'promo-tarefas:filtros-salvos';

const RAIAS: RaiaModo[] = ['none', 'responsavel', 'prioridade', 'time'];

function ehFiltroSalvo(v: unknown): v is FiltroSalvo {
  const o = v as FiltroSalvo | null;
  return !!o && typeof o.id === 'string' && typeof o.nome === 'string' && RAIAS.includes(o.raia) &&
    typeof o.filtros === 'object' && o.filtros !== null;
}

/** Leitura que nunca quebra: armazenamento ausente, JSON ruim ou item torto viram lista vazia. */
export function lerFiltrosSalvos(armazenamento: ArmazenamentoSimples | null | undefined, chave = CHAVE_FILTROS_SALVOS): FiltroSalvo[] {
  try {
    const bruto = armazenamento?.getItem(chave);
    const lista: unknown = bruto ? JSON.parse(bruto) : [];
    if (!Array.isArray(lista)) return [];
    return lista.filter(ehFiltroSalvo).map((f) => ({ ...f, filtros: { ...DEFAULT_FILTERS, ...f.filtros } }));
  } catch {
    return [];
  }
}

export function gravarFiltrosSalvos(armazenamento: ArmazenamentoSimples | null | undefined, lista: readonly FiltroSalvo[], chave = CHAVE_FILTROS_SALVOS): boolean {
  try {
    armazenamento?.setItem(chave, JSON.stringify(lista));
    return !!armazenamento;
  } catch {
    return false;
  }
}

/** Salva (ou troca, se o nome já existe — sem diferenciar maiúscula) um filtro. */
export function salvarFiltro(
  lista: readonly FiltroSalvo[],
  nome: string,
  filtros: TasksFilters,
  raia: RaiaModo,
  novoId: () => string,
): { ok: true; lista: FiltroSalvo[] } | { ok: false; motivo: 'nome_vazio' | 'limite' } {
  const limpo = nome.trim().slice(0, MAX_NOME_FILTRO);
  if (limpo === '') return { ok: false, motivo: 'nome_vazio' };
  const existente = lista.find((f) => f.nome.toLocaleLowerCase('pt-BR') === limpo.toLocaleLowerCase('pt-BR'));
  if (!existente && lista.length >= MAX_FILTROS_SALVOS) return { ok: false, motivo: 'limite' };
  const novo: FiltroSalvo = { id: existente?.id ?? novoId(), nome: limpo, filtros: { ...filtros }, raia };
  return { ok: true, lista: existente ? lista.map((f) => (f.id === existente.id ? novo : f)) : [...lista, novo] };
}

/** Tira o filtro salvo da LISTA do usuário (não apaga dado de negócio). */
export function removerFiltroSalvo(lista: readonly FiltroSalvo[], id: string): FiltroSalvo[] {
  return lista.filter((f) => f.id !== id);
}
