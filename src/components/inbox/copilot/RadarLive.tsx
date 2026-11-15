/**
 * Copiloto RADAR ao vivo (Fases 4–6) — contêiner do painel na Inbox.
 *
 * Junta a sessão do contato (useCopilotSession), as sugestões/próximo passo/
 * alertas do motor (useLiveSuggestions) e as preferências do painel
 * (useRadarPanel). Sem sessão não renderiza nada: com a capacidade
 * `ai.capability.copilot_live` desligada o motor não cria sessão, então a Inbox
 * fica exatamente como era. Carregado sob demanda (lazy) pelo ChatInputArea.
 *
 * Convive com o RadarPhase7Panel (ghost text, templates e voz, tudo local): aqui
 * só entra o que vem do motor de IA, então não há cartão repetido.
 */
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/hooks/auth/useAuth';
import { useCopilotSession } from '@/hooks/copilot/useCopilotSession';
import { useLiveSuggestions } from '@/hooks/copilot/useLiveSuggestions';
import { useRadarPanel } from '@/hooks/copilot/useRadarPanel';
import { RadarPanel } from './RadarPanel';

export interface RadarLiveProps {
  contactId: string;
  onDraftText: (text: string) => void;
  className?: string;
  /**
   * Id da ultima mensagem recebida do contato. Sinal de que o motor vai criar a
   * primeira sessao: ver a janela de descoberta abaixo.
   */
  lastContactMessageId?: string;
}

/**
 * Janela de descoberta da primeira sessao, em ms desde a mensagem recebida. O
 * motor cria a linha em `copilot_sessions` depois do tick (chamada de IA), ou
 * seja alguns segundos depois: uma unica consulta imediata ainda nao a encontra.
 */
const ESPERAS_MS = [0, 3_000, 10_000, 25_000];

export default function RadarLive({ contactId, onDraftText, className, lastContactMessageId }: RadarLiveProps) {
  const { user } = useAuth();
  const { session, loading: sessionLoading, refresh: refreshSession } = useCopilotSession(contactId);
  const live = useLiveSuggestions(session?.id ?? null, refreshSession);
  const panel = useRadarPanel(user?.id, contactId);

  // Sem sessao carregada nao existe assinatura de insights (useLiveSuggestions
  // exige sessionId) e `copilot_sessions` nao esta no Realtime: nada reconsulta.
  // A mensagem recebida e o unico sinal disponivel, e sem ela o painel so
  // aparecia ao reabrir a conversa. Montagem nao conta: a consulta ja acontece.
  const [gatilho, setGatilho] = useState<string | undefined>(undefined);
  const vistaNaMontagem = useRef(lastContactMessageId);
  useEffect(() => {
    if (vistaNaMontagem.current === lastContactMessageId) return;
    vistaNaMontagem.current = lastContactMessageId;
    setGatilho(lastContactMessageId);
  }, [lastContactMessageId]);

  // Com a sessao em maos quem avisa das mudancas e o insight novo: a limpeza
  // cancela as esperas que ainda nao venceram.
  useEffect(() => {
    if (!gatilho || session) return;
    const esperas = ESPERAS_MS.map((ms) => window.setTimeout(refreshSession, ms));
    return () => esperas.forEach((e) => window.clearTimeout(e));
  }, [gatilho, session, refreshSession]);

  if (!session) return null;

  return (
    <RadarPanel
      className={className}
      mode={panel.mode}
      collapsed={panel.collapsed}
      collapsedCards={panel.collapsedCards}
      cardOrder={panel.cardOrder}
      isDnd={panel.isDnd}
      onSetMode={panel.setMode}
      onToggleCollapsed={panel.toggleCollapsed}
      onToggleCard={panel.toggleCard}
      onEnableDnd={panel.enableDnd}
      onClearDnd={panel.clearDnd}
      session={session}
      sessionLoading={sessionLoading}
      suggestions={live.suggestions}
      suggestionsLoading={live.loading}
      onUseSuggestion={onDraftText}
      onUseSplit={(parts) => onDraftText(parts.join('\n'))}
      onRefresh={() => {
        refreshSession();
        live.refresh();
      }}
      nextStep={live.nextStep}
      alerts={live.alerts}
      conversationId={contactId}
    />
  );
}