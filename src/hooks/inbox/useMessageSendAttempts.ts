import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useUserRole } from '@/hooks/system/useUserRole';

/**
 * Tentativas de entrega de UMA mensagem, com o erro do provedor por tentativa.
 *
 * Fecha a lacuna que `messageSendTimeline.ts` registrava no próprio cabeçalho: a timeline
 * derivada de `public.messages` mostra QUANTAS tentativas e QUANDO, mas não o PORQUÊ —
 * "o erro do provedor por tentativa" estava só no banco (`public.message_attempts`, 194 linhas
 * em 06/12/2026, 158 delas `failed_final`) e nenhuma tela lia.
 *
 * Lê as RPCs que já existem no banco e nenhuma tela chamava:
 *   `list_message_attempts(p_message_id)` ......... atendente; devolve vazio (não erro) quando
 *                                                   o chamador não pode ver o contato da mensagem;
 *   `list_message_attempts_admin(p_message_id)` ... admin; acrescenta `provider_response` (o corpo
 *                                                   devolvido pela Evolution) e levanta
 *                                                   `admin_required` (42501) para quem não é admin.
 *
 * Nenhuma coluna, migration ou Edge Function nova.
 */
export interface MessageSendAttempt {
  attempt_no: number;
  outcome: string;
  error_code: string | null;
  error_message: string | null;
  /** Só na variante admin; `undefined` para atendente. */
  provider_response?: unknown;
  created_at: string;
}

export const messageSendAttemptsKey = (messageId: string, admin: boolean) =>
  ['message-send-attempts', messageId, admin ? 'admin' : 'agent'] as const;

export function useMessageSendAttempts(messageId: string | null | undefined, enabled: boolean) {
  const { isAdmin } = useUserRole();

  const query = useQuery({
    queryKey: messageSendAttemptsKey(messageId ?? '', isAdmin),
    queryFn: async (): Promise<MessageSendAttempt[]> => {
      const { data, error } = isAdmin
        ? await supabase.rpc('list_message_attempts_admin', { p_message_id: messageId as string })
        : await supabase.rpc('list_message_attempts', { p_message_id: messageId as string });
      if (error) throw error;
      return (data ?? []) as unknown as MessageSendAttempt[];
    },
    enabled: enabled && !!messageId,
    staleTime: 30_000,
  });

  return {
    attempts: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}
