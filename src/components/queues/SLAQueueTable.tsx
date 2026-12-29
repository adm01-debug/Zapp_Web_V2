import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { MessageSquare, RefreshCw, Timer } from 'lucide-react';
import { getRateBadge } from './slaRateBadge';
import type { QueueSLARow } from '@/hooks/sla/useSLAByQueue';

interface SLAQueueTableProps {
  queues?: QueueSLARow[];
  loading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
}

/**
 * DASH-022 (eixo fila) — SLA de 1ª resposta por FILA do instante do fato.
 *
 * A RPC já devolvia a fila do evento (`sla_first_response_by_actor.queue_id`),
 * mas nenhuma tela consumia: o painel só mostrava o eixo agente. A fila exibida
 * aqui é a que estava com a conversa quando a primeira resposta saiu, não a fila
 * atual do contato — por isso a contagem pode divergir de "conversas por fila".
 *
 * Fila só com conversas ainda sem resposta não tem amostra: mostrar 0% nela
 * faria parecer descumprimento de prazo o que é apenas falta de desfecho.
 */
export function SLAQueueTable({ queues = [], loading = false, isError = false, onRetry }: SLAQueueTableProps) {
  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5" />
          SLA por Fila
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isError ? (
          <div className="flex flex-col items-center justify-center py-10">
            <p className="font-medium text-foreground mb-1">Não foi possível ler o SLA por fila</p>
            <p className="text-sm text-muted-foreground text-center max-w-sm mb-4">
              A leitura falhou. Os números antigos não substituem os atuais.
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 text-sm px-3 py-2 rounded-md bg-primary text-primary-foreground"
              >
                <RefreshCw className="h-4 w-4" />
                Tentar de novo
              </button>
            )}
          </div>
        ) : loading ? (
          <div className="flex flex-col items-center justify-center py-10">
            <p className="text-sm text-muted-foreground">Carregando SLA por fila…</p>
          </div>
        ) : queues.length === 0 ? (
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
                      <span className="text-muted-foreground">
                        {queue.hasSample ? `${queue.onTime} de ${queue.evaluated} dentro do prazo` : 'Nenhuma conversa avaliada'}
                      </span>
                    </div>
                    {queue.breached > 0 && (
                      <span className="text-muted-foreground">{queue.breached} fora do prazo</span>
                    )}
                    {queue.pending > 0 && (
                      <span className="text-muted-foreground">{queue.pending} ainda sem resposta</span>
                    )}
                  </div>
                </div>

                <div className="hidden md:block w-32">
                  <Progress
                    value={queue.hasSample ? queue.rate : 0}
                    aria-label={`Taxa de SLA da fila ${queue.queueName}`}
                    className="h-2"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
