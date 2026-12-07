import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

export type EvolutionFlavor = 'go' | 'v2' | null;

/**
 * E43 — qual provedor está no ar. Lido de `evolution-api/maintenance-status`,
 * que não depende de instância (diferente do banner de manutenção). Qualquer
 * falha devolve `null`: o front volta ao comportamento antigo, marcando a ação
 * só depois de a Edge responder `notSupported`.
 */
export function useEvolutionFlavor() {
  return useQuery({
    queryKey: ['evolution-flavor'],
    // O flavor é decisão de deploy: não muda enquanto a aba estiver aberta.
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    queryFn: async (): Promise<EvolutionFlavor> => {
      try {
        const { data: body, error } = await supabase.functions.invoke('evolution-api/maintenance-status', {
          method: 'POST',
          body: {},
        });
        if (error) {
          log.warn('flavor da Evolution indisponível; ações só somem ao falhar', { error: String(error) });
          return null;
        }
        return body?.flavor === 'go' ? 'go' : body?.flavor === 'v2' ? 'v2' : null;
      } catch (err) {
        log.warn('flavor da Evolution indisponível; ações só somem ao falhar', { error: String(err) });
        return null;
      }
    },
  });
}
