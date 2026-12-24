import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { KeyRound, RefreshCw, Loader2, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  useWebhookAuthEvents,
  type WebhookAuthWindow,
} from '@/hooks/monitoring/useWebhookAuthEvents';

/**
 * Falhas de autenticação REJEITADAS PELO WEBHOOK da Evolution, contadas no banco
 * (`webhook_auth_event_series`, ver `useWebhookAuthEvents`).
 *
 * Diferença para a aba de eventos de autenticação por instância: aquela conta o
 * check de saúde que encontra a credencial caída; esta conta cada requisição que
 * a Evolution mandou e o webhook recusou (token ausente/divergente, instância
 * desconhecida, HMAC inválido). Antes da E021 a recusa morria no log e ninguém
 * via — era a instância apontando para o webhook com o token velho.
 *
 * Quando a janela passa do limiar (`ops_alert_thresholds.webhook_auth_falhas`)
 * o banco já abriu alerta na war room; a tela mostra o mesmo limiar para o
 * operador entender por que o alerta disparou.
 */
const JANELAS: Array<{ valor: WebhookAuthWindow; rotulo: string }> = [
  { valor: 24, rotulo: '24 h' },
  { valor: 168, rotulo: '7 dias' },
];

function relativo(timestamp: string): string {
  return formatDistanceToNow(new Date(timestamp), { addSuffix: true, locale: ptBR });
}

function Contador({
  rotulo,
  valor,
  tom,
}: {
  rotulo: string;
  valor: number;
  tom: 'ruim' | 'atencao' | 'neutro';
}) {
  return (
    <div className="space-y-0.5">
      <p className="text-3xs uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p
        className={cn(
          'text-lg font-semibold tabular-nums',
          valor === 0
            ? 'text-muted-foreground'
            : tom === 'ruim'
              ? 'text-destructive'
              : tom === 'atencao'
                ? 'text-amber-500'
                : 'text-foreground',
        )}
      >
        {valor}
      </p>
    </div>
  );
}

export function MonitoringWebhookAuthEvents() {
  const {
    serie,
    motivos,
    instancias,
    janela,
    setJanela,
    isLoading,
    isFetching,
    vazio,
    errorMessage,
    lastUpdated,
    refetch,
  } = useWebhookAuthEvents();

  const acimaDoLimiar = serie.limiar > 0 && serie.total >= serie.limiar;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            Credenciais recusadas pelo webhook
          </CardTitle>
          <CardDescription>
            Requisições que chegaram à Evolution com token errado, ausente ou assinatura inválida.
            O corpo da mensagem e o token nunca são gravados.
          </CardDescription>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {JANELAS.map((opcao) => (
            <Button
              key={opcao.valor}
              size="sm"
              variant={janela === opcao.valor ? 'secondary' : 'ghost'}
              className="h-7 px-2 text-xs"
              aria-pressed={janela === opcao.valor}
              onClick={() => setJanela(opcao.valor)}
            >
              {opcao.rotulo}
            </Button>
          ))}
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            aria-label="Atualizar falhas de autenticação do webhook"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn('w-3.5 h-3.5', isFetching && 'motion-safe:animate-spin')} />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {errorMessage && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-destructive/30 bg-destructive/5 text-sm text-destructive"
          >
            {errorMessage}
          </div>
        )}

        {isLoading && !errorMessage && (
          <div
            role="status"
            aria-label="Carregando credenciais recusadas"
            className="py-8 text-center text-sm text-muted-foreground"
          >
            <Loader2 className="w-5 h-5 mx-auto mb-2 motion-safe:animate-spin" />
            Carregando credenciais recusadas…
          </div>
        )}

        {!isLoading && !errorMessage && vazio && (
          <div className="py-8 text-center">
            <ShieldAlert className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">
              Nenhuma credencial recusada nos últimos {janela === 24 ? '24 h' : '7 dias'}.
            </p>
          </div>
        )}

        {!isLoading && !errorMessage && !vazio && (
          <>
            <div className="flex flex-wrap items-end gap-6">
              <Contador rotulo="Recusas no período" valor={serie.total} tom="ruim" />
              <Contador rotulo="Limiar de alerta" valor={serie.limiar} tom="neutro" />
              <div className="space-y-0.5">
                <p className="text-3xs uppercase tracking-wide text-muted-foreground">Situação</p>
                <Badge variant={acimaDoLimiar ? 'destructive' : 'secondary'}>
                  {acimaDoLimiar ? 'Acima do limiar' : 'Dentro do limiar'}
                </Badge>
              </div>
              {lastUpdated && !isFetching && (
                <p className="text-3xs text-muted-foreground tabular-nums">
                  Atualizado {relativo(lastUpdated.toISOString())}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <section aria-label="Por motivo">
                <h4 className="text-xs font-medium text-muted-foreground mb-2">Por motivo</h4>
                <ul className="space-y-1">
                  {motivos.map((linha) => (
                    <li key={linha.motivo} className="flex items-center justify-between text-sm">
                      <span className="truncate">{linha.motivo}</span>
                      <span className="font-medium tabular-nums">{linha.total}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section aria-label="Por instância">
                <h4 className="text-xs font-medium text-muted-foreground mb-2">Por instância</h4>
                <ul className="space-y-1">
                  {instancias.map((linha) => (
                    <li
                      key={linha.instance || 'sem-instancia'}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="truncate">
                        {linha.instance || '— sem instância identificada'}
                      </span>
                      <span className="font-medium tabular-nums">{linha.total}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}