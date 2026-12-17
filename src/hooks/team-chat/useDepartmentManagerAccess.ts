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
interface Resultado {
  canManage: (departmentId: string) => boolean;
  isPending: boolean;
}

/** Lista unica e estavel dos ids: o array de entrada muda de identidade a cada render. */
function juntarIds(ids: (string | null | undefined)[]): string {
  return Array.from(new Set(ids.filter((id): id is string => !!id)))
    .sort()
    .join('|');
}

/**
 * Roda a consulta por departamento. Exige provider de cache: `useQueries` lanca sem
 * ele, e `QueryClientContext` e o unico jeito de saber disso antes de chamar.
 */
function useConsultaDeGestor(ids: string[], userId: string | undefined) {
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
  return (departmentId: string): boolean => {
    const index = ids.indexOf(departmentId);
    return index >= 0 && consultas[index]?.data === true;
  };
}

function useSemConsulta(): (departmentId: string) => boolean {
  return () => false;
}

export function useDepartmentManagerAccess(
  departmentIds: (string | null | undefined)[],
): Resultado {
  const { user } = useAuth();
  const isAdmin = useCRMAdminAccess();
  const juntos = juntarIds(departmentIds);
  const ids = useMemo(() => (juntos ? juntos.split('|') : []), [juntos]);
  // Sem cache so o admin global responde — o gestor nao aparece, a tela nao quebra.
  const temCache = !!useContext(QueryClientContext);

  // Um hook por vez, nunca condicional: as duas variantes sao hooks proprios.
  const comConsulta = useConsultaDeGestor(temCache ? ids : [], user?.id);
  const semConsulta = useSemConsulta();
  const ehGestor = temCache ? comConsulta : semConsulta;

  return {
    canManage: (departmentId) => {
      if (!departmentId) return false;
      // Admin global nao espera consulta do departamento.
      if (isAdmin === true) return true;
      return ehGestor(departmentId);
    },
    isPending: isAdmin === null,
  };
}
