import { supabase } from '@/integrations/supabase/client';
import { queryClient } from '@/lib/queryClient';

export interface RespostaDeManutencao {
  active?: boolean;
  until?: string | null;
}

/**
 * Janela de manutenção do WhatsApp (edge `evolution-api/maintenance-status`), dividida entre o
 * banner e o compositor: os dois perguntam a cada minuto e a resposta é a mesma. Rejeita na
 * falha; cada tela decide o que mostrar.
 */
export function lerJanelaDeManutencao(): Promise<RespostaDeManutencao | null> {
  return queryClient.fetchQuery({
    queryKey: ['whatsapp-maintenance-status'],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('evolution-api/maintenance-status', { method: 'POST', body: {} });
      if (error) throw error;
      return (data ?? null) as RespostaDeManutencao | null;
    },
    staleTime: 30_000,
    retry: false,
  });
}
