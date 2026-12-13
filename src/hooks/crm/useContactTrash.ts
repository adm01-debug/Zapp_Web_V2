/**
 * CT-086/CT-087 — lixeira de contatos.
 *
 * O soft delete (`deleted_at`) sempre existiu, mas não havia como voltar atrás
 * pela tela: restaurar exigia SQL manual. Estas três consultas fecham o ciclo —
 * listar a lixeira (admin/supervisor), restaurar dentro dos 30 dias e expurgar
 * o que venceu (anonimização, mesma técnica de `lgpd_purge_por_prazo`).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  CONTACTS_AGGREGATE_QUERY_KEYS,
  invalidateContactsAggregates,
} from '@/hooks/crm/contactsAggregates';

export interface ContactTrashItem {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  company: string | null;
  deleted_at: string;
  days_left: number;
}

export interface ContactTrashPage {
  rows: ContactTrashItem[];
  total: number;
}

export const CONTACT_TRASH_QUERY_KEY = ['contact-trash'] as const;
export const CONTACT_TRASH_PAGE_SIZE = 30;

/** Chaves que a restauração precisa revalidar (lixeira + todos os agregados). */
export const CHAVES_AFETADAS_POR_LIXEIRA = [
  CONTACT_TRASH_QUERY_KEY,
  ...CONTACTS_AGGREGATE_QUERY_KEYS,
] as const;

function mapRows(data: unknown): ContactTrashPage {
  const rows = Array.isArray(data) ? (data as (ContactTrashItem & { total_count?: number })[]) : [];
  return {
    rows: rows.map(({ total_count: _total, ...rest }) => ({
      ...rest,
      days_left: Number(rest.days_left ?? 0),
    })),
    total: Number(rows[0]?.total_count ?? 0),
  };
}

export function useContactTrash(search: string, limit = CONTACT_TRASH_PAGE_SIZE) {
  const term = search.trim();
  const query = useQuery({
    queryKey: [...CONTACT_TRASH_QUERY_KEY, term, limit],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_deleted_contacts', {
        p_search: term || undefined,
        p_limit: limit,
        p_offset: 0,
      });
      if (error) throw error;
      return mapRows(data);
    },
    staleTime: 15_000,
  });

  return {
    rows: query.data?.rows ?? [],
    total: query.data?.total ?? 0,
    isLoading: query.isPending,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}

export function useRestoreContacts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { data, error } = await supabase.rpc('restore_contacts', { p_ids: ids });
      if (error) throw error;
      return Number(data ?? 0);
    },
    onSuccess: () => {
      for (const key of CHAVES_AFETADAS_POR_LIXEIRA) {
        queryClient.invalidateQueries({ queryKey: [...key] });
      }
      invalidateContactsAggregates(queryClient);
    },
  });
}

export function useExpireContactTrash() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('expire_deleted_contacts', { p_limit: 500 });
      if (error) throw error;
      return Number(data ?? 0);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [...CONTACT_TRASH_QUERY_KEY] });
    },
  });
}
