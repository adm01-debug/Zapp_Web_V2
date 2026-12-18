/**
 * useMyWorkItems — hook unico das tarefas pessoais do usuario.
 *
 * ---------------------------------------------------------------------------
 * API PUBLICA (etapa 18)
 * ---------------------------------------------------------------------------
 *   const {
 *     items, isLoading, isError, refetch,   // estado da query
 *     byDue, byStatus, kpis,                // derivados (memoizados)
 *     create, update, move, reorder,        // mutations (todas otimistas)
 *     complete, reopen, cancel, deleteItem, // atalhos de fluxo
 *     snooze, setReminder,                  // alarme
 *     isCreating, isMoving,                 // flags de pending
 *   } = useMyWorkItems({ contactId?, includeCancelled? });
 *
 * Regras que valem para quem consome:
 *  - `move(item, to, { index?, waitingReason? })`. Quando `index` vem, a ordem
 *    das colunas de origem e destino e recalculada e gravada num unico upsert em
 *    lote (etapa 15); sem `index` so o status muda.
 *  - `snooze(item, minutes | 'tomorrow9')` e `setReminder(item, iso | null)`
 *    zeram `notified_at` (o alarme volta a poder disparar). Horario no passado
 *    alem da tolerancia de 60s lanca `Error` com `blocked: 'remind_in_past'`.
 *  - Toda mutation e otimista: `onMutate` aplica no cache, `onError` restaura o
 *    valor anterior e avisa, `onSettled` invalida (etapa 14).
 *  - A query key NAO inclui `includeDone` (B13): Lista, Quadro e Agenda
 *    compartilham a MESMA query, entao trocar de modo nao dispara request.
 *    `done` vem sempre dos ultimos 30 dias e o recorte de 7 dias e local
 *    (`bucketByDue`); `cancelled` so entra com `includeCancelled`.
 *  - `deleteItem` e alias de `cancel` (decisao D8): cancelar tem undo.
 *  - `hasMounted` nao faz parte da API: a flag de animacao de entrada vive em
 *    `TasksModule` (etapa 18).
 */
import { useMemo, useEffect, useRef, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';
import { undoToast } from '../../lib/undoToast';
import { obterAdaptadorTarefas, type LinhaTarefa, type PatchTarefa, type NovaTarefa } from '../../adapter';
import {
  canTransition,
  applyTransition,
  countDoing,
} from './workItemMachine';
import { bucketByDue, bucketByStatus, isOverdue, kpis } from './workItemAggregates';
import type { WorkItem, WorkItemStatus, Priority, WorkItemContact } from './workItem.types';

export type { WorkItemContact };

export const TAREFA_CRIADA_TOAST_ID = 'tarefa-criada';

// O banco fica atras do adaptador (`src/adapter.ts`): este hook nao importa
// Supabase. As linhas chegam e saem no vocabulario da tabela (`LinhaTarefa`,
// `PatchTarefa`, `NovaTarefa`); cada sistema registra a sua `FonteDeTarefas`.
type TaskUpdate = PatchTarefa;
type TaskRowWithContact = LinhaTarefa;

/** Janela de `done` que a query sempre traz (B13); o recorte de 7d e local. */
export const DONE_WINDOW_DAYS = 30;
/** Tolerancia para `remind_at` no passado (etapa 17). */
export const REMIND_PAST_TOLERANCE_MS = 60_000;

// ---------------------------------------------------------------------------
// Query keys
// ---------------------------------------------------------------------------
// Sem `includeDone` de proposito (B13): e o que faz Lista/Quadro/Agenda
// compartilharem cache e nao refazerem request na troca de modo.
export const workItemsKey = (
  profileId: string,
  opts?: { contactId?: string; includeCancelled?: boolean },
) =>
  [
    'work-items',
    profileId,
    opts?.contactId ?? 'all',
    opts?.includeCancelled ? 'with-cancelled' : 'active',
  ] as const;

export const workItemsBadgeKey = (profileId: string) =>
  ['work-items-badge', profileId] as const;

// ---------------------------------------------------------------------------
// Options e entrada
// ---------------------------------------------------------------------------
interface UseMyWorkItemsOpts {
  /** Quando informado, limita aos itens do contato (aba Tarefas do chat). */
  contactId?: string;
  /** Inclui cancelados (somente filtro "Canceladas"). */
  includeCancelled?: boolean;
}

export interface WorkItemInput {
  title: string;
  description?: string | null;
  contactId?: string | null;
  priority?: Priority;
  dueDate?: string | null;
  remindAt?: string | null;
  status?: WorkItemStatus;
  waitingReason?: string | null;
  /**
   * IA-047 — chave idempotente do clique (uuid estável). Derivada UMA vez por
   * ação na borda (ex.: sugestão de IA) e reusada num duplo submit/retry: o
   * índice único parcial (created_by, client_task_id) garante que o mesmo
   * pedido não cria duas tarefas. Sem ela o hook gera um uuid por chamada.
   */
  clientTaskId?: string | null;
  /** A-03: criar já num quadro de time (e numa coluna dele). Sem isso, tarefa sem quadro. */
  quadroId?: string | null;
  colunaId?: string | null;
}

export interface MoveOpts {
  /** Posicao de destino (drag & drop). Persiste a ordem das duas colunas. */
  index?: number;
  /** Motivo obrigatorio ao mover para `waiting`. */
  waitingReason?: string;
  /** A-03: coluna configurada do quadro de destino (`tarefa_colunas.id`). */
  coluna_id?: string;
  /**
   * A-05: presente = quadro de time. O limite pessoal de 3 nao vale aqui; quem
   * cobra o `limite_por_pessoa` do quadro e o teto da coluna e o banco
   * (`coluna_cheia` / `limite_por_pessoa`), e o quadro ja conferiu antes.
   */
  limitePorPessoa?: number | null;
}

// ---------------------------------------------------------------------------
// Helpers puros
// ---------------------------------------------------------------------------
/** Lanca `remind_in_past` quando o horario ja passou (etapa 17). */
export function assertRemindNotInPast(iso: string | null | undefined, now: Date = new Date()): void {
  if (!iso) return;
  if (new Date(iso).getTime() < now.getTime() - REMIND_PAST_TOLERANCE_MS) {
    throw Object.assign(new Error('remind_in_past'), { blocked: 'remind_in_past' });
  }
}

/** Amanha as 09:00 no fuso local (etapa 16). */
export function tomorrowAtNine(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

/**
 * UUID da chave idempotente do clique (IA-047). Usa o `crypto` do runtime; se
 * ele faltar, devolve `null` — o insert segue sem chave em vez de quebrar a
 * criação (o índice parcial simplesmente não cobre a linha).
 */
export function generateClientTaskId(): string | null {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return typeof c?.randomUUID === 'function' ? c.randomUUID() : null;
}

/**
 * Patch aceito por `update`: tudo do `WorkItemInput` MENOS `status`.
 *
 * Mudanca de coluna e exclusiva de `move()` (valida transicao, motivo de espera
 * e WIP); antes o tipo prometia `status` e `toDbPatch`/`toItemPatch` o
 * descartavam em silencio — quem passasse `status` achava que tinha movido.
 */
export type UpdatePatch = Omit<Partial<WorkItemInput>, 'status'>;

/** Patch de `update` no vocabulario do banco (sem `status`: quem move e `move`). */
function toDbPatch(patch: UpdatePatch): TaskUpdate {
  const out: TaskUpdate = {};
  if (patch.title !== undefined)         out.title = patch.title;
  if (patch.description !== undefined)   out.description = patch.description;
  if (patch.priority !== undefined)      out.priority = patch.priority;
  if (patch.contactId !== undefined)     out.contact_id = patch.contactId;
  if (patch.dueDate !== undefined)       out.due_date = patch.dueDate;
  if (patch.remindAt !== undefined)      out.remind_at = patch.remindAt;
  if (patch.waitingReason !== undefined) out.waiting_reason = patch.waitingReason;
  return out;
}

/** Patch equivalente no tipo do front (para o update otimista). */
function toItemPatch(patch: UpdatePatch): Partial<WorkItem> {
  const out: Partial<WorkItem> = {};
  if (patch.title !== undefined)         out.title = patch.title;
  if (patch.description !== undefined)   out.description = patch.description;
  if (patch.priority !== undefined)      out.priority = patch.priority;
  if (patch.contactId !== undefined)     out.contact_id = patch.contactId;
  if (patch.dueDate !== undefined)       out.due_date = patch.dueDate;
  if (patch.remindAt !== undefined)      out.remind_at = patch.remindAt;
  if (patch.waitingReason !== undefined) out.waiting_reason = patch.waitingReason;
  return out;
}

/** Converte a linha (com contato embutido) no WorkItem do front (etapa 13). A-04: a
 *  coluna "Perdido / Cancelado" usa a mesma conversão. */
export function toWorkItem(row: TaskRowWithContact): WorkItem {
  const { contact, ...rest } = row;
  return {
    ...rest,
    status: rest.status as WorkItemStatus,
    priority: rest.priority as Priority,
    // A coluna e nullable, mas o trigger do banco mantem assigned_to = created_by.
    assigned_to: rest.assigned_to ?? rest.created_by,
    contact: contact ?? null,
  };
}

// ---------------------------------------------------------------------------
// Hook principal
// ---------------------------------------------------------------------------
export function useMyWorkItems(opts: UseMyWorkItemsOpts = {}) {
  const adaptador = obterAdaptadorTarefas();
  const fonte = adaptador.fonte;
  const profileId = adaptador.useUsuarioId();
  const queryClient = useQueryClient();
  const key = workItemsKey(profileId, opts);

  // ---- Query ---------------------------------------------------------------
  const { data: items = [], isLoading, isError, refetch } = useQuery({
    queryKey: key,
    queryFn: async (): Promise<WorkItem[]> => {
      if (!profileId) return [];
      const cutoff = new Date(Date.now() - DONE_WINDOW_DAYS * 86_400_000).toISOString();
      // B13: done so dos ultimos 30 dias; cancelled so com `includeCancelled`.
      // R2-MOD-054: a fonte le TODAS as paginas e lanca se a leitura ficar
      // incompleta (nunca devolve um lote truncado como se fosse o universo).
      const rows = await fonte.listar({
        usuarioId: profileId,
        contactId: opts.contactId,
        includeCancelled: opts.includeCancelled,
        concluidasDesde: cutoff,
      });
      return rows.map(toWorkItem);
    },
    enabled: !!profileId,
    staleTime: 30_000,
  });

  // ---- Realtime ------------------------------------------------------------
  useEffect(() => {
    if (!profileId) return;
    // Um canal por montagem (o nome unico fica com a fonte): duas instancias
    // vivas na mesma pagina (ChatPanel + aba Tarefas) nao derrubam uma a outra.
    return fonte.assinarMudancas(profileId, () => {
      queryClient.invalidateQueries({ queryKey: ['work-items', profileId] });
      // B6: o badge conta o mesmo dado, entao cai junto no mesmo canal.
      queryClient.invalidateQueries({ queryKey: ['work-items-badge', profileId] });
    });
  }, [fonte, profileId, queryClient]);

  // ---- Infra de mutation otimista (etapa 14) -------------------------------
  const listKey: QueryKey = ['work-items', profileId];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: listKey });
    queryClient.invalidateQueries({ queryKey: ['work-items-badge', profileId] });
  };

  /** Cancela as queries da lista e guarda o cache anterior de todas elas. */
  const beginOptimistic = async () => {
    await queryClient.cancelQueries({ queryKey: listKey });
    return queryClient.getQueriesData<WorkItem[]>({ queryKey: listKey });
  };

  /** Aplica uma transformacao em TODAS as listas em cache do usuario. */
  const patchCache = (updater: (items: WorkItem[]) => WorkItem[]) => {
    queryClient.setQueriesData<WorkItem[]>({ queryKey: listKey }, (old) =>
      old ? updater(old) : old
    );
  };

  /** Restaura exatamente o que existia antes. */
  const rollback = (snapshot: Array<[QueryKey, WorkItem[] | undefined]>) => {
    for (const [k, v] of snapshot) {
      if (v !== undefined) queryClient.setQueryData(k, v);
    }
  };

  // create
  const createMutation = useMutation({
    mutationFn: async (input: WorkItemInput) => {
      assertRemindNotInPast(input.remindAt);
      // Item novo entra no topo da coluna (etapa 15): position = min(coluna) - 1.
      const targetStatus = input.status ?? 'backlog';
      const posicoes = items.filter((i) => i.status === targetStatus).map((i) => i.position);
      const position = posicoes.length ? Math.min(...posicoes) - 1 : 0;
      // IA-047: o INSERT sempre carrega a chave idempotente do clique. Com a
      // chave explícita, repetir o mesmo pedido cai no índice único parcial
      // (created_by, client_task_id); sem chave (chamador antigo), geramos uma
      // agora para não deixar a coluna nula em cotações novas.
      const clientTaskId = input.clientTaskId ?? generateClientTaskId();
      const row: NovaTarefa = {
        title: input.title,
        description: input.description ?? null,
        contact_id: input.contactId ?? null,
        created_by: profileId,
        assigned_to: profileId,           // sempre = created_by
        priority: input.priority ?? 'medium',
        status: targetStatus,
        position,
        due_date: input.dueDate ?? null,
        remind_at: input.remindAt ?? null,
        waiting_reason: input.waitingReason ?? null,
        client_task_id: clientTaskId,
        // Só quando vem: a fonte do Zapp grava a linha como está e não tem essas colunas.
        ...(input.quadroId ? { quadro_id: input.quadroId, coluna_id: input.colunaId ?? null } : {}),
      };
      // Devolve o id: quem cria fora do modulo precisa dele para abrir o item
      // (o /remind da fase F abria o Sheet e fazia uma leitura extra so para isso).
      // Chave única (created_by, client_task_id) ja existente: a fonte devolve
      // null — o pedido é idempotente, não é erro para o usuário.
      return fonte.inserir(row);
    },
    onSettled: () => invalidate(),
    onSuccess: () => { toast.success('Tarefa criada', { id: TAREFA_CRIADA_TOAST_ID }); },
    onError: (err: Error & { blocked?: string }) => {
      if (err.blocked === 'remind_in_past') toast.error('O horario do aviso ja passou');
      else toast.error('Erro ao criar tarefa');
    },
  });

  /**
   * IA-047 — dedupe do duplo submit. Duas chamadas de criação com a MESMA
   * `clientTaskId` (dois cliques antes de a primeira resolver) compartilham a
   * mesma promise: só o primeiro insert sai. Sem chave, cada chamada é uma
   * intenção nova. Após resolver/falhar, a chave é liberada (um clique
   * deliberado mais tarde é de novo um novo caminho — e, ainda assim, a
   * constraint do banco barra um segundo INSERT com a mesma chave).
   */
  const inFlightCreates = useRef<Map<string, Promise<string | null>>>(new Map());
  const createOnce = useCallback(
    (input: WorkItemInput): Promise<string | null> => {
      const key = input.clientTaskId ?? null;
      if (key) {
        const emVoo = inFlightCreates.current.get(key);
        if (emVoo) return emVoo;
      }
      const promise = createMutation.mutateAsync(input).finally(() => {
        if (key) inFlightCreates.current.delete(key);
      });
      if (key) inFlightCreates.current.set(key, promise);
      return promise;
    },
    [createMutation],
  );

  // update (otimista)
  const updateMutation = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: UpdatePatch }) => {
      if (patch.remindAt !== undefined) assertRemindNotInPast(patch.remindAt);
      await fonte.atualizar(id, toDbPatch(patch));
    },
    onMutate: async ({ id, patch }) => {
      const snapshot = await beginOptimistic();
      const itemPatch = toItemPatch(patch);
      patchCache((list) => list.map((i) => (i.id === id ? { ...i, ...itemPatch } : i)));
      return { snapshot };
    },
    onError: (err: Error & { blocked?: string; hint?: string }, _vars, ctx) => {
      if (ctx) rollback(ctx.snapshot);
      if (err.blocked === 'remind_in_past') toast.error('O horario do aviso ja passou');
      else if (err.hint === 'prazo_travado') toast.error('So quem criou a tarefa ou o chefe do responsavel muda o prazo');
      else toast.error('Erro ao atualizar tarefa');
    },
    onSettled: () => invalidate(),
  });

  /** Persiste a ordem das colunas de origem e destino num unico upsert (etapa 15). */
  const persistPositions = async (item: WorkItem, to: WorkItemStatus, index: number) => {
    // Derivado localmente (e nao do memo `byStatus`): manter o memo puro e o que
    // o react-compiler exige para preservar a memorizacao.
    const cols = bucketByStatus(items);
    const target = (cols[to] ?? []).filter((i) => i.id !== item.id);
    target.splice(Math.max(0, Math.min(index, target.length)), 0, { ...item, status: to });
    const source = (cols[item.status] ?? []).filter((i) => i.id !== item.id);

    // `created_by` e `title` sao NOT NULL sem default no banco: o upsert precisa
    // leva-los para a linha nao esbarrar em not-null.
    const rows = [
      ...target.map((it, idx) => ({ id: it.id, position: idx, title: it.title, created_by: it.created_by || profileId })),
      ...source.map((it, idx) => ({ id: it.id, position: idx, title: it.title, created_by: it.created_by || profileId })),
    ];
    await fonte.gravarPosicoes(rows);
  };

  // move (transicao de status, otimista)
  const moveMutation = useMutation({
    mutationFn: async ({ item, to, opts: moveOpts }: { item: WorkItem; to: WorkItemStatus; opts?: MoveOpts }) => {
      const quadroDeTime = moveOpts?.limitePorPessoa !== undefined;
      const doingCount = quadroDeTime ? 0 : countDoing(items);
      const result = canTransition(item.status, to, {
        doingCount,
        waitingReason: moveOpts?.waitingReason,
      });
      if (!result.ok) throw Object.assign(new Error(result.reason), { blocked: result.reason });

      const patch: TaskUpdate = { status: to };
      if (moveOpts?.coluna_id) patch.coluna_id = moveOpts.coluna_id;
      if (to === 'waiting' && moveOpts?.waitingReason) patch.waiting_reason = moveOpts.waitingReason;
      if (to !== 'waiting') patch.waiting_reason = null;
      if (to === 'done' || to === 'cancelled') {
        patch.completed_at = new Date().toISOString();
        patch.remind_at    = null;
        patch.notified_at  = null;
      }
      if (to === 'doing' && !item.started_at) patch.started_at = new Date().toISOString();
      if (item.status === 'done' && to === 'todo')  patch.completed_at = null;

      await fonte.atualizar(item.id, patch);

      if (moveOpts?.index !== undefined && item.status !== to) {
        await persistPositions(item, to, moveOpts.index);
      }
    },
    onMutate: async ({ item, to, opts: moveOpts }) => {
      const snapshot = await beginOptimistic();
      patchCache((list) =>
        list.map((i) =>
          i.id === item.id
            ? {
                ...applyTransition(i, to),
                ...(to === 'waiting' && moveOpts?.waitingReason ? { waiting_reason: moveOpts.waitingReason } : {}),
                ...(moveOpts?.index !== undefined ? { position: moveOpts.index } : {}),
                ...(moveOpts?.coluna_id ? { coluna_id: moveOpts.coluna_id } : {}),
              }
            : i
        )
      );
      return { snapshot };
    },
    onError: (err: Error & { blocked?: string }, _vars, ctx) => {
      if (ctx) rollback(ctx.snapshot);
      if (err.blocked === 'wip_full')
        toast.error('Limite de Fazendo atingido (max. 3). Conclua ou mova um item antes.');
      else if (err.blocked === 'waiting_reason_required')
        toast.error('Escreva o motivo da espera antes de mover.');
      // A-05: as travas do banco (tarefas_conferir_coluna) chegam pelo hint do erro.
      else if ((err as { hint?: string }).hint === 'coluna_cheia')
        toast.error('A coluna está cheia. Conclua ou mova um item antes.');
      else if ((err as { hint?: string }).hint === 'limite_por_pessoa')
        toast.error('O responsável já está no limite de tarefas em andamento deste quadro.');
      // A-06: tarefa de regra (ou quadro que exige) só conclui com o resultado escrito.
      else if ((err as { hint?: string }).hint === 'resultado_obrigatorio')
        toast.error('Escreva o resultado no painel da tarefa antes de concluir.');
      else
        toast.error('Erro ao mover tarefa');
    },
    onSettled: () => invalidate(),
  });

  // reorder (posicao manual dentro da coluna)
  const reorderMutation = useMutation({
    mutationFn: async (positions: Array<{ id: string; position: number }>) => {
      const byId = new Map(items.map((i) => [i.id, i]));
      const rows = positions
        .map((p) => {
          const it = byId.get(p.id);
          return it
            ? { id: p.id, position: p.position, title: it.title, created_by: it.created_by || profileId }
            : null;
        })
        .filter((r): r is { id: string; position: number; title: string; created_by: string } => r !== null);
      if (rows.length === 0) return;
      await fonte.gravarPosicoes(rows);
    },
    onMutate: async (positions) => {
      const snapshot = await beginOptimistic();
      const posById = new Map(positions.map((p) => [p.id, p.position]));
      patchCache((list) =>
        list.map((i) => (posById.has(i.id) ? { ...i, position: posById.get(i.id)! } : i))
      );
      return { snapshot };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx) rollback(ctx.snapshot);
      toast.error('Erro ao reordenar tarefas');
    },
    onSettled: () => invalidate(),
  });

  /**
   * R2-MOD-053 — reverte cancelamento/conclusão ao snapshot capturado ANTES da
   * ação. O trigger do banco zera `remind_at`/`notified_at` ao entrar em
   * done/cancelled (20260928140000_tasks_unify_reminders_kanban.sql) e o patch de
   * cancel/complete não os repõe; por isso o undo reescreve status, completed_at
   * E o alarme a partir do item original. A escrita é conferida: erro do
   * PostgREST/RLS E 0 linhas contam como falha (o RLS filtra sem lançar), então
   * quem diz "Ação desfeita" só confirma depois deste await resolver.
   */
  const restoreSnapshot = async (item: WorkItem) => {
    const linhas = await fonte.atualizarContando(item.id, {
      status: item.status,
      completed_at: item.completed_at,
      remind_at: item.remind_at,
      notified_at: item.notified_at,
    });
    if (linhas === 0) throw new Error('undo_no_rows');
    invalidate();
  };

  /** Cancelamento (D8): soft, com undo. `deleteItem` e alias disto.
   *  A-04: com `motivo` (lista fechada do quadro), o banco confere e grava; sem
   *  motivo (fonte do Zapp) o patch sai como antes, sem a chave nova. */
  const cancelMutation = useMutation({
    mutationFn: async ({ item, motivo }: { item: WorkItem; motivo?: string }) => {
      await fonte.atualizar(item.id, {
        status: 'cancelled',
        completed_at: new Date().toISOString(),
        ...(motivo ? { motivo_cancelamento: motivo } : {}),
      });
    },
    onMutate: async ({ item }) => {
      const snapshot = await beginOptimistic();
      patchCache((list) => list.map((i) => (i.id === item.id ? applyTransition(i, 'cancelled') : i)));
      return { snapshot };
    },
    onError: (err, _vars, ctx) => {
      if (ctx) rollback(ctx.snapshot);
      const hint = (err as { hint?: string }).hint;
      if (hint === 'motivo_cancelamento_obrigatorio' || hint === 'motivo_cancelamento_invalido')
        toast.error('Escolha um motivo da lista do quadro para cancelar.');
      else toast.error('Erro ao remover tarefa');
    },
    onSettled: () => invalidate(),
  });

  const cancel = async (item: WorkItem, motivo?: string) => {
    await cancelMutation.mutateAsync({ item, motivo });
    undoToast({
      message: motivo ? `Tarefa cancelada: ${motivo}` : 'Tarefa removida',
      onUndo: () => restoreSnapshot(item),
    });
  };

  // complete com undo
  const complete = async (item: WorkItem) => {
    await moveMutation.mutateAsync({ item, to: 'done' });
    undoToast({
      message: 'Tarefa concluida',
      // Desfazer devolve ao estado EXATO de antes (todo/doing/waiting) e rearma
      // o alarme — antes forçava 'todo' e perdia o lembrete.
      onUndo: () => restoreSnapshot(item),
    });
  };

  // reopen
  const reopen = async (item: WorkItem) => {
    await moveMutation.mutateAsync({ item: { ...item, status: 'done' }, to: 'todo' });
  };

  /** Adia o aviso (etapa 16): `remind_at` novo e `notified_at` zerado. */
  const snooze = async (item: WorkItem, minutes: number | 'tomorrow9') => {
    const when = minutes === 'tomorrow9'
      ? tomorrowAtNine()
      : new Date(Date.now() + Math.max(1, minutes) * 60_000);
    try {
      await fonte.atualizar(item.id, { remind_at: when.toISOString(), notified_at: null });
    } catch { toast.error('Erro ao adiar o aviso'); return; }
    invalidate();
    toast.success(minutes === 'tomorrow9' ? 'Aviso adiado para amanha, 9h' : 'Aviso adiado');
  };

  /** Define (iso) ou remove (null) o alarme (etapa 17). */
  const setReminder = async (item: WorkItem, iso: string | null) => {
    try {
      assertRemindNotInPast(iso);
    } catch (err) {
      toast.error('O horario do aviso ja passou');
      throw err;
    }
    try {
      await fonte.atualizar(item.id, { remind_at: iso, notified_at: null });
    } catch { toast.error('Erro ao definir o aviso'); return; }
    invalidate();
  };

  // ---- Dados derivados (memoizados) ----------------------------------------
  const byDue    = useMemo(() => bucketByDue(items), [items]);
  const byStatus = useMemo(() => bucketByStatus(items), [items]);
  const kpiData  = useMemo(() => kpis(items), [items]);

  return {
    items,
    isLoading,
    isError,
    refetch,
    // buckets
    byDue,
    byStatus,
    kpis: kpiData,
    // mutations
    // `create` segue devolvendo void (varios consumidores tipam assim); quem precisa
    // do id da tarefa criada usa `createAndGetId` (fase F: o /remind abre o item).
    // IA-047: as duas passam por `createOnce`, que deduplica pelo `clientTaskId`.
    create:   async (input: WorkItemInput) => { await createOnce(input); },
    createAndGetId: (input: WorkItemInput) => createOnce(input),
    update:   (id: string, patch: UpdatePatch) => updateMutation.mutateAsync({ id, patch }),
    move:     (item: WorkItem, to: WorkItemStatus, opts?: MoveOpts) =>
                moveMutation.mutateAsync({ item, to, opts }),
    reorder:  (positions: Array<{ id: string; position: number }>) =>
                reorderMutation.mutateAsync(positions),
    complete,
    reopen,
    cancel,
    deleteItem: cancel,          // alias (D8)
    snooze,
    setReminder,
    isCreating: createMutation.isPending,
    isMoving:   moveMutation.isPending,
  };
}

// ---------------------------------------------------------------------------
// Adaptador de compatibilidade — useMyTasks legado chama este hook
// ---------------------------------------------------------------------------
/** @deprecated use useMyWorkItems */
// Adaptador de compat: useMyTasks = useMyWorkItems (re-exportado em useMyTasks.ts)

// ---------------------------------------------------------------------------
// Badge (B6) — atrasadas + avisos ja avisados e nao tratados
// ---------------------------------------------------------------------------
const EMPTY_BADGE_INFO = { count: 0, hasOverdue: false } as const;

export interface WorkItemsBadgeInfo {
  /** Atrasadas + avisos ja disparados e nao tratados (mesma regra do badge). */
  count: number;
  /** Ha alguma tarefa com prazo vencido? Decide a COR do badge (etapa 62). */
  hasOverdue: boolean;
}

/** Badge do item Tarefas com a informacao de cor (etapa 62). */
export function useMyWorkItemsBadgeInfo(): WorkItemsBadgeInfo {
  const adaptador = obterAdaptadorTarefas();
  const profileId = adaptador.useUsuarioId();

  const { data = EMPTY_BADGE_INFO } = useQuery({
    queryKey: [...workItemsBadgeKey(profileId), 'info'] as const,
    queryFn: async (): Promise<WorkItemsBadgeInfo> => {
      if (!profileId) return EMPTY_BADGE_INFO;
      const now = new Date();
      // R2-MOD-054 — o badge le TODAS as paginas (a fonte lanca se a leitura
      // ficar incompleta): leitura parcial nunca vira "total".
      const rows = await adaptador.fonte.listarParaBadge(profileId);

      // Atrasadas: a MESMA regra do modulo (`isOverdue`) — prazo com hora vence
      // no instante; prazo de dia inteiro (23:59/00:00) so no fim do dia local.
      // R2-MOD-058: antes daqui saia `due_date < Date.now()` enquanto o modulo
      // so olhava o inicio do dia, e o prazo de hoje as 9h acendia o menu sem
      // aparecer em "Atrasadas" na lista.
      const overdue = rows.filter((r) => isOverdue(r.due_date, now)).length;
      // Avisado e nao tratado: o alarme ja disparou (notified_at preenchido).
      const fired = rows.filter(
        (r) => r.remind_at != null && new Date(r.remind_at).getTime() <= now.getTime() && r.notified_at != null
      ).length;
      return { count: overdue + fired, hasOverdue: overdue > 0 };
    },
    enabled: !!profileId,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
  return data;
}

/** Compat: consumidores que so precisam do numero (comportamento anterior). */
export function useMyWorkItemsBadge(): number {
  return useMyWorkItemsBadgeInfo().count;
}
