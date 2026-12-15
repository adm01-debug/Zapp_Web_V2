// X144 — destinatários da campanha por cursor, direto da RPC `talkx_campaign_recipients_page`.
//
// A tela chamava a RPC "na mão" (dentro de `TalkXRecipientsTable`), sem tipagem e sem
// lugar único para a regra de paginação. Aqui:
//   • cada página é uma query própria do React Query, chaveada pelo cursor, e as páginas
//     já pedidas continuam em cache — "Carregar mais" acumula, nunca reinicia;
//   • `refetchInterval` vem do canal ao vivo (10 s em modo degradado, ligado pelo
//     `useTalkXLiveChannel`), então a lista acompanha o envio sem F5;
//   • erro da RPC vira `isError` com a mensagem do servidor (o kit mostra "Tentar de novo").
import { useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseHelpers';

/** Linha devolvida pela RPC — `contacts` e `segment` vêm aninhados do banco. */
export interface TalkXRecipientPageRow {
  id: string;
  campaign_id: string;
  contact_id: string;
  status: string;
  display_status?: string;
  segment_id?: string | null;
  segment?: { id: string; name: string } | null;
  sent_at: string | null;
  delivered_at: string | null;
  read_at?: string | null;
  replied_at?: string | null;
  error_message: string | null;
  attempts?: number | null;
  manual_retry_count: number | null;
  can_retry?: boolean;
  personalized_message?: string | null;
  contacts: {
    name: string | null;
    nickname?: string | null;
    phone: string | null;
    company?: string | null;
    avatar_url?: string | null;
    lead_origin?: string | null;
  } | null;
  [key: string]: unknown;
}

export interface TalkXRecipientsPageKpis {
  total: number;
  sent: number;
  delivered: number;
  failed: number;
  pending: number;
  outcome_unknown: number;
}

export interface TalkXRecipientsPagePayload {
  rows: TalkXRecipientPageRow[];
  next_cursor: string | null;
  total: number;
  kpis: TalkXRecipientsPageKpis;
}

export interface UseTalkXRecipientsPageOptions {
  campaignId: string | null;
  /** Status do filtro do cabeçalho/card (`all` = sem filtro). */
  status?: string | null;
  segmentId?: string | null;
  /** Termo de busca por nome/telefone (o servidor escapa o curinga). */
  search?: string | null;
  pageSize?: number;
  /** `false` desliga a atualização (canal ao vivo); número = polling. */
  refetchInterval?: number | false;
}

export interface UseTalkXRecipientsPageResult {
  rows: TalkXRecipientPageRow[];
  kpis: TalkXRecipientsPageKpis;
  total: number;
  hasMore: boolean;
  isLoading: boolean;
  /** Alguma página em busca (inclui a atualização de fundo) — vira `aria-busy`. */
  isFetching: boolean;
  isFetchingMore: boolean;
  isError: boolean;
  error: Error | null;
  loadMore: () => void;
  refetch: () => void;
}

const EMPTY_KPIS: TalkXRecipientsPageKpis = {
  total: 0, sent: 0, delivered: 0, failed: 0, pending: 0, outcome_unknown: 0,
};

export const RECIPIENTS_PAGE_SIZE = 50;

// A RPC está no banco mas não no `types.ts` regenerado deste ambiente: cliente mínimo
// tipado aqui, sem `any` solto e sem eslint-disable.
type RecipientsRpcClient = {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: TalkXRecipientsPagePayload | null; error: { message: string } | null }>;
};

async function fetchPage(params: {
  campaignId: string;
  cursor: string | null;
  status: string | null;
  segmentId: string | null;
  search: string | null;
  pageSize: number;
}): Promise<TalkXRecipientsPagePayload> {
  const client = supabase as unknown as RecipientsRpcClient;
  const { data, error } = await client.rpc('talkx_campaign_recipients_page', {
    p_campaign_id: params.campaignId,
    p_page_size: params.pageSize,
    p_cursor: params.cursor,
    p_status: params.status,
    p_search: params.search,
    p_segment_id: params.segmentId,
  });
  if (error) throw new Error(error.message);
  return data ?? { rows: [], next_cursor: null, total: 0, kpis: EMPTY_KPIS };
}

export function useTalkXRecipientsPage({
  campaignId,
  status = null,
  segmentId = null,
  search = null,
  pageSize = RECIPIENTS_PAGE_SIZE,
  refetchInterval,
}: UseTalkXRecipientsPageOptions): UseTalkXRecipientsPageResult {
  const statusFilter = !status || status === 'all' ? null : status;
  const segmentFilter = !segmentId || segmentId === 'all' ? null : segmentId;
  const term = search?.trim() || null;

  // Cada posição é um cursor pedido; o primeiro é sempre `null` (início da lista).
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  // Trocar filtro zera a paginação: continuar do cursor antigo misturaria públicos.
  const filterFingerprint = [campaignId, statusFilter, segmentFilter, term].join('|');
  const [filtersAtLastReset, setFiltersAtLastReset] = useState(filterFingerprint);
  if (filtersAtLastReset !== filterFingerprint) {
    setFiltersAtLastReset(filterFingerprint);
    setCursors([null]);
  }

  const queries = useQueries({
    queries: cursors.map((cursor) => ({
      queryKey: ['talkx-recipients-page', campaignId, statusFilter, segmentFilter, term, cursor, pageSize],
      queryFn: () =>
        fetchPage({
          campaignId: campaignId!,
          cursor,
          status: statusFilter,
          segmentId: segmentFilter,
          search: term,
          pageSize,
        }),
      enabled: !!campaignId,
      refetchInterval: refetchInterval ?? false,
      staleTime: 10_000,
    })),
  });

  const rows = useMemo(() => queries.flatMap((q) => q.data?.rows ?? []), [queries]);
  const last = queries[queries.length - 1];
  const first = queries[0];
  const nextCursor = last?.data?.next_cursor ?? null;
  const firstError = queries.find((q) => q.error)?.error ?? null;

  return {
    rows,
    kpis: first?.data?.kpis ?? EMPTY_KPIS,
    total: first?.data?.total ?? 0,
    hasMore: !!nextCursor,
    isLoading: first?.isLoading ?? false,
    isFetching: queries.some((q) => q.isFetching),
    isFetchingMore: queries.length > 1 && !!last?.isFetching,
    isError: queries.some((q) => q.isError),
    error: firstError instanceof Error ? firstError : null,
    loadMore: () => {
      if (!nextCursor || cursors.includes(nextCursor)) return;
      setCursors((prev) => [...prev, nextCursor]);
    },
    refetch: () => {
      for (const q of queries) void q.refetch();
    },
  };
}