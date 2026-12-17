import { useQueries, QueryClientContext } from '@tanstack/react-query';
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
 * `canManage` responde por departamento: `true` para admin global ou gestor nomeado,
 * `false` para os demais.
 */

/** Consulta o papel por departamento. Exige provider de cache — por isso e interno. */
function useManagerQueries(ids: string[], userId: string | undefined) {
  return useQueries({
    queries: ids.map((departmentId) => ({
      queryKey: [...queryKeys.departments.managerAccess(departmentId), userId],
      queryFn: async () => {
        if (!userId) return false;
        const { data, error } = await supabase.rpc('is_department_manager_or_admin', {
          _user_id: userId,
          _department_id: departmentId,
        });
        return !error && data === true;
      },
      enabled: !!userId,
      staleTime: 5 * 60 * 1000,
    })),
  });
}

interface Resultado {
  canManage: (departmentId: string | null | undefined) => boolean;
  isPending: boolean;
}

export function useDepartmentManagerAccess(
  departmentIds: (string | null | undefined)[],
): Resultado {
  const { user } = useAuth();
  const isAdmin = useCRMAdminAccess();
  const ids = useMemo(
    () => Array.from(new Set(departmentIds.filter((id): id is string => !!id))).sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify([...departmentIds].filter(Boolean).sort())],
  );
  // `useQueries` lança sem provider de cache (mesmo com `enabled: false`). Sem cache,
  // so o admin global responde: o gestor nao aparece, mas a tela nunca quebra.
  const temCache = !!useContext(QueryClientContext);

  if (!temCache || isAdmin === true) {
    return { canManage: (id) => !!id && isAdmin === true, isPending: isAdmin === null };
  }
  return <ConsultaGestor ids={ids} userId={user?.id} />;
}

/** Componente (nao hook condicional): montado so com provider, entao `useQueries` roda sempre dentro de um cache. */
function ConsultaGestor({ ids, userId }: { ids: string[]; userId: string | undefined }): Resultado {
  const consultas = useManagerQueries(ids, userId);
  return {
    canManage: (departmentId) => {
      if (!departmentId) return false;
      const index = ids.indexOf(departmentId);
      return index >= 0 && consultas[index]?.data === true;
    },
    isPending: consultas.some((q) => q.isPending),
  };
}
