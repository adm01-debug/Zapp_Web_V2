import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { AlertTriangle } from 'lucide-react';
import { useConnectionsHealth } from '@/hooks/connections/useConnectionsHealth';
import { useUserRole } from '@/hooks/system/useUserRole';
import { useConnectionAlertPreferences } from '@/hooks/system/useConnectionAlertPreferences';
import { selectUnstableConnections, UNSTABLE_TICK_MS } from '@/lib/connection-alert-rules';

/**
 * Faixa "Conexão X está instável" — peça 1 do backup Hermes resgatada pela issue
 * #299. Complementa o `EvolutionDisconnectBanner`, que só mostra o que está
 * `disconnected`: aqui aparece a conexão que CAIU E VOLTOU nos últimos 10 min,
 * para o atendente não achar que o canal está firme.
 *
 * Fonte: `useConnectionsHealth` (mesma leitura da tela Conexões). Sem tabela nova
 * e sem consulta extra ao banco. O TIPO `alert_on_degraded` é o interruptor mestre
 * (PD-38), igual ao `alert_on_disconnected` do banner de conexão caída.
 */
export function UnstableConnectionsBanner() {
  const { connections, history } = useConnectionsHealth();
  const { isSupervisor } = useUserRole();
  const { preferences } = useConnectionAlertPreferences();
  const reduceMotion = useReducedMotion() ?? false;
  const [now, setNow] = useState(() => Date.now());

  // O filtro é por JANELA DE TEMPO: sem relógio andando, uma queda de 9 min ficaria
  // na tela para sempre se nada mais mexesse no store.
  useEffect(() => {
    if (history.length === 0) return;
    const id = setInterval(() => setNow(Date.now()), UNSTABLE_TICK_MS);
    return () => clearInterval(id);
  }, [history.length]);

  const unstable = useMemo(
    () => selectUnstableConnections(connections, history, now),
    [connections, history, now],
  );

  if (!isSupervisor || unstable.length === 0 || !preferences.alert_on_degraded) return null;

  const text =
    unstable.length === 1
      ? `Conexão "${unstable[0].name}" está instável`
      : `${unstable.length} conexões estão instáveis`;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
        // Mesmo lugar do aviso de conexão caída (SL-076): rodapé do shell, acima do
        // compositor e sem engolir cliques fora do próprio cartão.
        role="region"
        aria-label="Conexões instáveis do WhatsApp"
        aria-live="polite"
        data-testid="unstable-connections-banner"
        className="pointer-events-none fixed bottom-40 left-0 right-0 z-[89] mx-auto w-[min(28rem,calc(100%-2rem))]"
      >
        {/* Contraste: `bg-amber-500` + `text-amber-950` = 6.96:1 (WCAG AA para texto normal). */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-amber-500 px-4 py-2.5 text-amber-950 shadow-lg">
          <AlertTriangle className="h-5 w-5 shrink-0 motion-safe:animate-pulse" aria-hidden="true" />
          <div className="min-w-0 flex-1 text-sm">
            <span className="font-semibold">{text}</span>{' '}
            <span className="text-xs">Caiu e voltou nos últimos 10 minutos.</span>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
