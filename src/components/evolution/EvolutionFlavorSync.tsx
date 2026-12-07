import { useEffect } from 'react';
import { markUnsupportedMany } from '@/hooks/evolution/useUnsupportedActions';
import { ACOES_INDISPONIVEIS_NO_GO } from '@/hooks/evolution/acaoIndisponivelNoGo';
import { useEvolutionFlavor } from '@/hooks/evolution/useEvolutionFlavor';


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
export function EvolutionFlavorSync() {
  const { data } = useEvolutionFlavor();

  useEffect(() => {
    if (data === 'go') markUnsupportedMany(ACOES_INDISPONIVEIS_NO_GO);
  }, [data]);

  return null;
}
