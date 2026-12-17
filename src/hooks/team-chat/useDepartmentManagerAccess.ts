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

/** Consulta o papel por departamento. So roda com provider de cache — `useQueries` lanca sem ele. */
function useConsultaGestor(
  ids: string[],
  userId: string | undefined,
): boolean | ((departmentId: string) => boolean) {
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
  const porId = (departmentId: string): boolean => {
    const index = ids.indexOf(departmentId);
    return index >= 0 && consultas[index]?.data === true;
  };
  if (consultas.some((q) => q.isPending)) return false;
  return porId;
}

export function useDepartmentManagerAccess(
  departmentIds: (string | null | undefined)[],
): Resultado {
  const { user } = useAuth();
  const isAdmin = useCRMAdminAccess();
  const chave = idsCrus(departmentIds);
  const ids = useMemo(() => (chave ? chave.split('|') : []), [chave]);
  // `useQueries` lança sem provider de cache (mesmo com `enabled: false`): o contexto
  // decide. Sem cache so o admin global responde — o gestor nao aparece, a tela nao quebra.
  const temCache = !!useContext(QueryClientContext);
  const ligado = !!temCache && isAdmin !== true;

  // Admin global nao espera consulta; sem cache so ele responde.
  const consultas = ligado ? useConsultaGestor(ids, user?.id) : false;

  return {
    canManage: (departmentId) => {
      if (!departmentId) return false;
      if (isAdmin === true) return true;
      return typeof consultas === 'function' && consultas(departmentId);
    },
    isPending: isAdmin === null,
  };
}

/** Chave estavel (string) da lista de ids: o array muda de identidade a cada render. */
function idsCrus(departmentIds: (string | null | undefined)[]): string {
  return departmentIds.filter(Boolean).sort().join('|');
}
