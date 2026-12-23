import { Layers } from 'lucide-react';
import { DashboardCard, SectionHeader, Pill } from '../overview/DashboardCard';
import { getSLARateTone, getSLARateLabel, SLA_RATE_TEXT_CLASS, SLA_RATE_BG_CLASS } from './slaRate';
import type { QueueSLARow } from '@/hooks/sla/useSLAByQueue';

interface SLAByQueueTableProps {
  rows: QueueSLARow[];
  loading?: boolean;
}

/**
 * DASH-022 (eixo fila): a RPC Já devolve `queue_id` do instante do fato; até aqui
 * nenhuma tela consumia. Mostrar por fila responde "qual fila está estourando o SLA",
 * pergunta que a tabela por agente não responde quando a conversa passou por várias mãos.
 */
export function SLAByQueueTable({ rows, loading = false }: SLAByQueueTableProps) {
  return (
    <DashboardCard testid="sla-queue-table-card" variant="comfortable">
      <SectionHeader
        icon={Layers}
        title="SLA por Fila"
        subtitle="1ª resposta pela fila do instante do fato, não pela fila atual do contato."
        tileSize={44}
        size="lg"
      />

      {loading && rows.length === 0 ? (
        <div className="space-y-2 py-4" role="status" aria-live="polite">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 rounded-lg bg-muted/40" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-1 py-10 text-center">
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
              {rows.map((fila) => {
                const tone = getSLARateTone(fila.rate);
                return (
                  <tr key={fila.queueId ?? 'sem-fila'} className="h-14 border-t border-border/50">
                    <td className="pr-2">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full bg-muted"
                          style={fila.queueColor ? { backgroundColor: fila.queueColor } : undefined}
                        />
                        <span className="text-sm font-medium text-foreground truncate">{fila.queueName}</span>
                      </div>
                    </td>
                    <td className={`pr-2 text-sm font-bold tabular-nums ${fila.hasSample ? SLA_RATE_TEXT_CLASS[tone] : 'text-muted-foreground'}`}>
                      {fila.hasSample ? `${Math.round(fila.rate)}%` : '—'}
                    </td>
                    <td className="pr-2 text-foreground-secondary tabular-nums">{fila.onTime}</td>
                    <td className="pr-2 text-foreground-secondary tabular-nums">{fila.breached}</td>
                    <td className="pr-2 text-foreground-secondary tabular-nums">{fila.pending}</td>
                    <td className="pr-2">
                      <div className="w-[140px] h-2 rounded-full bg-muted/50 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${SLA_RATE_BG_CLASS[tone]}`}
                          style={{ width: `${fila.hasSample ? Math.min(fila.rate, 100) : 0}%` }}
                        />
                      </div>
                    </td>
                    <td>
                      {fila.hasSample ? (
                        <Pill
                          label={getSLARateLabel(fila.rate)}
                          tone={tone === 'success' ? 'success' : tone === 'warning' ? 'warning' : 'danger'}
                        />
                      ) : (
                        <Pill label="Sem amostra" tone="muted" />
                      )}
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
