/**
 * CV-124 — Nota da conversa pelo supervisor (`copilot_conversation_scores`).
 *
 * Uma nota atual por contato (`conversation_id` = contact_id, PK). Só admin/supervisor
 * grava (RLS); o vendedor dono da conversa lê. Não confundir com `useConversationScore`
 * (score B·R·I·N·D·E calculado no cliente, sem banco).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';

export interface ConversationScoreRecord {
  score: number;
  scored_by: string;
  updated_at: string;
}

export const conversationScoreRecordKey = (contactId: string) =>
  ['copilot-conversation-score', contactId] as const;

export function useConversationScoreRecord(contactId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: conversationScoreRecordKey(contactId),
    enabled: !!contactId,
    queryFn: async (): Promise<ConversationScoreRecord | null> => {
      const { data, error } = await supabase
        .from('copilot_conversation_scores')
        .select('score, scored_by, updated_at')
        .eq('conversation_id', contactId)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
  });

  const mutation = useMutation({
    mutationFn: async (score: number) => {
      if (!user?.id) throw new Error('Sem sessão autenticada.');
      const { error } = await supabase
        .from('copilot_conversation_scores')
        .upsert(
          { conversation_id: contactId, score, scored_by: user.id, updated_at: new Date().toISOString() },
          { onConflict: 'conversation_id' },
        );
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Nota da conversa salva.');
      void queryClient.invalidateQueries({ queryKey: conversationScoreRecordKey(contactId) });
    },
    onError: () => {
      toast.error('Não foi possível salvar a nota. Só supervisor ou admin pode avaliar.');
    },
  });

  return {
    registro: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    isSaving: mutation.isPending,
    salvarNota: mutation.mutate,
  };
}
