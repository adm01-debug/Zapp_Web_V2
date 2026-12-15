import { Gauge, AlertCircle } from 'lucide-react';
import { DashboardCard, SectionHeader } from '../overview/DashboardCard';
import { useSLOLatency, type SLOLatencyDay } from '@/hooks/sla/useSLOLatency';
import { appDayKeyLabel } from '@/lib/localDay';
import { getSLARateTone, SLA_RATE_TEXT_CLASS, type SLARateTone } from './slaRate';
import { formatSegundos } from '@/lib/formatDuration';

function cnBar(tone: SLARateTone): string {
  if (tone === 'success') return 'h-full rounded-full bg-dash-green';
  if (tone === 'warning') return 'h-full rounded-full bg-dash-amber';
  return 'h-full rounded-full bg-dash-red';
}

function Linha({ dia }: { dia: SLOLatencyDay }) {
  const tone = getSLARateTone(dia.dentroDoPrazoPct);
  const largura = Math.max(0, Math.min(100, dia.dentroDoPrazoPct));
  return (
    <div
      data-testid="slo-latencia-linha"
      className="grid grid-cols-[48px_1fr_58px_58px_64px] items-center gap-2 text-xs"
    >
      <span className="text-muted-foreground tabular-nums">{appDayKeyLabel(dia.dia)}</span>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div
          className={cnBar(tone)}
          style={{ width: `${largura}%` }}
          aria-hidden
        />
      </div>
      <span className="text-right tabular-nums text-muted-foreground" title="Mediana">
        {formatSegundos(dia.latenciaP50S)}
      </span>
      <span className="text-right tabular-nums text-muted-foreground" title="Percentil 90">
        {formatSegundos(dia.latenciaP90S)}
      </span>
      <span className={`text-right tabular-nums font-semibold ${SLA_RATE_TEXT_CLASS[tone]}`}>
        {dia.dentroDoPrazoPct.toFixed(1).replace('.', ',')}%
      </span>
    </div>
  );
}

/**
 * OBS-2 — latência de 1ª resposta por dia (view `slo_inbound_latency_daily`).
 * Mostra dias recentes primeiro; os 3 estados (dados, sem dados, erro) são distintos.
 */
export function SLOLatencyCard({ days }: { days?: number }) {
  const { data, isLoading, isError } = useSLOLatency(days);
  const linhas = [...(data ?? [])].reverse();
  const ultimo = linhas[0];

  return (
    <DashboardCard testid="slo-latencia-card" variant="comfortable">
      <SectionHeader
        icon={Gauge}
        title="Latência de 1ª resposta"
        subtitle="Por dia: mediana e p90 do tempo até a 1ª resposta, e o % dentro do prazo."
        tileSize={44}
        right={
          ultimo ? (
            <span className="text-xs text-muted-foreground tabular-nums">
              {ultimo.respondidas} conversa(s) respondida(s) no último dia
            </span>
          ) : null
        }
      />
      {isError ? (
        <div data-testid="slo-latencia-erro" className="flex items-start gap-2 py-3 text-sm text-destructive">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>Não foi possível carregar a latência diária. Isto é falha de consulta, não ausência de dado.</span>
        </div>
      ) : isLoading ? (
        <div data-testid="slo-latencia-carregando" className="space-y-2 py-2">
          {[0, 1, 2].map(i => <div key={i} className="h-2 rounded-full bg-muted animate-pulse" />)}
        </div>
      ) : linhas.length === 0 ? (
        <p data-testid="slo-latencia-sem-dados" className="py-3 text-sm text-muted-foreground">
          Nenhuma conversa com 1ª resposta medida no período.
        </p>
      ) : (
        <div className="space-y-2 pt-2">
          <div className="grid grid-cols-[48px_1fr_58px_58px_64px] gap-2 text-[11px] uppercase tracking-wide text-muted-foreground/80">
            <span>Dia</span>
            <span>% no prazo</span>
            <span className="text-right">p50</span>
            <span className="text-right">p90</span>
            <span className="text-right">no prazo</span>
          </div>
          {linhas.map(dia => <Linha key={dia.dia} dia={dia} />)}
        </div>
      )}
    </DashboardCard>
  );
}
