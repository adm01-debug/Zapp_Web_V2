/**
 * CV-006 / CV-139 — Catálogo de objeções com revisão humana (`copilot_objection_catalog`).
 *
 * O vendedor propõe um tratamento (nasce `pending_review`); só admin/supervisor aprova ou
 * rejeita, registrando quem e quando. Só o aprovado fica visível ao time (RLS): pendente e
 * rejeitado ficam com o autor e o supervisor. Nada entra no catálogo sem aprovação humana.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';

export type ObjectionCatalogStatus = 'pending_review' | 'approved' | 'rejected';

export const OBJECTION_STATUS_LABELS: Record<ObjectionCatalogStatus, string> = {
  pending_review: 'Pendente',
  approved: 'Aprovada',
  rejected: 'Rejeitada',
};

export interface ObjectionCatalogEntry {
  id: string;
  conversation_id: string;
  objection_type: string;
  treatment_text: string;
  submitted_by: string;
  submitterName: string | null;
  status: ObjectionCatalogStatus;
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
}

export const objectionCatalogKey = (status: ObjectionCatalogStatus | 'all') =>
  ['copilot-objection-catalog', status] as const;

const COLUNAS = 'id, conversation_id, objection_type, treatment_text, submitted_by, status, created_at, reviewed_by, reviewed_at';

/** Fila de revisão do comercial (admin/supervisor), filtrável por status. */
export function useObjectionCatalog(status: ObjectionCatalogStatus | 'all') {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: objectionCatalogKey(status),
    queryFn: async (): Promise<ObjectionCatalogEntry[]> => {
      let consulta = supabase
        .from('copilot_objection_catalog')
        .select(COLUNAS)
        .order('created_at', { ascending: false })
        .limit(200);
      if (status !== 'all') consulta = consulta.eq('status', status);
      const { data, error } = await consulta;
      if (error) throw error;
      const linhas = data ?? [];

      // A ponte do autor é `profiles.user_id` (submitted_by = auth.users.id).
      const ids = [...new Set(linhas.map((l) => l.submitted_by))];
      const nomes = new Map<string, string>();
      if (ids.length > 0) {
        const { data: perfis, error: erroPerfis } = await supabase
          .from('profiles')
          .select('user_id, name')
          .in('user_id', ids);
        if (erroPerfis) throw erroPerfis;
        for (const p of perfis ?? []) {
          if (p.user_id && p.name) nomes.set(p.user_id, p.name);
        }
      }

      return linhas.map((l) => ({
        ...l,
        status: l.status as ObjectionCatalogStatus,
        submitterName: nomes.get(l.submitted_by) ?? null,
      }));
    },
  });

  const revisao = useMutation({
    mutationFn: async (input: { id: string; decisao: 'approved' | 'rejected' }) => {
      if (!user?.id) throw new Error('Sem sessão autenticada.');
      const { error } = await supabase
        .from('copilot_objection_catalog')
        .update({
          status: input.decisao,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', input.id);
      if (error) throw error;
      return input.decisao;
    },
    onSuccess: (decisao) => {
      toast.success(decisao === 'approved' ? 'Tratamento aprovado.' : 'Tratamento rejeitado.');
      void queryClient.invalidateQueries({ queryKey: ['copilot-objection-catalog'] });
    },
    onError: () => {
      toast.error('Não foi possível registrar a revisão. Só supervisor ou admin pode revisar.');
    },
  });

  return {
    entradas: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    revisando: revisao.isPending,
    revisar: revisao.mutate,
  };
}

/** Vendedor propõe um tratamento para uma objeção a partir da conversa. */
export function useSubmitObjectionSuggestion(contactId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { objectionType: string; treatmentText: string }) => {
      if (!user?.id) throw new Error('Sem sessão autenticada.');
      const texto = input.treatmentText.trim();
      if (!texto) throw new Error('Descreva o tratamento.');
      const { error } = await supabase.from('copilot_objection_catalog').insert({
        conversation_id: contactId,
        objection_type: input.objectionType,
        treatment_text: texto,
        submitted_by: user.id,
        status: 'pending_review',
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Sugestão enviada para revisão do comercial.');
      void queryClient.invalidateQueries({ queryKey: ['copilot-objection-catalog'] });
    },
    onError: () => {
      toast.error('Não foi possível enviar a sugestão. Tente novamente.');
    },
  });
}
