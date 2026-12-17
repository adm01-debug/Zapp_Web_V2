import { useQueries, useQueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useMemo, useContext } from 'react';
import { useAuth } from '@/hooks/auth/useAuth';
import { useCRMAdminAccess } from '@/hooks/crm/useCRMAdminAccess';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from './queryKeys';

/**
 * TC-005 / F47 — quais departamentos ESTE usuario pode administrar.
 *
 * Antes o botao de gestao dependia so de `useCRMAdminAccess()` (admin/supervisor
 * global), entao o gestor de um departamento nao abria a propria gestao. O predicado
 * vem do banco (`is_department_manager_or_admin`, migration 20261219201000), que ja
 * soma as duas fontes — o front nao decide papel por conta propria.
 *
 * Devolve `true` (admin global ou gestor) / `false` / `null` (banco ainda nao
 * respondeu) para cada departamento pedido.
 */
export function useDepartmentManagerAccess(
  departmentIds: (string | null | undefined)[],
): { canManage: (departmentId: string | null | undefined) => boolean; isPending: boolean } {
  const { user } = useAuth();
  const isAdmin = useCRMAdminAccess();
  // Sem provider de cache, consultar departamento derrubaria a tela inteira por um
  // enfeite de botao: o gestor simplesmente nao aparece (admin global continua pela prop).
  // `useQueryClient` lança sem provider; o contexto do provider devolve undefined.
  const cache = useContext(QueryClientProvider);
  const ids = useMemo(
    () => Array.from(new Set(departmentIds.filter((id): id is string => !!id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify([...departmentIds].filter(Boolean).sort())],
  );

  const queries = useQueries({
    queries: ids.map((departmentId) => ({
      queryKey: [...queryKeys.departments.managerAccess(departmentId), user?.id],
      queryFn: async () => {
        if (!user) return false;
        const { data, error } = await supabase.rpc('is_department_manager_or_admin', {
          _user_id: user.id,
          _department_id: departmentId,
        });
        return !error && data === true;
      },
      enabled: !!user && !!cache,
      staleTime: 5 * 60 * 1000,
    })),
  });

  return {
    canManage: (departmentId) => {
      if (!departmentId) return false;
      // Admin global não espera a consulta do departamento.
      if (isAdmin === true) return true;
      const index = ids.indexOf(departmentId);
      if (index < 0) return false;
      return queries[index]?.data === true;
    },
    isPending: isAdmin === null || queries.some((q) => q.isPending),
  };
}
