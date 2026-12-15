import { Layers } from 'lucide-react';
import { DashboardCard, SectionHeader, Pill } from '../overview/DashboardCard';
import { getSLARateTone, getSLARateLabel, SLA_RATE_TEXT_CLASS, SLA_RATE_BG_CLASS } from './slaRate';

export interface QueueSLARow {
  queueId: string | null;
  queueName: string;
  overallRate: number;
  firstResponse: { onTime: number; breached: number; pending: number };
}

interface SLAQueueTableProps {
  queues: QueueSLARow[];
}

/**
 * DASH-022 (eixo fila): o SLA de 1ª resposta por fila DO FATO. Uma conversa que entrou pela
 * fila Comercial e foi transferida para Vendas continua contando na Comercial — a régua é a
 * mesma do eixo agente (autoria no instante da 1ª resposta), não a fila atual do contato.
 */
export function SLAQueueTable({ queues }: SLAQueueTableProps) {
  return (
    <DashboardCard testid="sla-queue-table-card" variant="comfortable">
      <SectionHeader
        icon={Layers}
        title="SLA por Fila"
        subtitle="Na fila em que a conversa estava quando a 1ª resposta saiu."
        tileSize={44}
        size="lg"
      />

      {queues.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-1 py-10 text-center" data-testid="sla-queue-vazio">
          <Layers className="w-8 h-8 text-muted-foreground/40" />
          <p className="text-[13px] font-medium text-foreground">Sem filas no período</p>
          <p className="text-xs text-muted-foreground">Nenhuma conversa com 1ª resposta avaliada por fila</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table-auto w-full text-[13px]">
            <thead>
              <tr className="text-left">
                <th className="pb-3 text-xs font-semibold text-muted-foreground pt-0">Fila</th>
                <th className="pb-3 text-xs font-semibold text-muted-foreground">SLA</th>
                <th className="pb-3 text-xs font-semibold text-muted-foreground">No Prazo</th>
                <th className="pb-3 text-xs font-semibold text-muted-foreground">Violações</th>
                <th className="pb-3 text-xs font-semibold text-muted-foreground">Aguardando</th>
                <th className="pb-3 text-xs font-semibold text-muted-foreground">Progresso</th>
                <th className="pb-3 text-xs font-semibold text-muted-foreground">Status</th>
              </tr>
            </thead>
            <tbody>
              {queues.map((queue) => {
                const tone = getSLARateTone(queue.overallRate);
                return (
                  <tr key={queue.queueId ?? 'sem-fila'} className="h-14 border-t border-border/50" data-testid="sla-queue-row">
                    <td className="pr-2 text-sm font-medium text-foreground truncate">{queue.queueName}</td>
                    <td className={`pr-2 text-sm font-bold tabular-nums ${SLA_RATE_TEXT_CLASS[tone]}`}>{Math.round(queue.overallRate)}%</td>
                    <td className="pr-2 text-foreground-secondary tabular-nums">{queue.firstResponse.onTime}</td>
                    <td className="pr-2 text-foreground-secondary tabular-nums">{queue.firstResponse.breached}</td>
                    <td className="pr-2 text-foreground-secondary tabular-nums">{queue.firstResponse.pending}</td>
                    <td className="pr-2">
                      <div className="w-[175px] h-2 rounded-full bg-muted/50 overflow-hidden">
                        <div className={`h-full rounded-full ${SLA_RATE_BG_CLASS[tone]}`} style={{ width: `${Math.min(queue.overallRate, 100)}%` }} />
                      </div>
                    </td>
                    <td>
                      <Pill label={getSLARateLabel(queue.overallRate)} tone={tone === 'success' ? 'success' : tone === 'warning' ? 'warning' : 'danger'} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </DashboardCard>
  );
}
