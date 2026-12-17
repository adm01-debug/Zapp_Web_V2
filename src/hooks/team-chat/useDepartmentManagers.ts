import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from './queryKeys';

/**
 * TC-005 / F47 — lista e concessao do papel de gestor do departamento.
 *
 * A tabela `department_managers` e a fonte unica do papel (migration
 * 20261219201000). A leitura e liberada pela RLS a cada gestor (a propria linha)
 * e ao admin global (todas). Conceder e revogar e operacao de RPC (o INSERT direto
 * em department_audit_logs foi fechado em 20261107143000): a RPC valida o papel e
 * grava a auditoria, para que "quem virou gestor e quando" fique no log do depto.
 */
export function useDepartmentManagers(departmentId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.departments.managers(departmentId ?? ''),
    enabled: !!departmentId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('department_managers')
        .select('profile_id, department_id, created_at')
        .eq('department_id', departmentId!);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useGrantDepartmentManager(departmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ profileId }: { profileId: string; profileName: string }) => {
      const { data, error } = await supabase.rpc('grant_department_manager', {
        p_department_id: departmentId,
        p_profile_id: profileId,
      });
      if (error) throw error;
      const res = data as { ok?: boolean; error?: string } | null;
      if (!res?.ok) throw new Error(res?.error ?? 'grant_failed');
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.departments.managers(departmentId) });
      // O acesso e por departamento: invalida todas as chaves 'manager-access' de uma vez.
      qc.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'manager-access' });
      qc.invalidateQueries({ queryKey: queryKeys.departments.audit(departmentId) });
    },
  });
}

export function useRevokeDepartmentManager(departmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ profileId }: { profileId: string; profileName: string }) => {
      const { data, error } = await supabase.rpc('revoke_department_manager', {
        p_department_id: departmentId,
        p_profile_id: profileId,
      });
      if (error) throw error;
      const res = data as { ok?: boolean; error?: string } | null;
      if (!res?.ok) throw new Error(res?.error ?? 'revoke_failed');
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.departments.managers(departmentId) });
      // O acesso e por departamento: invalida todas as chaves 'manager-access' de uma vez.
      qc.invalidateQueries({ predicate: (q) => q.queryKey[1] === 'manager-access' });
      qc.invalidateQueries({ queryKey: queryKeys.departments.audit(departmentId) });
    },
  });
}
