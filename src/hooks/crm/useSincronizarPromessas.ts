/**
 * useSincronizarPromessas — importa as promessas da memória da conversa para o
 * registro de compromissos do contato (IA-093 / IA-074).
 *
 * `conversation_memory.promises_made` é jsonb solto; a RPC
 * `sincronizar_promessas_da_memoria` converte cada item novo em `contact_notes`
 * (category 'promise'): promessa de origem humana nasce 'confirmada', a da IA
 * nasce 'proposta' até alguém confirmar. É idempotente (dedupe por contato e
 * texto) e resolve o autor e o escopo do contato no banco — o cliente só manda
 * o `contact_id`. Devolve a quantidade criada.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';
import { toast } from '@/hooks/ui/use-toast';
import { log } from '@/lib/logger';
import { contactNotesKey } from '@/hooks/crm/useContactNotes';
import { conversationTabCountsKey } from '@/hooks/chat/useConversationTabCounts';

export function useSincronizarPromessas(contactId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<number> => {
      const { data, error } = await supabase.rpc('sincronizar_promessas_da_memoria', {
        p_contact_id: contactId,
      });
      if (error) throw error;
      return typeof data === 'number' ? data : 0;
    },
    onSuccess: (criadas) => {
      queryClient.invalidateQueries({ queryKey: contactNotesKey(contactId, user?.id) });
      queryClient.invalidateQueries({ queryKey: conversationTabCountsKey(contactId) });
      toast(
        criadas > 0
          ? {
              title: `${criadas} ${criadas > 1 ? 'promessas importadas' : 'promessa importada'}`,
              description: 'As promessas da memória da conversa entraram no registro de compromissos.',
            }
          : { title: 'Nenhuma promessa nova', description: 'Todas as promessas da memória já estão registradas.' },
      );
    },
    onError: (error) => {
      log.error('Error importing promises from conversation memory:', error);
      toast({
        title: 'Erro ao importar promessas',
        description: 'Não foi possível importar as promessas da memória. Tente novamente.',
        variant: 'destructive',
      });
    },
  });
}
