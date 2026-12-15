/**
 * CV-125 — Momentos de aprendizado marcados pelo supervisor (`copilot_learning_moments`).
 *
 * Marca uma mensagem da conversa com uma etiqueta e nota opcional. Registro imutável
 * (sem UPDATE/DELETE na RLS): corrigir = nova marcação. Só admin/supervisor insere; o
 * vendedor dono da conversa lê. `message_id` é text: guarda `messages.id` como string.
 * Não confundir com `useLearningMoment` (detector local por regex, sem banco).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';

export type LearningTag = 'exemplar' | 'anti_pattern' | 'objection_win' | 'closing_technique';

export const LEARNING_TAG_LABELS: Record<LearningTag, string> = {
  exemplar: 'Exemplar',
  anti_pattern: 'Anti-padrão',
  objection_win: 'Vitória sobre objeção',
  closing_technique: 'Técnica de fechamento',
};

export interface LearningMomentRecord {
  id: string;
  message_id: string;
  tag: LearningTag;
  notes: string | null;
  tagged_by: string;
  created_at: string;
}

export const learningMomentsKey = (contactId: string) =>
  ['copilot-learning-moments', contactId] as const;

export function useLearningMoments(contactId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: learningMomentsKey(contactId),
    enabled: !!contactId,
    queryFn: async (): Promise<LearningMomentRecord[]> => {
      const { data, error } = await supabase
        .from('copilot_learning_moments')
        .select('id, message_id, tag, notes, tagged_by, created_at')
        .eq('conversation_id', contactId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as LearningMomentRecord[];
    },
  });

  const mutation = useMutation({
    mutationFn: async (input: { messageId: string; tag: LearningTag; notes?: string }) => {
      if (!user?.id) throw new Error('Sem sessão autenticada.');
      const notes = input.notes?.trim();
      const { error } = await supabase.from('copilot_learning_moments').insert({
        conversation_id: contactId,
        message_id: input.messageId,
        tag: input.tag,
        notes: notes ? notes : null,
        tagged_by: user.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Momento de aprendizado marcado.');
      void queryClient.invalidateQueries({ queryKey: learningMomentsKey(contactId) });
    },
    onError: () => {
      toast.error('Não foi possível marcar o momento. Só supervisor ou admin pode marcar.');
    },
  });

  return {
    momentos: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    isSaving: mutation.isPending,
    marcar: mutation.mutateAsync,
  };
}
