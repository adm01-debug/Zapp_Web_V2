/**
 * Desativar e reativar departamento — `public.set_department_active()`.
 *
 * Substitui o "excluir": nada é apagado. Pessoas, conversas, convites e auditoria
 * continuam no departamento, e reativar devolve tudo. Quem barra é a RPC (só admin).
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/hooks/team-chat/queryKeys';
import { CHAVE_VISAO_GERAL_DE_DEPARTAMENTOS } from './useVisaoGeralDeDepartamentos';

export interface SituacaoDoDepartamento {
  departmentId: string;
  ativo: boolean;
}

export function useSituacaoDoDepartamento() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ departmentId, ativo }: SituacaoDoDepartamento): Promise<void> => {
      const { data, error } = await supabase.rpc('set_department_active', {
        p_department_id: departmentId,
        p_active: ativo,
      });
      if (error) throw error;
      // Sem a confirmação do banco não se anuncia sucesso.
      const resposta = data as { is_active?: unknown } | null;
      if (resposta?.is_active !== ativo) throw new Error('situacao_nao_confirmada');
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: CHAVE_VISAO_GERAL_DE_DEPARTAMENTOS }),
        queryClient.invalidateQueries({ queryKey: queryKeys.departments.list() }),
        // A lista de escolha do app inteiro vem do boot.
        queryClient.invalidateQueries({ queryKey: ['app-bootstrap'] }),
      ]);
    },
  });
}
