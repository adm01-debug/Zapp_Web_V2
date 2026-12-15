import { useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { fromTable } from '@/lib/supabaseHelpers';

/**
 * X141 — aba "Mensagens" da campanha em andamento, paginada por cursor no servidor.
 *
 * Antes a aba lia as 100 linhas mais recentes de `talkx_recipients` e parava aí:
 * numa campanha grande o resto das mensagens não aparecia. Aqui a leitura é por
 * keyset (`updated_at|id`, mesma ordem de antes), no padrão de
 * `useTalkXCampaignTimeline`. A RPC `talkx_campaign_recipients_page` não serve:
 * ela não devolve `personalized_message`, que é o conteúdo desta aba.
 */

/** Tamanho de uma página da aba Mensagens. */
export const MESSAGES_PAGE_SIZE = 50;

export type TalkXCampaignMessageRow = {
  id: string;
  status: string;
  personalized_message: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  error_message: string | null;
  updated_at: string;
  contacts: { name: string; phone: string } | null;
};

export interface TalkXCampaignMessagesPage {
  items: TalkXCampaignMessageRow[];
  /** `updated_at|id` da linha mais antiga da página; nulo quando a página veio incompleta. */
  nextCursor: string | null;
}

/**
 * Uma página. `cursor` nulo pede a primeira; com cursor, pede o que vem DEPOIS dele
 * na ordem `updated_at desc, id desc`. O `updated_at` do cursor é a string ISO que o
 * servidor devolveu (com microssegundos) — passar por `new Date()` truncaria e
 * pularia ou repetiria linhas.
 */
export async function fetchMessagesPage(
  campaignId: string,
  cursor: string | null,
  pageSize: number = MESSAGES_PAGE_SIZE,
): Promise<TalkXCampaignMessagesPage> {
  let query = fromTable('talkx_recipients')
    .select('id, status, personalized_message, sent_at, delivered_at, error_message, updated_at, contacts:contact_id(name, phone)')
    .eq('campaign_id', campaignId)
    .order('updated_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(pageSize);
  if (cursor) {
    const separator = cursor.lastIndexOf('|');
    const cursorUpdatedAt = cursor.slice(0, separator);
    const cursorId = cursor.slice(separator + 1);
    query = query.or(
      `updated_at.lt.${cursorUpdatedAt},and(updated_at.eq.${cursorUpdatedAt},id.lt.${cursorId})`,
    );
  }

  const { data, error } = await query;
  if (error) throw error;

  const rows = (data ?? []) as TalkXCampaignMessageRow[];
  const last = rows[rows.length - 1];
  return {
    items: rows,
    nextCursor: rows.length === pageSize && last ? `${last.updated_at}|${last.id}` : null,
  };
}

/** Achata as páginas sem repetir id (o `updated_at` muda enquanto a campanha roda). */
export function flattenMessagePages(pages: TalkXCampaignMessagesPage[]): TalkXCampaignMessageRow[] {
  const byId = new Map<string, TalkXCampaignMessageRow>();
  for (const page of pages) {
    for (const row of page.items) {
      if (!byId.has(row.id)) byId.set(row.id, row);
    }
  }
  return [...byId.values()];
}

export function useTalkXCampaignMessagesPage(campaignId: string | null | undefined, pageSize: number = MESSAGES_PAGE_SIZE) {
  const query = useInfiniteQuery({
    // O prefixo 'talkx-running-messages' é o que o realtime invalida (useTalkXLiveChannel).
    queryKey: ['talkx-running-messages', campaignId, pageSize],
    queryFn: ({ pageParam }) => fetchMessagesPage(campaignId as string, (pageParam as string | null) ?? null, pageSize),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: !!campaignId,
    refetchInterval: 15_000,
    staleTime: 10_000,
  });

  const items = useMemo(() => flattenMessagePages(query.data?.pages ?? []), [query.data]);

  return {
    items,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: (query.error as Error | null) ?? null,
    hasMore: query.hasNextPage === true,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => { void query.fetchNextPage(); },
    refetch: query.refetch,
  };
}
