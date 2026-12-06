import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';
import { markUnsupportedMany } from '@/hooks/evolution/useUnsupportedActions';

/**
 * E43 — a ação que o provedor no ar não tem precisa sumir ANTES do primeiro
 * clique. `useWhatsAppMaintenanceWindow` só descobre o provedor quando há
 * conexão caída (o banner é o único que o consulta), e `useIsUnsupported` só
 * sabia do `notSupported` devolvido depois de o botão ser apertado.
 *
 * Este componente não desenha nada: montado uma vez no app, ele lê o flavor da
 * mesma edge (`evolution-api/maintenance-status`, que não depende de instância)
 * e marca as ações inexistentes na Evolution GO. Qualquer falha é silenciosa —
 * o comportamento antigo (marcar no erro) continua valendo como rede.
 */
export const ACOES_INDISPONIVEIS_NO_GO = [
  'toggle-ephemeral',
  'invite-info',
  'send-template',
  'set-presence',
  'get-settings',
] as const;

export function EvolutionFlavorSync() {
  const { data } = useQuery({
    queryKey: ['evolution-flavor'],
    // O flavor é decisão de deploy: não muda enquanto a aba estiver aberta.
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    queryFn: async (): Promise<'go' | 'v2' | null> => {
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

  useEffect(() => {
    if (data === 'go') markUnsupportedMany(ACOES_INDISPONIVEIS_NO_GO);
  }, [data]);

  return null;
}