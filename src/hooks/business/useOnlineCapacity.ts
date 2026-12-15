import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAgentPresenceMap } from '@/hooks/crm/useAgentPresence';

/**
 * Quantos atendentes com papel operacional estão ONLINE agora, ou `null`
 * enquanto não há como saber.
 *
 * Antes, a previsão de demanda da dashboard comparava o pico previsto com um
 * 35 fixo no código — número que ninguém configurou e que fazia o card acusar
 * "Em Risco" (ou não) por acaso. Aqui a referência é gente de verdade
 * disponível: `profiles` ativos (agent/supervisor) cruzados com `agent_presence`.
 *
 * A contagem é derivada FORA do `queryFn`. A presença vem de um
 * `useSyncExternalStore` (`useAgentPresenceMap`): lida dentro do `queryFn`, com
 * `staleTime` de 5 min e sem entrar na `queryKey`, ela era capturada uma única
 * vez na montagem — quando o canal de presença ainda não respondeu e o mapa
 * está vazio. O card ficava preso em "0 atendentes online · Em Risco" e não se
 * mexia quando alguém entrava. O react-query cuida só da lista de operacionais,
 * que é dado remoto; a presença é estado local e re-renderiza o componente
 * sozinha.
 *
 * `null` = sem referência: a lista ainda não chegou, ou o canal de presença não
 * respondeu (mapa vazio). Nesse caso o chamador NÃO deve inventar risco de
 * capacidade — ver `DemandPrediction`.
 */
export function useOnlineCapacity(): number | null {
  const presence = useAgentPresenceMap();

  const { data: operacionais } = useQuery({
    queryKey: ['demand-capacity-operational-agents'],
    staleTime: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id')
        .eq('is_active', true)
        .in('role', ['agent', 'supervisor']);
      if (error) throw error;
      return (data ?? [])
        .map((p) => p.user_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0);
    },
  });

  return useMemo(() => {
    if (!operacionais) return null;
    // Canal de presença ainda sem resposta: 0 aqui seria "ninguém online", o
    // que vira "Em Risco" sem base nenhuma.
    if (Object.keys(presence).length === 0) return null;
    return operacionais.filter((id) => presence[id] === 'online').length;
  }, [operacionais, presence]);
}
