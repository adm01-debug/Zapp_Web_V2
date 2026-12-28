import { useInfiniteQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface DepartmentChannelMessage {
  message_id: string;
  sender_name: string | null;
  content: string;
  message_type: string;
  has_attachment: boolean;
  is_deleted: boolean;
  created_at: string;
}

export const DEPARTMENT_CHANNEL_PAGE = 50;

/** Retorno por SQLSTATE: a RPC recusa quem não é administrador e departamento sem canal. */
export function departmentChannelErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code === '42501') return 'Só o administrador pode ler o canal de outro departamento.';
  if (code === 'P0002') return 'Este departamento ainda não tem canal.';
  return 'Não foi possível abrir o canal. Tente de novo.';
}

/**
 * Leitura do canal de um departamento por administrador que não participa dele, pela RPC
 * `read_department_channel`. Cada página lida grava o registro de auditoria no banco, na mesma transação;
 * por isso nada aqui busca sozinho: sem refetch por foco, por reconexão nem por nova tentativa.
 */
export function useDepartmentChannelRead(departmentId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['department-channel-read', departmentId],
    enabled,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      // A RPC entra nos tipos gerados quando a migration 20261227190000 for aplicada.
      const { data, error } = await (supabase.rpc as unknown as (
        name: string, args: Record<string, unknown>,
      ) => PromiseLike<{ data: DepartmentChannelMessage[] | null; error: unknown }>)('read_department_channel', {
        p_department_id: departmentId, p_before: pageParam, p_limit: DEPARTMENT_CHANNEL_PAGE,
      });
      if (error) throw error;
      return data ?? [];
    },
    getNextPageParam: (page) => (page.length < DEPARTMENT_CHANNEL_PAGE ? undefined : page[page.length - 1].created_at),
  });
}
