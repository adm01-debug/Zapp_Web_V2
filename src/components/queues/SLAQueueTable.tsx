import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, MessageSquare, RefreshCw, Timer } from 'lucide-react';
import { SEM_FILA, type QueueSLARow } from '@/hooks/sla/useSLAByQueue';
import { getRateBadge } from './slaRateBadge';

interface SLAQueueTableProps {
  queues: QueueSLARow[];
  loading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
}

/**
 * DASH-022 (eixo fila): SLA de 1ª resposta por FILA do instante do fato.
 *
 * A RPC `sla_first_response_by_actor` já devolvia a fila do evento, mas nenhuma tela a
 * consumia: o painel só mostrava o eixo agente. A fila exibida é a que estava com a conversa
 * quando a primeira resposta saiu, não a fila atual do contato; por isso a contagem pode
 * divergir de "conversas por fila".
 */
export function SLAQueueTable({ queues, loading = false, isError = false, onRetry }: SLAQueueTableProps) {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5" aria-hidden="true" />
          SLA por Fila
        </CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3" role="status" aria-label="Carregando SLA por fila">
            {[1, 2].map(i => <Skeleton key={i} className="h-16" />)}
          </div>
        ) : isError ? (
          <div role="alert" className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <AlertCircle className="h-7 w-7 text-destructive" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">Não foi possível carregar o SLA por fila.</p>
            {onRetry && (
              <Button variant="outline" size="sm" className="gap-2" onClick={onRetry}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Tentar de novo
              </Button>
            )}
          </div>
        ) : queues.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <p className="font-medium text-foreground mb-1">Sem dados de filas</p>
            <p className="text-sm text-muted-foreground max-w-sm">Nenhuma conversa com SLA neste período.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {queues.map(queue => (
              <div
                key={queue.queueId ?? SEM_FILA}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium truncate">{queue.queueName}</p>
                    {queue.hasSample ? (
                      <Badge className={getRateBadge(queue.rate)}>{queue.rate.toFixed(0)}% SLA</Badge>
                    ) : (
                      <Badge variant="outline">Sem amostra</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-6 gap-y-1 mt-2 text-sm text-muted-foreground">
                    <span className="flex items-center gap-2">
                      <Timer className="h-4 w-4 text-info" aria-hidden="true" />
                      1ª resposta no prazo: {queue.onTime} de {queue.evaluated}
                    </span>
                    {queue.pending > 0 && <span>{queue.pending} ainda sem resposta</span>}
                  </div>
                </div>
                {queue.hasSample && (
                  <div className="hidden md:block w-32">
                    <Progress value={queue.rate} aria-label={`Taxa de SLA da fila ${queue.queueName}`} className="h-2" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
