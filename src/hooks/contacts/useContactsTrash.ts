import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchContactsTrash, restoreContacts, type ContactTrashRow,
} from '@/services/contactTrash.service';

export const CONTACTS_TRASH_KEY = 'contacts-trash';

/**
 * CT-086 — leitura da lixeira de contatos. `search` entra na queryKey: a busca é
 * feita no servidor (`contacts_trash`), então trocar o termo troca a consulta em
 * vez de filtrar em memória uma lista truncada em 200 linhas.
 */
export function useContactsTrash(search: string) {
  const termo = search.trim();
  const query = useQuery({
    queryKey: [CONTACTS_TRASH_KEY, termo],
    queryFn: () => fetchContactsTrash(termo),
    staleTime: 15_000,
  });

  return {
    rows: (query.data ?? []) as ContactTrashRow[],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

/**
 * Ações da lixeira. `onChanged` é o mesmo refetch do módulo Contatos: restaurar
 * devolve o contato à lista. Não existe expurgar: a lixeira é histórico
 * (AUD-ZAPP-04), o contato excluído fica guardado para sempre.
 */
export function useContactsTrashActions(onChanged?: () => void) {
  const queryClient = useQueryClient();

  const invalidar = () => {
    void queryClient.invalidateQueries({ queryKey: [CONTACTS_TRASH_KEY] });
    onChanged?.();
  };

  const restaurar = useMutation({ mutationFn: restoreContacts, onSuccess: invalidar });
  const expurgar = useMutation({ mutationFn: purgeContacts, onSuccess: invalidar });

  return { restaurar, expurgar };
}