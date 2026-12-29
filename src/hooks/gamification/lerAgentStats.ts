import { supabase } from '@/integrations/supabase/client';
import { queryClient } from '@/lib/queryClient';
import type { AgentStats } from './types';

/**
 * Pontuação do atendente para quem confere de tempos em tempos (metas e conquistas). As duas
 * conferências rodam juntas ao abrir o app: a validade curta só junta esse instante.
 */
export async function lerAgentStats(profileId: string): Promise<{ data: AgentStats | null; error: unknown }> {
  try {
    const data = await queryClient.fetchQuery({
      queryKey: ['agent-stats-conferencia', profileId],
      queryFn: async () => {
        const { data: linha, error } = await supabase.from('agent_stats').select('*').eq('profile_id', profileId).maybeSingle();
        if (error) throw error;
        return (linha ?? null) as AgentStats | null;
      },
      staleTime: 5_000,
      retry: false,
    });
    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}
