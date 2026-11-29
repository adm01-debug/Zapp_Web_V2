import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAgentPresenceMap } from '@/hooks/crm/useAgentPresence';

/**
 * Quantos atendentes com papel operacional estão ONLINE agora.
 *
 * Antes, a previsão de demanda da dashboard comparava o pico previsto com um
 * 35 fixo no código — número que ninguém configurou e que fazia o card acusar
 * "Em Risco" (ou não) por acaso. Aqui a referência é gente de verdade
 * disponível: `profiles` ativos (agent/supervisor) cruzados com `agent_presence`.
 */
export function useOnlineCapacity(): number {
  const presence = useAgentPresenceMap();

  const { data = 0 } = useQuery({
    queryKey: ['demand-capacity-online-agents'],
    staleTime: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id')
        .eq('is_active', true)
        .in('role', ['agent', 'supervisor']);
      if (error) throw error;
      return (data || []).filter(p => p.user_id && presence[p.user_id as string] === 'online').length;
    },
  });

  return data;
}
