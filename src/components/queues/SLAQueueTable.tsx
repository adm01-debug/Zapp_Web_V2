import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Timer, MessageSquare } from 'lucide-react';
import { getRateBadge } from './slaRateBadge';

interface QueueData {
  queueId: string;
  queueName: string;
  overallRate: number;
  firstResponse: { rate: number; onTime: number; total: number; pending: number };
}

interface SLAQueueTableProps {
  queues: QueueData[];
}

/**
 * DASH-022 (eixo fila) — SLA de 1ª resposta por FILA do instante do fato.
 *
 * A RPC já devolvia a fila do evento (`sla_first_response_by_actor.queue_id`),
 * mas nenhuma tela consumia: o painel só mostrava o eixo agente. A fila exibida
 * aqui é a que estava com a conversa quando a primeira resposta saiu, não a fila
 * atual do contato — por isso a contagem pode divergir de "conversas por fila".
 */
export function SLAQueueTable({ queues = [] }: Partial<SLAQueueTableProps> = {}) {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5" />
          SLA por Fila
        </CardTitle>
      </CardHeader>
      <CardContent>
        {queues.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10">
            <div className="w-14 h-14 rounded-full bg-muted/50 flex items-center justify-center mb-4">
              <MessageSquare className="w-7 h-7 text-muted-foreground/40" />
            </div>
            <p className="font-medium text-foreground mb-1">Sem dados de filas</p>
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              As filas aparecem aqui quando houver conversa com SLA e fila identificada.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {queues.map(queue => (
              <div
                key={queue.queueId}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium truncate">{queue.queueName}</p>
                    {queue.hasSample ? (
                      <Badge className={getRateBadge(queue.rate)}>{queue.rate.toFixed(0)}% SLA</Badge>
                    ) : (
                      <Badge variant="secondary">Sem amostra</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-6 gap-y-1 mt-2 text-sm">
                    <div className="flex items-center gap-2">
                      <Timer className="h-4 w-4 text-info" />
                      <span className="text-muted-foreground">1ª Resposta:</span>
                      <span className={queue.firstResponse.rate >= 90 ? 'text-success' : queue.firstResponse.rate >= 70 ? 'text-warning' : 'text-destructive'}>
                        {queue.firstResponse.rate.toFixed(0)}%
                      </span>
                      <span className="text-muted-foreground">({queue.firstResponse.onTime}/{queue.firstResponse.total})</span>
                    </div>
                    {queue.firstResponse.pending > 0 && (
                      <span className="text-muted-foreground">
                        {queue.firstResponse.pending} sem desfecho de 1ª resposta
                      </span>
                    )}
                    <span className="text-muted-foreground">
                      {queue.onTime} de {queue.evaluated} dentro do prazo
                    </span>
                    {queue.pending > 0 && (
                      <span className="text-muted-foreground">{queue.pending} ainda sem resposta</span>
                    )}
                  </div>
                </div>

                <div className="hidden md:block w-32">
                  <Progress value={queue.overallRate} aria-label={`Taxa de SLA da fila ${queue.queueName}`} className="h-2" />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
