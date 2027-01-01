import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw, Timer } from 'lucide-react';
import type { PeriodFilter } from '@/hooks/sla/useSLAMetrics';
import { useSLAConversasAguardando, type ConversaAguardando } from '@/hooks/sla/useSLAConversasAguardando';
import { formatSegundos } from '@/lib/formatDuration';

interface SLAConversasAguardandoPanelProps {
  period?: PeriodFilter;
  periodLabel?: string;
}

function rotuloTempo(segundos: number): string {
  return formatSegundos(Math.max(0, Math.floor(segundos)));
}

/**
 * E440 · "quem espera resposta agora": lista as conversas com ciclo de primeira resposta em
 * aberto (`sla_conversas_aguardando`), uma linha por conversa, e a espera de cada uma.
 *
 * Falha de leitura NUNCA vira lista vazia nem "0 esperando": mostra o erro e o botão de tentar
 * de novo. A contagem exibida é a das linhas que o banco devolveu — a mesma medição do card de
 * pendentes, por isso os dois números precisam bater.
 */
export function SLAConversasAguardandoPanel({ period = 'all', periodLabel }: SLAConversasAguardandoPanelProps) {
  const { data, loading, isError, refetch } = useSLAConversasAguardando(period);
  const lista: ConversaAguardando[] = data;
  const total = lista.length;

  return (
    <Card className="rounded-2xl shadow-sm" data-testid="sla-conversas-aguardando">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Timer className="h-5 w-5" />
          Quem espera resposta agora
          {!loading && !isError && (
            <span className="ml-auto text-sm font-normal text-muted-foreground" data-testid="sla-aguardando-total">
              {total === 0 ? 'Nenhuma conversa esperando' : `${total} ${total === 1 ? 'conversa esperando' : 'conversas esperando'}`}
            </span>
          )}
        </CardTitle>
        {periodLabel && (
          <p className="text-xs text-muted-foreground">Conversas abertas no período: {periodLabel}</p>
        )}
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2" data-testid="sla-aguardando-carregando">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : isError ? (
          <div className="flex flex-col items-start gap-3 py-4 text-destructive" role="alert" data-testid="sla-aguardando-erro">
            <p className="flex items-center gap-2 text-sm font-medium">
              <AlertCircle className="h-4 w-4" />
              Não foi possível medir quem está esperando resposta. Isto não quer dizer que ninguém esteja esperando.
            </p>
            <Button variant="outline" size="sm" className="gap-2" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" />
              Tentar de novo
            </Button>
          </div>
        ) : total === 0 ? (
          <p className="py-4 text-sm text-muted-foreground" data-testid="sla-aguardando-vazio">
            Nenhuma conversa aguardando primeira resposta neste período.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label="Conversas aguardando primeira resposta">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Contato</th>
                  <th className="py-2 font-medium">Esperando há</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((c) => (
                  <tr key={c.slaId} className="border-b border-border/50" data-testid={`sla-aguardando-linha-${c.contactId}`}>
                    <td className="py-2 pr-4 text-foreground">{c.contactName || 'Contato sem nome'}</td>
                    <td className="py-2 text-foreground" title={c.waitingSince ?? undefined}>
                      {rotuloTempo(c.waitingSeconds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}