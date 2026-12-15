import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Timer, Layers } from 'lucide-react';

const getRateColor = (rate: number) => {
  if (rate >= 90) return 'text-success';
  if (rate >= 70) return 'text-warning';
  return 'text-destructive';
};

const getRateBadge = (rate: number) => {
  if (rate >= 90) return 'bg-success/10 text-success';
  if (rate >= 70) return 'bg-warning/10 text-[hsl(var(--warning-text))]';
  return 'bg-destructive/10 text-[hsl(var(--destructive-text))]';
};

export interface QueueSLARow {
  queueId: string;
  queueName: string;
  overallRate: number;
  firstResponse: { rate: number; onTime: number; total: number; pending: number };
}

interface SLAQueueTableProps {
  queues: QueueSLARow[];
}

/**
 * DASH-022 — eixo FILA do SLA de 1ª resposta.
 *
 * O eixo agente (`SLAAgentTable`) já respondia "quem"; faltava "em qual fila". A fila
 * mostrada é a do INSTANTE do fato, não a fila atual do contato: a RPC
 * `sla_first_response_by_actor` devolve `queue_id` por linha, e a tela agrega. Sem
 * isso, mover uma conversa de fila reescrevia a produtividade passada da fila anterior.
 */
export function SLAQueueTable({ queues }: SLAQueueTableProps) {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Layers className="h-5 w-5" />
          SLA por Fila
        </CardTitle>
      </CardHeader>
      <CardContent>
        {queues.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12">
            <div className="w-14 h-14 rounded-full bg-muted/50 flex items-center justify-center mb-4">
              <Layers className="w-7 h-7 text-muted-foreground/40" />
            </div>
            <p className="font-medium text-foreground mb-1">Sem dados de filas</p>
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              Métricas por fila aparecerão quando conversas com SLA forem atendidas dentro de uma fila.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {queues.map((queue, index) => (
              <motion.div
                key={queue.queueId || queue.queueName}
                initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.1 }}
                className="flex items-center gap-4 p-4 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium truncate">{queue.queueName}</p>
                    <Badge className={getRateBadge(queue.overallRate)}>{queue.overallRate.toFixed(0)}% SLA</Badge>
                  </div>
                  <div className="flex gap-6 mt-2 text-sm">
                    <div className="flex items-center gap-2">
                      <Timer className="h-4 w-4 text-info" />
                      <span className="text-muted-foreground">1ª Resposta:</span>
                      <span className={getRateColor(queue.firstResponse.rate)}>{queue.firstResponse.rate.toFixed(0)}%</span>
                      <span className="text-muted-foreground">({queue.firstResponse.onTime}/{queue.firstResponse.total})</span>
                    </div>
                    {queue.firstResponse.pending > 0 && (
                      <span className="text-muted-foreground">{queue.firstResponse.pending} pendente(s)</span>
                    )}
                  </div>
                </div>

                <div className="hidden md:block w-32">
                  <Progress value={queue.overallRate} aria-label={`Taxa de SLA da fila ${queue.queueName}`} className="h-2" />
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}