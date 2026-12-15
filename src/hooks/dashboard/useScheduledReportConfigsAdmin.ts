import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/auth/useAuth';

/** Linha de `scheduled_report_configs` como a tela de Relatórios exibe. */
export interface ReportConfigRow {
  id: string;
  name: string;
  report_type: string;
  frequency: string;
  recipients: string[];
  is_active: boolean;
  last_sent_at: string | null;
  next_send_at: string | null;
  config: Record<string, unknown>;
  created_at: string;
}

/** DASH-017: a chave leva o usuário — a lista é escopada por RLS, cache de um não serve para outro. */
export const reportConfigsAdminQueryKey = (userId: string | null | undefined) =>
  ['scheduled-report-configs', userId ?? 'anon'] as const;

/**
 * Acesso a dados da lista/administração de relatórios agendados da tela de Relatórios
 * (extraído de `components/reports/ScheduledReportConfigs.tsx` — componente não lê o
 * client do Supabase direto, regra `no-restricted-imports`).
 */
export function useScheduledReportConfigsAdmin() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const queryKey = reportConfigsAdminQueryKey(user?.id);

  const { data: configs = [], isLoading, isError, error } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('scheduled_report_configs')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as ReportConfigRow[];
    },
  });

  const toggleConfig = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from('scheduled_report_configs').update({ is_active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey }); },
    onError: (e: Error) => toast.error(e.message || 'Não foi possível ativar/desativar o relatório'),
  });

  const deleteConfig = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('scheduled_report_configs').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey });
      toast.success('Configuração removida');
    },
    onError: (e: Error) => toast.error(e.message || 'Não foi possível remover a configuração'),
  });

  return {
    configs,
    isLoading,
    isError,
    error: error as Error | null,
    toggleConfig: (id: string, is_active: boolean) => toggleConfig.mutate({ id, is_active }),
    deleteConfig: (id: string) => deleteConfig.mutate(id),
    isToggling: toggleConfig.isPending,
    isDeleting: deleteConfig.isPending,
  };
}
