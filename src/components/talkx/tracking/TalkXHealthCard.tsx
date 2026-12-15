// TalkXHealthCard.tsx — X148: card "Saúde da Campanha" (acompanhamento da campanha).
//
// Apresentação apenas: a regra (estado do worker, pausa automática × manual, taxa medida)
// está em ./talkxHealth.ts, porque o lint só admite componente exportado em arquivo .tsx.
// Nenhum token/cor novo: só classes que já existem no projeto.

import { Activity, HelpCircle } from 'lucide-react';
import { Pill } from '@/components/dashboard/overview/DashboardCard';
import { RailCard, MetaRow, fmtDateTime } from '../talkxShared';
import { deriveTalkXHealth, fmtRatePerMinute, type TalkXHealthInput, type TalkXHealthServerInput } from './talkxHealth';
import type { TalkXMotorHealthSignal } from '@/hooks/integrations/useTalkXMonitorPanel';

export interface TalkXHealthCardProps extends TalkXHealthInput {
  /** X148: `health` da RPC `talkx_monitor_panel` — o motor classifica, o card só lê. */
  server?: TalkXHealthServerInput | null;
  /** Rótulo do status da conexão WhatsApp da campanha (hook `useTalkXConnectionStatus`). */
  connectionLabel?: string | null;
  /** Taxa medida (msgs/min); null = sem envio para medir. */
  ratePerMinute?: number | null;
  /**
   * X147 — `forecast.estimated_end` da RPC `talkx_monitor_panel` (X146): quando o
   * motor está enviando e há ritmo medido o suficiente, o servidor projeta o fim.
   * Sem base (campanha parada/concluída, sem teto ou sem amostra) vem `null` e a
   * linha não é desenhada (regra A9 — nunca um horário inventado).
   */
  estimatedEnd?: string | null;
  /** Início da campanha (a tela já mostrava esta linha). */
  startedAt?: string | null;
  /** Abre a ajuda do módulo. */
  onOpenHelp?: () => void;
  /** X148 — último veredito do motor (`talkx_engine_health`); null = sem sinal. */
  motor?: TalkXMotorHealthSignal | null;
}

/**
 * "Saúde da Campanha": status atual (com o que fazer quando parou), conexão WhatsApp,
 * taxa medida por minuto e o início da campanha.
 */
export function TalkXHealthCard({
  connectionLabel,
  ratePerMinute,
  estimatedEnd,
  startedAt,
  onOpenHelp,
  motor,
  ...healthInput
}: TalkXHealthCardProps) {
  const health = deriveTalkXHealth({ ...healthInput, motor });

  return (
    <RailCard
      icon={Activity}
      color="blue"
      title="Saúde da Campanha"
      right={<Pill label={health.pillLabel} tone={health.tone} dot />}
    >
      <div className="pt-1 space-y-0.5">
        <MetaRow label="Status atual" value={health.label} />
        {/* O botão só existe quando há saída de verdade: sem `onOpenHelp` ele não é
            renderizado (botão sem ação é o defeito clássico desta tela). */}
        {health.needsHelp && onOpenHelp && (
          <div className="pb-1">
            <button
              type="button"
              onClick={onOpenHelp}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-primary/40 bg-primary/10 text-2xs font-semibold text-primary hover:bg-primary/20"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Ver o que fazer
            </button>
          </div>
        )}
        <MetaRow label="Conexão WhatsApp" value={connectionLabel ?? '—'} />
        <MetaRow label="Taxa de envio (por minuto)" value={fmtRatePerMinute(ratePerMinute)} />
        {/* X147: previsão de término — só com base real do servidor (sem fallback "—"). */}
        {estimatedEnd && <MetaRow label="Previsão de término" value={fmtDateTime(estimatedEnd)} />}
        {/* X148: o veredito do motor, quando ele existe. Sem sinal (null) a linha não
            aparece — nunca "—" fingindo medição. */}
        {motor && (
          <MetaRow
            label="Motor de envio"
            value={
              motor.state === 'stalled' ? 'Relatou a campanha parada'
                : motor.state === 'error' ? 'Última rodada falhou'
                  : 'Rodando'
            }
          />
        )}
        <MetaRow label="Iniciado em" value={startedAt ? fmtDateTime(startedAt) : '—'} />
      </div>
    </RailCard>
  );
}
