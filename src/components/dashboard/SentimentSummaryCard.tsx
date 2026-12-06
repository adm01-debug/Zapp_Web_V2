import { Activity, ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSentimentSummary } from '@/hooks/analytics/useSentimentSummary';

/**
 * Resumo do período calculado no banco (`ai_sentiment_summary`), com a
 * comparação contra o período anterior de mesmo tamanho — o número que a tela
 * de sentimento não tinha: dizia quantas análises houve, nunca se piorou ou
 * melhorou em relação ao bloco anterior.
 */

/** Variação percentual; `null` quando não há base anterior para comparar. */
function variacao(atual: number, anterior: number | null | undefined): number | null {
  if (anterior === null || anterior === undefined || anterior === 0) return null;
  return Math.round(((atual - anterior) / anterior) * 100);
}

function Delta({ valor, rotulo }: { valor: number | null; rotulo: string }) {
  if (valor === null) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Minus className="h-3 w-3" aria-hidden="true" />
        sem base anterior
      </span>
    );
  }
  const subiu = valor > 0;
  const parado = valor === 0;
  const Icone = parado ? Minus : subiu ? ArrowUpRight : ArrowDownRight;
  const cor = parado ? 'text-muted-foreground' : subiu ? 'text-success' : 'text-[hsl(var(--destructive-text))]';
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${cor}`}>
      <Icone className="h-3 w-3" aria-hidden="true" />
      {valor > 0 ? `+${valor}%` : `${valor}%`} {rotulo}
    </span>
  );
}

export function SentimentSummaryCard({ days }: { days: number }) {
  const { data, loading, isError, error, dias, refetch } = useSentimentSummary(days);

  return (
    <Card className="border-border/50" data-testid="resumo-sentimento">
      <CardHeader className="pb-3">
        <CardTitle as="h2" className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
          Resumo do período
        </CardTitle>
        <CardDescription>
          Contado no banco, com o período anterior de {dias} {dias === 1 ? 'dia' : 'dias'} como comparação.
          Negativos incluem conversas críticas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-testid="resumo-sentimento-carregando">
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div role="alert" data-testid="resumo-sentimento-erro" className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">Não foi possível calcular o resumo do período.</p>
              {error?.message ? <p className="text-xs text-muted-foreground">{error.message}</p> : null}
            </div>
            <Button variant="outline" size="sm" onClick={refetch}>
              Tentar de novo
            </Button>
          </div>
        ) : data === null || data.total === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="resumo-sentimento-vazio">
            Nenhuma análise de sentimento neste período.
          </p>
        ) : (
          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-testid="resumo-sentimento-dados">
            <div>
              <dt className="text-xs text-muted-foreground">Análises</dt>
              <dd className="text-2xl font-bold" data-testid="resumo-sentimento-total">{data.total}</dd>
              <Delta valor={variacao(data.total, data.anterior?.total)} rotulo="vs. anterior" />
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Sentimento médio</dt>
              <dd className="text-2xl font-bold" data-testid="resumo-sentimento-media">
                {data.media === null ? '—' : `${data.media}%`}
              </dd>
              {data.media !== null && data.anterior?.media !== null && data.anterior?.media !== undefined ? (
                <span className="text-xs text-muted-foreground">
                  anterior: {data.anterior.media}%
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">sem base anterior</span>
              )}
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Distribuição</dt>
              <dd className="mt-1 flex flex-wrap gap-1" data-testid="resumo-sentimento-distribuicao">
                <Badge variant="outline" className="text-[hsl(var(--success))]">{data.positivos} pos.</Badge>
                <Badge variant="outline">{data.neutros} neu.</Badge>
                <Badge variant="outline" className="text-[hsl(var(--destructive-text))]">{data.negativos} neg.</Badge>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Áudios transcritos</dt>
              <dd className="text-2xl font-bold" data-testid="resumo-sentimento-transcricoes">{data.transcricoes}</dd>
              <Delta valor={variacao(data.transcricoes, data.anterior?.transcricoes)} rotulo="vs. anterior" />
            </div>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}
