import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { notifyManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';
import { useSupabaseRealtime } from '@/hooks/realtime/useSupabaseRealtime';
import type { TeamConversation } from './teamChatTypes';
import { queryKeys } from './queryKeys';

/** Mesma chave usada por `useTeamConversations` para a lista do inbox. */
export const teamUnreadTotalQueryKey = (profileId: string | undefined) => queryKeys.inbox(profileId);

/** Rajada de eventos → uma recontagem (mesma janela de `useInboxUnreadTotal`). */
const DEBOUNCE_MS = 500;

function somarNaoLidas(rows: ReadonlyArray<{ unread_count?: number | null }> | undefined): number {
  return (rows ?? []).reduce((total, row) => total + Number(row.unread_count ?? 0), 0);
}

/**
 * F83 / SL-043 / TC-76 — Badge "Teams" da sidebar: total de não lidas do módulo.
 *
 * Duas fontes, nunca as duas ao mesmo tempo:
 *  - Team Chat ABERTO (a query do inbox tem observer): soma o `unread_count` da
 *    lista que `useTeamConversations` já mantém viva — sem consulta nova.
 *  - Team Chat FECHADO: query própria em `queryKeys.unreadTotal(profileId)`, que
 *    soma o `unread_count` da RPC `get_team_inbox` (a mesma contagem por recibo
 *    da lista, para o número não mudar ao abrir/fechar o módulo), mais realtime
 *    leve em `team_messages` e `team_conversation_members`.
 *
 * O cache do inbox SEM observer não serve: fica no gcTime sem refetch nem canal
 * e o badge congelaria num número velho. A query própria usa chave separada —
 * registrar `useQuery` na chave do inbox sem a queryFn dele trazia de volta o
 * "No queryFn was passed".
 */
export function useTeamUnreadTotal(enabled = true): number {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const profileId = profile?.id;

  const subscribe = useCallback((onStoreChange: () => void) => {
    // Fora do desenho: o cache avisa na hora em que outra tela registra uma busca.
    const avisar = notifyManager.batchCalls(onStoreChange);
    return queryClient.getQueryCache().subscribe((event) => {
      if (event.query?.queryKey[0] === 'team-conversations' && event.query.queryKey[1] === profileId) {
        avisar();
      }
    });
  }, [queryClient, profileId]);

  const inboxAtivo = useSyncExternalStore(
    subscribe,
    useCallback(() => {
      if (!profileId) return false;
      const query = queryClient.getQueryCache().find({ queryKey: queryKeys.inbox(profileId), exact: true });
      return (query?.getObserversCount() ?? 0) > 0;
    }, [queryClient, profileId]),
    () => false,
  );

  const somaDoInbox = useSyncExternalStore(
    subscribe,
    useCallback(() => {
      if (!profileId) return null;
      const data = queryClient.getQueryData<TeamConversation[]>(queryKeys.inbox(profileId));
      return data === undefined ? null : somarNaoLidas(data);
    }, [queryClient, profileId]),
    () => null,
  );

  const usarQueryPropria = enabled && !!profileId && !inboxAtivo;

  const query = useQuery({
    queryKey: queryKeys.unreadTotal(profileId ?? ''),
    enabled: usarQueryPropria,
    queryFn: async (): Promise<number> => {
      // Sem argumento: em `types.ts` a assinatura é `Args: never`.
      const { data, error } = await supabase.rpc('get_team_inbox');
      if (error) throw error;
      return somarNaoLidas(data);
    },
  });

  // Fechou o Team Chat: a chave própria volta a ser ligada, mas com o staleTime
  // de 5 min (src/lib/queryClient.ts) não buscaria e o badge congelaria no total
  // de antes de abrir. Herda a soma do inbox na hora e reconta pela RPC.
  const inboxAtivoAntesRef = useRef(inboxAtivo);
  useEffect(() => {
    const fechou = inboxAtivoAntesRef.current && !inboxAtivo;
    inboxAtivoAntesRef.current = inboxAtivo;
    if (!fechou || !profileId) return;
    if (somaDoInbox !== null) queryClient.setQueryData(queryKeys.unreadTotal(profileId), somaDoInbox);
    void queryClient.invalidateQueries({ queryKey: queryKeys.unreadTotal(profileId) });
  }, [inboxAtivo, somaDoInbox, queryClient, profileId]);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const recontarAgora = useCallback(() => {
    if (!profileId) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.unreadTotal(profileId) });
  }, [queryClient, profileId]);
  const recontar = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = undefined;
      recontarAgora();
    }, DEBOUNCE_MS);
  }, [recontarAgora]);

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = undefined;
  }, []);

  // Mensagem nova/apagada muda o total; o mark-read grava `last_read_at` em
  // `team_conversation_members` (UPDATE), e entrar/sair de conversa também passa
  // por essa tabela. Os canais só existem com o módulo fechado.
  useSupabaseRealtime<Record<string, unknown>>({
    channelName: 'team-unread-total-messages',
    table: 'team_messages',
    enabled: usarQueryPropria,
    onInsert: recontar,
    onDelete: recontar,
    onReconnect: recontarAgora,
  });
  useSupabaseRealtime<Record<string, unknown>>({
    channelName: 'team-unread-total-members',
    table: 'team_conversation_members',
    enabled: usarQueryPropria,
    onAll: recontar,
    onReconnect: recontarAgora,
  });

  if (!enabled || !profileId) return 0;
  if (inboxAtivo && somaDoInbox !== null) return somaDoInbox;
  return query.data ?? 0;
}
