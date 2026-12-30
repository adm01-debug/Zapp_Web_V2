import { useCallback, useEffect, useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { MensagensDoZapp } from '@/hooks/chat/useMessages';
import { faltaCobrir, HISTORICO_PAGINA, intercalar, mapHistoricoRow, type HistoricoRow } from '@/lib/historicoWhaticket';

type Cursor = Pick<HistoricoRow, 'criada_em' | 'ordem' | 'id'> | null;

/** Banco ainda sem a migration do histórico: a conversa segue como era. */
const SEM_HISTORICO = new Set(['PGRST202', '42883']);

async function buscarPagina(contactId: string, antes: Cursor): Promise<HistoricoRow[]> {
  // `types.ts` é gerado do banco e só conhece a função depois que a migration for aplicada.
  const banco = supabase as unknown as {
    rpc: (nome: string, args: Record<string, unknown>) => PromiseLike<{ data: HistoricoRow[] | null; error: { code?: string; message: string } | null }>;
  };
  const { data, error } = await banco.rpc('historico_da_conversa', {
    p_contact_id: contactId,
    p_antes_de: antes?.criada_em ?? null,
    p_antes_ordem: antes?.ordem ?? null,
    p_antes_id: antes?.id ?? null,
    p_limite: HISTORICO_PAGINA,
  });
  if (error) {
    if (SEM_HISTORICO.has(error.code ?? '')) return [];
    throw new Error(error.message);
  }
  return data ?? [];
}

/** Acrescenta à conversa do Zapp o histórico do WhaTicket, intercalado por data. */
export function useConversaComHistorico(zapp: MensagensDoZapp, contactId: string | null) {
  const { data, hasNextPage, isFetching, isError, fetchNextPage, refetch } = useInfiniteQuery({
    queryKey: ['historico-whaticket', contactId],
    enabled: !!contactId,
    initialPageParam: null as Cursor,
    queryFn: ({ pageParam }) => buscarPagina(contactId as string, pageParam),
    getNextPageParam: (pagina): Cursor | undefined => (pagina.length === HISTORICO_PAGINA ? pagina[pagina.length - 1] : undefined),
    staleTime: Infinity, // o histórico não muda
    refetchOnWindowFocus: false,
  });

  const historico = useMemo(
    () => (data?.pages.flat() ?? []).map((row) => mapHistoricoRow(row, contactId ?? '')).reverse(),
    [data, contactId],
  );
  const messages = useMemo(() => intercalar(zapp.messages, historico, zapp.hasOlder), [zapp.messages, historico, zapp.hasOlder]);

  const cobrir = !isError && !zapp.loading && faltaCobrir(zapp.messages, historico, hasNextPage);
  useEffect(() => {
    if (cobrir && !isFetching) void fetchNextPage();
  }, [cobrir, isFetching, fetchNextPage]);

  const { hasOlder: zappTemMais, loadOlderMessages: carregarZapp } = zapp;
  const semPrimeiraPagina = isError && !data;
  const loadOlderMessages = useCallback(async () => {
    if (zappTemMais) await carregarZapp();
    else if (semPrimeiraPagina) await refetch();
    else if (!isFetching) await fetchNextPage();
  }, [zappTemMais, carregarZapp, semPrimeiraPagina, refetch, isFetching, fetchNextPage]);

  return {
    ...zapp,
    messages,
    // Falha ao buscar mantém o botão: "início da conversa" só aparece quando for verdade.
    hasOlder: zappTemMais || hasNextPage || isError,
    loadingOlder: zapp.loadingOlder || (isFetching && historico.length > 0),
    loadOlderMessages,
  };
}
