import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';
import { lerBootDaSessao, permissaoNoBoot } from '@/hooks/system/useAppBootstrap';
import { log } from '@/lib/logger';

/**
 * Escopo da inbox por permissão (migration `20261011142742_inbox_scope_permissions`):
 * 'Meus' = só o próprio atendimento (todo papel); 'Departamento' exige
 * `inbox.view_department`; 'Todos' exige `inbox.view_all` (que também cobre departamento).
 * Tentativa fora do escopo é auditada pela RPC `log_unauthorized_inbox_scope`
 * (no máximo 1 registro/hora por usuário+escopo, sem dado pessoal).
 */
export type InboxScope = 'department' | 'all';

const PERM_VIEW_ALL = 'inbox.view_all';
const PERM_VIEW_DEPARTMENT = 'inbox.view_department';

export const inboxScopePermissionsKey = (userId: string | undefined) =>
  ['inbox-scope-permissions', userId] as const;

/** Mesma checagem do ProtectedRoute (`user_has_permission`); o erro SOBE: falha de leitura não é "sem permissão". */
async function checkPermission(userId: string, permission: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('user_has_permission', {
    _user_id: userId,
    _permission_name: permission,
  });
  if (error) throw error;
  return data === true;
}

export type InboxScopePermissions = ReturnType<typeof useInboxScopePermissions>;

export function useInboxScopePermissions() {
  const { user } = useAuth();
  const userId = user?.id;

  const { data, isLoading, isError } = useQuery({
    queryKey: inboxScopePermissionsKey(userId),
    queryFn: async () => {
      if (!userId) return { viewAll: false, viewDepartment: false };
      const boot = await lerBootDaSessao(userId);
      const [viewAll, viewDepartment] = await Promise.all([PERM_VIEW_ALL, PERM_VIEW_DEPARTMENT].map(
        (permissao) => permissaoNoBoot(boot, permissao) ?? checkPermission(userId, permissao),
      ));
      return { viewAll, viewDepartment };
    },
    enabled: !!userId,
    staleTime: 1000 * 60 * 5,
  });

  // Fail-closed: durante o carregamento e em erro nada é concedido.
  const canViewAll = data?.viewAll === true;
  const canViewDepartment = canViewAll || data?.viewDepartment === true;

  /** Auditoria nunca quebra a tela: falha da RPC vira aviso no log. */
  const reportUnauthorized = useCallback(async (scope: InboxScope): Promise<void> => {
    try {
      const { error } = await supabase.rpc('log_unauthorized_inbox_scope', { p_scope: scope });
      if (error) log.warn('[inbox-scope] falha ao auditar tentativa fora do escopo', error);
    } catch (err) {
      log.warn('[inbox-scope] falha ao auditar tentativa fora do escopo', err);
    }
  }, []);

  return {
    canViewAll,
    canViewDepartment,
    loading: !!userId && isLoading,
    /** A leitura falhou: o acesso segue negado e a UI avisa. */
    error: isError,
    /** Permissões já resolvidas (sem loading nem erro): só então a negação vale como tentativa indevida. */
    settled: !!userId && !isLoading && !isError,
    reportUnauthorized,
  };
}
