// useTalkXMonitor.ts — X144: a leitura de destinatários com teto fixo saiu daqui.
//
// Antes, o Monitor pedia 2.000 linhas de `talkx_recipients` a cada 5 s e somava no
// navegador (`buildRateByMinute`) para desenhar o ritmo e medir a saúde da campanha.
// Isso mostrava só o que coube na página e crescia com a campanha. Agora:
//   • KPIs, spark, pico de respostas e saúde do motor vêm de `talkx_monitor_panel`
//     (`src/hooks/integrations/useTalkXMonitorPanel.ts`, X140);
//   • a série por minuto do gráfico vem de `panel.series` (zeros incluídos, no fuso
//     da campanha), convertida por `panelSeriesToMinutes`.
// O arquivo continua existindo porque a tela e os testes ainda importam o hook; ele
// não faz consulta nenhuma — o dado vem do painel.
import { useTalkXMonitorPanel } from './useTalkXMonitorPanel';
import { panelSeriesToMinutes, type MinuteBucket } from '@/components/talkx/talkxRunningHistory';

/** Ritmo por minuto do gráfico do Monitor — `MM-DD HH:mm` + enviadas/entregues. */
export type RatePoint = MinuteBucket;

export interface UseTalkXMonitorResult {
  rateByMinute: RatePoint[];
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Compatibilidade da tela: o "ritmo" agora é a série do painel do servidor.
 * Recebe o mesmo `refetchInterval` do painel para não pedir nada por conta própria.
 */
export function useTalkXMonitor(
  campaignId: string | null,
  _statusFilter: 'all' | string = 'all',
  refetchInterval?: number | false,
): UseTalkXMonitorResult {
  const { panel, isLoading, isError, error, refetch } = useTalkXMonitorPanel(campaignId, { refetchInterval });
  return {
    rateByMinute: panelSeriesToMinutes(panel?.series),
    isLoading,
    isError,
    error,
    refetch,
  };
}