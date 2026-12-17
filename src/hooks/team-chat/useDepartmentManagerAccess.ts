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
      queryKey: queryKeys.departments.managerAccess(departmentId, userId),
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

/** Consulta o papel por departamento. Exige provider de cache — por isso e `use*`. */
function useConsultasDeGestor(ids: string[], userId: string | undefined, ligado: boolean): Resultado {
  const consultas = useQueries({
    queries: ids.map((departmentId) => ({
      queryKey: queryKeys.departments.managerAccess(departmentId, userId),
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
  return {
    canManage: (departmentId) => {
      if (!departmentId) return false;
      const index = ids.indexOf(departmentId);
      return index >= 0 && consultas[index]?.data === true;
    },
    isPending: ligado && consultas.some((q) => q.isPending),
  };
}

export function useDepartmentManagerAccess(
  departmentIds: (string | null | undefined)[],
): Resultado {
  const { user } = useAuth();
  const isAdmin = useCRMAdminAccess();
  const ids = useMemo(
    () => Array.from(new Set(departmentIds.filter((id): id is string => !!id))).sort(),
    [idsCrus(departmentIds)],
  );
  // `useQueries` lança sem provider de cache (mesmo com `enabled: false`): o contexto
  // decide. Sem cache so o admin global responde — o gestor nao aparece, a tela nao quebra.
  const temCache = !!useContext(QueryClientContext);
  const ligado = !!temCache && isAdmin !== true;

  const consultas = useConsultasDeGestor(ids, user?.id, ligado);

  return {
    canManage: (departmentId) => {
      if (!departmentId) return false;
      // Admin global não espera consulta do departamento.
      if (isAdmin === true) return true;
      return ligado && consultas.canManage(departmentId);
    },
    isPending: isAdmin === null || (ligado && consultas.isPending),
  };
}

/** Chave estavel (string) da lista de ids: o array muda de identidade a cada render. */
function idsCrus(departmentIds: (string | null | undefined)[]): string {
  return departmentIds.filter(Boolean).sort().join('|');
}
