import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * TC-005 / F47 — lista e concessao do papel de gestor do departamento.
 *
 * A tabela `department_managers` e a fonte unica do papel (migration
 * 20261219201000). A leitura e liberada pela RLS a cada gestor (a propria linha)
 * e ao admin global (todas). Conceder e revogar e operacao de RPC: o admin global
 * escreve direto pela policy, mas o fluxo passa pela mesma gravacao de auditoria
 * para que "quem virou gestor e quando" fique no log do departamento.
 */
export function useDepartmentManagers(departmentId: string | null | undefined) {
  return useQuery({
    queryKey: ['department-managers', departmentId],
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
    mutationFn: async ({ profileId, profileName }: { profileId: string; profileName: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: meuPerfil } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', user?.id ?? '')
        .maybeSingle();
      const { error } = await supabase
        .from('department_managers')
        .insert({ department_id: departmentId, profile_id: profileId, granted_by: meuPerfil?.id ?? null });
      if (error) throw error;
      await supabase.from('department_audit_logs').insert({
        department_id: departmentId,
        action: 'update_role',
        profile_id: meuPerfil?.id ?? null,
        details: { papel: 'gestor', alvo_profile_id: profileId, alvo_nome: profileName },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['department-managers', departmentId] });
      qc.invalidateQueries({ queryKey: ['department-manager-access'] });
      qc.invalidateQueries({ queryKey: ['departments', 'audit', departmentId] });
    },
  });
}

export function useRevokeDepartmentManager(departmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ profileId, profileName }: { profileId: string; profileName: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: meuPerfil } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', user?.id ?? '')
        .maybeSingle();
      const { error } = await supabase
        .from('department_managers')
        .delete()
        .eq('department_id', departmentId)
        .eq('profile_id', profileId);
      if (error) throw error;
      await supabase.from('department_audit_logs').insert({
        department_id: departmentId,
        action: 'update_role',
        profile_id: meuPerfil?.id ?? null,
        details: { papel: 'gestor', alvo_profile_id: profileId, alvo_nome: profileName, revogado: true },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['department-managers', departmentId] });
      qc.invalidateQueries({ queryKey: ['department-manager-access'] });
      qc.invalidateQueries({ queryKey: ['departments', 'audit', departmentId] });
    },
  });
}
