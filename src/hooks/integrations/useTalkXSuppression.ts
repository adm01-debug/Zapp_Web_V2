/**
 * Talk X — leitura da trilha de supressão (X184/TL-169), consumida pela tela
 * `src/components/talkx/TalkXSuppression.tsx`.
 *
 * O hook de lista que morava neste módulo (listagem própria, `isSuppressed` em
 * dois passos e remoção com `DELETE` físico) foi removido pelo TL-002: nenhum
 * arquivo o importava — a tela faz as próprias queries — e o `DELETE` físico
 * contrariava a trilha append-only do módulo. O módulo continua aqui, com o
 * mesmo caminho, porque a atividade recente da lista é lida por ele.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';
import { fromTable } from '@/lib/supabaseHelpers';

/* -------------------------------------------------------------------------- */
/* X184 — Atividade recente da lista, lida dos eventos de ENTIDADE             */
/* -------------------------------------------------------------------------- */

/**
 * Tipos que a trilha de supressão usa em `talkx_campaign_events`: os três de
 * linha (`suppression_add/remove/update`) estão no CHECK do banco desde a V11
 * (`M:20260929730000:33-37`); os dois de lote (`import`/`export`) entram com a
 * importação e a exportação da lista (V74/V75).
 *
 * O leitor filtra por ESTE vocabulário e não por `entity_type` — que a F06
 * ("Trilha de supressão", V71–V80) ainda formaliza. O evento de entidade
 * (`entity_type` `suppression`/`suppression_batch`) é o caso comum, mas o mesmo
 * `event_type` também pode estar gravado junto de uma campanha, e essa
 * atividade é da lista do mesmo jeito; o que o usuário não pode ver, o RLS barra.
 */
export const SUPPRESSION_ACTIVITY_EVENT_TYPES = [
  'suppression_add',
  'suppression_remove',
  'suppression_update',
  'suppression_import',
  'suppression_export',
] as const;

export type SuppressionActivityEventType = (typeof SUPPRESSION_ACTIVITY_EVENT_TYPES)[number];

/** Ação da trilha: o que a tela agrupa em ícone + título. */
export type SuppressionActivityAction = 'add' | 'remove' | 'update' | 'import' | 'export';

export interface SuppressionActivityItem {
  id: string;
  /** `null` quando o `event_type` gravado não está no contrato da tela. */
  action: SuppressionActivityAction | null;
  title: string;
  /** E-mail do contato; telefone quando não há e-mail. `null` = evento sem contato. */
  contactLabel: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface SuppressionActivityPage {
  items: SuppressionActivityItem[];
  /** Contagem exata do servidor — não o tamanho da página. */
  total: number;
}

const ACTION_BY_EVENT_TYPE: Record<SuppressionActivityEventType, SuppressionActivityAction> = {
  suppression_add: 'add',
  suppression_remove: 'remove',
  suppression_update: 'update',
  suppression_import: 'import',
  suppression_export: 'export',
};

/** Ação de um `event_type` da trilha; `null` para tipo fora do contrato. */
export function suppressionActivityAction(
  eventType: string | null | undefined
): SuppressionActivityAction | null {
  if (!eventType) return null;
  return (ACTION_BY_EVENT_TYPE as Record<string, SuppressionActivityAction>)[eventType] ?? null;
}

/**
 * Título do item no vocabulário da tela (X184). O evento de lote traz a
 * contagem na mensagem (V74/V75); sem número legível o título sai sem contagem,
 * em vez de inventar um valor.
 */
export function suppressionActivityTitle(
  eventType: string | null | undefined,
  message: string | null | undefined
): string {
  switch (suppressionActivityAction(eventType)) {
    case 'add':
      return 'Contato adicionado à lista';
    case 'remove':
      return 'Contato removido da lista';
    case 'update':
      return 'Motivo atualizado';
    case 'export':
      return 'Lista exportada';
    case 'import': {
      const digits = (message ?? '').match(/\d+/)?.[0];
      if (!digits) return 'Contatos importados';
      const n = Number(digits);
      return n === 1 ? '1 contato importado' : `${n} contatos importados`;
    }
    default:
      return 'Atividade na lista de supressão';
  }
}

interface SuppressionActivityEventRow {
  id: string;
  event_type: string | null;
  message: string | null;
  entity_id: string | null;
  created_at: string;
  actor: { name: string | null } | null;
}

interface BlacklistEntryRow {
  id: string;
  contact_id: string | null;
  phone: string | null;
}

interface ContactLabelRow {
  id: string;
  email: string | null;
  phone: string | null;
}

/**
 * Contato de cada evento pelo `entity_id` (id da linha de `talkx_blacklist`) —
 * a tabela de eventos não tem FK para o contato, então a resolução é em duas
 * consultas. Supressão de telefone avulso não tem contato: aí o rótulo é o
 * telefone da própria linha da lista.
 */
async function resolveActivityContactLabels(
  rows: SuppressionActivityEventRow[]
): Promise<Map<string, string | null>> {
  const labels = new Map<string, string | null>();
  const entityIds = Array.from(
    new Set(rows.map((r) => r.entity_id).filter((id): id is string => !!id))
  );
  if (entityIds.length === 0) return labels;

  const { data: entries, error: entryError } = await fromTable('talkx_blacklist')
    .select('id,contact_id,phone')
    .in('id', entityIds);
  if (entryError) throw entryError;
  const entryRows = (entries ?? []) as BlacklistEntryRow[];

  const contactIds = Array.from(
    new Set(entryRows.map((e) => e.contact_id).filter((id): id is string => !!id))
  );
  const contacts: ContactLabelRow[] = [];
  if (contactIds.length > 0) {
    const { data: contactRows, error: contactError } = await fromTable('contacts')
      .select('id,email,phone')
      .in('id', contactIds);
    if (contactError) throw contactError;
    contacts.push(...((contactRows ?? []) as ContactLabelRow[]));
  }
  const contactById = new Map(contacts.map((c) => [c.id, c]));

  for (const entry of entryRows) {
    const contact = entry.contact_id ? contactById.get(entry.contact_id) : undefined;
    const email = contact?.email?.trim() ?? '';
    const digits = (contact?.phone ?? entry.phone ?? '').replace(/\D/g, '');
    labels.set(entry.id, email || (digits ? `+${digits}` : null));
  }
  return labels;
}

/* -------------------------------------------------------------------------- */
/* X176 — lista da supressão lida do servidor (`talkx_suppression_list`)      */
/* -------------------------------------------------------------------------- */

/** Linha de `talkx_suppression_list`, no formato do contrato da RPC. */
export interface TalkXSuppressionListRow {
  id: string;
  contact_id: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_avatar: string | null;
  phone: string | null;
  origin: string;
  reason_code: string | null;
  reason_label: string | null;
  reason_tone: string | null;
  reason: string | null;
  campaign_id: string | null;
  campaign_name: string | null;
  created_at: string;
  expires_at: string | null;
  removed_at: string | null;
  status: string;
}

export interface TalkXSuppressionListPage {
  rows: TalkXSuppressionListRow[];
  total: number;
}

export interface FetchTalkXSuppressionListOptions {
  busca?: string | null;
  origens?: string[] | null;
  motivos?: string[] | null;
  campanha?: string | null;
  de?: string | null;
  ate?: string | null;
  status?: 'suprimido' | 'expirado' | 'removido' | 'todos';
  ordenacao?: 'contato' | 'origem' | 'motivo' | 'data' | 'status';
  direcao?: 'asc' | 'desc';
  limite?: number;
  offset?: number;
}

/**
 * X176 — a lista de supressão passa a ler `talkx_suppression_list` em vez de
 * puxar a tabela inteira no navegador (busca, filtro de origem, ordenação,
 * status e paginação no servidor). O contrato é o da RPC criada na migration
 * `20261009071216_talkx_suppression_read_rpcs.sql`.
 */
export async function fetchTalkXSuppressionList({
  busca = null, origens = null, motivos = null, campanha = null, de = null, ate = null,
  status = 'suprimido', ordenacao = 'data', direcao = 'desc', limite = 25, offset = 0,
}: FetchTalkXSuppressionListOptions = {}): Promise<TalkXSuppressionListPage> {
  // A RPC não está em `types.ts` ainda (migration de outra trilha): o cast mantém
  // o payload do contrato em um só lugar, sem `any` espalhado.
  const rpc = (supabase as unknown as { rpc: TalkXSuppressionStatsRpc }).rpc.bind(supabase);
  const { data, error } = await rpc('talkx_suppression_list', {
    p_busca: busca,
    p_origens: origens,
    p_motivos: motivos,
    p_campanha: campanha,
    p_de: de,
    p_ate: ate,
    p_status: status,
    p_ordenacao: ordenacao,
    p_direcao: direcao,
    p_limite: limite,
    p_offset: offset,
  });
  if (error) throw new Error(error.message);
  const page = (data ?? {}) as { rows?: TalkXSuppressionListRow[]; total?: number };
  const rows = Array.isArray(page.rows) ? page.rows : [];
  return { rows, total: typeof page.total === 'number' ? page.total : rows.length };
}

/** Teto por chamada da RPC `talkx_suppression_list` (ela recusa fora de 1..200). */
export const TALKX_SUPPRESSION_EXPORT_LOTE = 200;

/**
 * Trava de segurança da exportação: 100 lotes de 200 = 20.000 linhas. Existe só
 * para o laço não ficar eterno se o `total` da RPC vier inconsistente com as
 * linhas devolvidas; a planilha diz quantas linhas saíram, então um corte aqui
 * nunca vira "exportei tudo" mentindo.
 */
const TALKX_SUPPRESSION_EXPORT_MAX_LOTES = 100;

/**
 * X176 — a lista INTEIRA do recorte, não só a página aberta.
 *
 * A tela lê 25 linhas por vez (`limite`/`offset`) e a exportação montava o CSV
 * a partir dessas 25: quem tinha 800 suprimidos baixava 25 e levava o arquivo
 * como se fosse a lista. Numa lista de supressão isso é grave — é ela que prova
 * quem pediu para não ser contatado. Aqui o mesmo recorte da tela (busca,
 * origem, motivo, status, ordem) vai ao servidor em lotes de 200 até fechar o
 * `total` que a própria RPC informa.
 */
export async function fetchTodaTalkXSuppressionList(
  options: FetchTalkXSuppressionListOptions = {},
): Promise<TalkXSuppressionListPage> {
  const rows: TalkXSuppressionListRow[] = [];
  let total = 0;
  for (let lote = 0; lote < TALKX_SUPPRESSION_EXPORT_MAX_LOTES; lote++) {
    const pagina = await fetchTalkXSuppressionList({
      ...options,
      limite: TALKX_SUPPRESSION_EXPORT_LOTE,
      offset: lote * TALKX_SUPPRESSION_EXPORT_LOTE,
    });
    total = pagina.total;
    rows.push(...pagina.rows);
    // Lote vazio ou menor que o teto = acabou; `total` fecha o caso normal.
    if (pagina.rows.length < TALKX_SUPPRESSION_EXPORT_LOTE || rows.length >= total) break;
  }
  return { rows, total };
}

/** Lista paginada da supressão (X176). Chave inclui busca/filtros/ordem/página. */
export function useTalkXSuppressionList(options: FetchTalkXSuppressionListOptions = {}) {
  const query = useQuery({
    queryKey: ['talkx-suppression-list', options],
    queryFn: () => fetchTalkXSuppressionList(options),
  });
  return {
    rows: query.data?.rows ?? [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as Error | null) ?? null,
    refetch: query.refetch,
  };
}

export interface FetchTalkXSuppressionActivityOptions {
  /** Itens por página (5 no rail, 20 no histórico). */
  limit?: number;
  /** Página 0-based; o servidor recebe a fatia (`range`), não o teto de linhas. */
  page?: number;
  /** Filtro por tipo; `all` = trilha inteira. */
  eventType?: SuppressionActivityEventType | 'all';
}

/** Leitura da trilha de supressão (eventos de entidade), mais recentes primeiro. */
export async function fetchTalkXSuppressionActivity({
  limit = 5,
  page = 0,
  eventType = 'all',
}: FetchTalkXSuppressionActivityOptions = {}): Promise<SuppressionActivityPage> {
  // X176 — a trilha vem de `talkx_suppression_activity` (evento + ator + contato
  // em uma chamada, já paginada e com o total). O caminho antigo (eventos +
  // duas consultas para resolver o rótulo do contato) fica como rede de
  // segurança enquanto a migration não estiver em produção.
  {
    const rpc = (supabase as unknown as { rpc: TalkXSuppressionStatsRpc }).rpc.bind(supabase);
    const { data, error } = await rpc('talkx_suppression_activity', {
      p_limite: limit,
      p_offset: page * limit,
    });
    // Sem a função no banco (migration pendente) o erro é 404 — não é falha da
    // tela: cai no caminho antigo em vez de mostrar "não foi possível carregar".
    if (error && !/could not find the function|does not exist|404/i.test(error.message)) {
      throw new Error(error.message);
    }
    const payload = (data ?? {}) as {
      rows?: {
        id: string; event_type: string; actor_name: string | null;
        contact_name: string | null; contact_email: string | null; contact_phone: string | null;
        /** Contagem do lote (importação) — mesmo campo `message` do evento. */
        message?: string | null;
        created_at: string;
      }[];
      total?: number;
    };
    const rpcRows = Array.isArray(payload.rows) ? payload.rows : [];
    if (!error) {
      return {
      items: rpcRows.map((row) => ({
        id: row.id,
        action: suppressionActivityAction(row.event_type as SuppressionActivityEventType),
        title: suppressionActivityTitle(row.event_type as SuppressionActivityEventType, row.message ?? null),
        contactLabel: row.contact_email?.trim() || (row.contact_phone ? `+${row.contact_phone.replace(/\D/g, '')}` : row.contact_name),
        actorName: row.actor_name,
        createdAt: row.created_at,
      })),
      total: typeof payload.total === 'number' ? payload.total : rpcRows.length,
      };
    }
  }

  const from = page * limit;
  let query = fromTable('talkx_campaign_events')
    .select('id,event_type,message,created_at,entity_id,actor:actor_id(name)', { count: 'exact' })
    .in('event_type', SUPPRESSION_ACTIVITY_EVENT_TYPES);
  query = query.eq('event_type', eventType);

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, from + limit - 1);
  if (error) throw error;

  const rows = (data ?? []) as SuppressionActivityEventRow[];
  const labels = await resolveActivityContactLabels(rows);

  return {
    items: rows.map((row) => ({
      id: row.id,
      action: suppressionActivityAction(row.event_type),
      title: suppressionActivityTitle(row.event_type, row.message),
      contactLabel: row.entity_id ? (labels.get(row.entity_id) ?? null) : null,
      actorName: row.actor?.name ?? null,
      createdAt: row.created_at,
    })),
    total: typeof count === 'number' ? count : from + rows.length,
  };
}

/**
 * Trilha de supressão para a tela: os 5 últimos itens no rail e o histórico
 * paginado do modal. `enabled` evita a consulta do histórico com o modal fechado.
 */
export function useTalkXSuppressionActivity({
  limit = 5,
  page = 0,
  eventType = 'all',
  enabled = true,
}: FetchTalkXSuppressionActivityOptions & { enabled?: boolean } = {}) {
  const query = useQuery({
    queryKey: ['talkx-suppression-activity', limit, page, eventType],
    queryFn: () => fetchTalkXSuppressionActivity({ limit, page, eventType }),
    enabled,
  });

  return {
    items: query.data?.items ?? [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: (query.error as Error | null) ?? null,
    refetch: query.refetch,
  };
}

/* -------------------------------------------------------------------------- */
/* X179 — números da tela lidos do servidor (`talkx_suppression_stats`)       */
/* -------------------------------------------------------------------------- */

/** Um dos quatro números da tela: valor da janela, valor do período anterior e a série das mini-barras. */
export type TalkXSuppressionStat = {
  value: number;
  /** Período anterior de mesma duração. Zero (ou ausente) esconde a variação no card. */
  previous: number;
  /** Série de 8 pontos para as mini-barras do KPI. */
  series: number[];
};

/**
 * X176/X179 — resposta de `talkx_suppression_stats(p_days)`: suprimidos ativos
 * (sem expirados nem removidos), opt-outs da janela (`reason_code='opt_out'`, o
 * que inclui `auto_optout`), bloqueios manuais e campanhas iniciadas que
 * respeitam a lista — mais o total de campanhas iniciadas, denominador do
 * medidor do Centro de proteção.
 */
export type TalkXSuppressionStats = {
  active: TalkXSuppressionStat;
  optouts: TalkXSuppressionStat;
  manual: TalkXSuppressionStat;
  protected: TalkXSuppressionStat & { total_started: number };
};

/** RPC que ainda não está em `types.ts` (a migration é de outra trilha). */
type TalkXSuppressionStatsRpc = (
  name: string,
  args: Record<string, unknown>
) => Promise<{
  data: unknown;
  error: { message: string } | null;
}>;

/**
 * X179 — os KPIs e o painel de proteção passam a ler `talkx_suppression_stats`
 * (X176) em vez de contar o que a lista carregou: "Opt-outs 30 dias" era
 * `origin === 'optout'` sem janela e ignorando `auto_optout`, e "Campanhas
 * protegidas" não tinha fonte. Sem resposta do servidor a tela não inventa
 * número: o card mostra "—".
 */
export function useTalkXSuppressionStats(days = 30) {
  return useQuery({
    queryKey: ['talkx-suppression-stats', days],
    queryFn: async () => {
      const rpc = (supabase as unknown as { rpc: TalkXSuppressionStatsRpc }).rpc.bind(supabase);
      const { data, error } = await rpc('talkx_suppression_stats', { p_days: days });
      if (error) throw new Error(error.message);
      return (data ?? null) as TalkXSuppressionStats | null;
    },
  });
}
