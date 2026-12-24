import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { DIAS_DA_JANELA, type LinhaDeUso } from '@/components/settings/ai-providers/ai-provider-credential-alert';

/**
 * Busca no ledger as chamadas recusadas e devolve o estado do componente de
 * alerta. `desde` é calculado DENTRO do `queryFn`: o relógio só é lido na hora
 * da consulta (`react-hooks/purity`) e a chave de cache continua a mesma, então
 * o comportamento é idêntico ao de antes.
 */
export function useAIProviderCredentialAlert() {
  const { data: linhas = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['ai-provider-credential-alert', DIAS_DA_JANELA],
    queryFn: async () => {
      const desde = new Date(Date.now() - DIAS_DA_JANELA * 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from('ai_usage_logs')
        .select('function_name, error_message, metadata, created_at')
        .gte('created_at', desde)
        .or('error_message.ilike.*401*,error_message.ilike.*403*')
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as unknown as LinhaDeUso[];
    },
    refetchInterval: 5 * 60 * 1000,
  });

  return { linhas, isLoading, isError, refetch };
}