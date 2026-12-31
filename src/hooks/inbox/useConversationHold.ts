import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { daFicha } from '@/lib/fichaDaConversa';

/**
 * Posse da conversa (IA-108) — quem responde: o atendente ou o robô.
 *
 * O banco já decide isso desde 29/11: `conversation_ownership.held_until` guarda
 * até quando a conversa é do atendente, `public.hold_conversation(contato, min)`
 * grava esse prazo (1..720 min, com escopo conferido por
 * `is_contact_visible_to_user`), `public.release_conversation_ownership(contato)`
 * encerra a posse e `public.conversation_owner(contato, conexao)` devolve
 * 'agent' enquanto o prazo não vence. O `chatbot-l1` consulta exatamente essa
 * função antes de responder e se cala quando o dono é o atendente
 * (`supabase/functions/chatbot-l1/index.ts:157-166`, reason `human_took_over`).
 *
 * Faltava a tela: nenhum arquivo do app chamava `hold_conversation` nem
 * `release_conversation_ownership`, e em produção `conversation_ownership` tem
 * 0 linhas — ou seja, o robô nunca ficou em silêncio por decisão do atendente.
 *
 * A leitura do prazo exato não entra aqui: `conversation_ownership` só é
 * legível por admin/supervisor (policy `conversation_ownership_select_staff`),
 * e `conversation_owner` devolve apenas quem é o dono. A tela diz "pausado",
 * não um horário que o atendente comum não pode confirmar.
 */
export const conversationHoldKey = (contactId: string) => ['conversation-hold', contactId] as const;

interface EstadoDaPosse {
  /** Conexão do contato; null = sem conexão de WhatsApp, não há posse a registrar. */
  connectionId: string | null;
  /** 'agent' enquanto a posse do atendente está de pé; null quando o robô responde. */
  owner: string | null;
}

export function useConversationHold(contactId: string | undefined) {
  const queryClient = useQueryClient();
  const chave = conversationHoldKey(contactId ?? '');

  const query = useQuery({
    queryKey: chave,
    queryFn: async (): Promise<EstadoDaPosse> => {
      // A posse é por (contato, conexão): a conexão vem do próprio contato, o
      // mesmo caminho que o envio de mídia usa para resolver a instância.
      const ficha = await daFicha(contactId as string, ['contacts'], chave, (f) => f.whatsapp_connection_id);
      const { data: contato, error: erroContato } = ficha
        ? { data: { whatsapp_connection_id: ficha.valor }, error: null }
        : await supabase
          .from('contacts')
          .select('whatsapp_connection_id')
          .eq('id', contactId as string)
          .maybeSingle();
      if (erroContato) throw erroContato;
      const connectionId = contato?.whatsapp_connection_id ?? null;
      if (!connectionId) return { connectionId: null, owner: null };

      const { data, error } = await supabase.rpc('conversation_owner', {
        p_contact_id: contactId as string,
        p_connection_id: connectionId,
      });
      if (error) throw error;
      return { connectionId, owner: (data ?? null) as string | null };
    },
    enabled: !!contactId,
    staleTime: 15_000,
  });

  const pausar = useMutation({
    mutationFn: async (minutos: number): Promise<string | null> => {
      const { data, error } = await supabase.rpc('hold_conversation', {
        p_contact_id: contactId as string,
        p_minutes: minutos,
      });
      if (error) throw error;
      // null = contato sem conexão: a RPC não registra posse nenhuma.
      return (data ?? null) as string | null;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chave }),
  });

  const liberar = useMutation({
    mutationFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.rpc('release_conversation_ownership', {
        p_contact_id: contactId as string,
      });
      if (error) throw error;
      return data === true;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chave }),
  });

  return {
    /** O robô está em silêncio nesta conversa (posse do atendente de pé). */
    isHeld: query.data?.owner === 'agent',
    /** Sem conexão não existe posse: a ação não é oferecida. */
    temConexao: !!query.data?.connectionId,
    isLoading: query.isLoading,
    /** Grava a posse por N minutos; devolve o prazo (null = sem conexão). Lança em erro. */
    pausarRobo: pausar.mutateAsync,
    /** Encerra a posse; false = não havia posse registrada. Lança em erro. */
    liberarRobo: liberar.mutateAsync,
    isSaving: pausar.isPending || liberar.isPending,
  };
}
