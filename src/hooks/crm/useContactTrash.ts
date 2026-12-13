import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** Linha da lixeira, no formato devolvido por `list_deleted_contacts`. */
export interface TrashContact {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  contact_type: string | null;
  company: string | null;
  assigned_to: string | null;
  queue_id: string | null;
  avatar_url: string | null;
  deleted_at: string;
  deleted_by: string | null;
  deleted_by_name: string | null;
}

const TRASH_KEY = ['contacts-trash'] as const;

/**
 * CT-086 ? Lixeira de contatos.
 *
 * Leitura por RPC (`list_deleted_contacts`): a policy de SELECT de `contacts` esconde as linhas
 * com `deleted_at`, entao a lixeira nao pode ser um `select` direto na tabela.
 *
 * Restauracao usa `restore_contact` (uma linha) ou `restore_contacts` (lote), com a MESMA
 * permissao do delete (`can_edit_contact` dentro do banco). Depois de restaurar, a lista de
 * contatos e os agregados precisam ser refeitos -- senao o contato volta ao banco e nao aparece
 * na tela ate o proximo F5.
 */
export function useContactTrash(search: string) {
  const queryClient = useQueryClient();

  const list = useQuery({
    queryKey: [...TRASH_KEY, search],
    queryFn: async (): Promise<TrashContact[]> => {
      const { data, error } = await supabase.rpc('list_deleted_contacts', {
        p_search: search.trim() ? search.trim() : null,
        p_limit: 200,
        p_offset: 0,
      });
      if (error) throw error;
      return (data ?? []) as TrashContact[];
    },
  });

  const invalidateAfterRestore = () => {
    queryClient.invalidateQueries({ queryKey: TRASH_KEY });
    queryClient.invalidateQueries({ queryKey: ['contacts'] });
  };

  const restore = useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) return 0;
      if (ids.length === 1) {
        const { error } = await supabase.rpc('restore_contact', { p_id: ids[0] });
        if (error) throw error;
        return 1;
      }
      const { data, error } = await supabase.rpc('restore_contacts', { p_ids: ids });
      if (error) throw error;
      return (data as number | null) ?? 0;
    },
    onSuccess: invalidateAfterRestore,
  });

  return {
    contacts: list.data ?? [],
    isLoading: list.isPending,
    error: list.error,
    refetch: list.refetch,
    restore,
  };
}
