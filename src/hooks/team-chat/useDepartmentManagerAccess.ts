import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/hooks/auth/useAuth';
import { useCRMAdminAccess } from '@/hooks/crm/useCRMAdminAccess';
import { supabase } from '@/integrations/supabase/client';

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

export function useDepartmentManagerAccess(
  departmentIds: (string | null | undefined)[],
): Resultado {
  const { user } = useAuth();
  const isAdmin = useCRMAdminAccess();
  const juntos = juntarIds(departmentIds);
  const ids = useMemo(() => (juntos ? juntos.split('|') : []), [juntos]);
  const [geridos, setGeridos] = useState<Record<string, boolean>>({});

  useEffect(() => {
    // Admin global nao precisa perguntar ao banco.
    if (isAdmin === true || !user?.id || ids.length === 0) return;
    let cancelado = false;
    void Promise.all(
      ids.map(async (departmentId) => {
        const { data, error } = await supabase.rpc('is_department_manager_or_admin', {
          _user_id: user.id,
          _department_id: departmentId,
        });
        return [departmentId, !error && data === true] as const;
      }),
    ).then((pares) => {
      if (cancelado) return;
      setGeridos((atual) => {
        const proximo = { ...atual };
        for (const [departmentId, ehGestor] of pares) proximo[departmentId] = ehGestor;
        return proximo;
      });
    });
    return () => {
      cancelado = true;
    };
  }, [isAdmin, user?.id, ids]);

  return {
    canManage: (departmentId) => {
      if (!departmentId) return false;
      // Admin global nao espera consulta do departamento.
      if (isAdmin === true) return true;
      return geridos[departmentId] === true;
    },
    isPending: isAdmin === null,
  };
}
