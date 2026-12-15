/**
 * Aba "Envio" da Supervisão — saúde do disparo de mensagens.
 *
 * Fecha a lacuna de UI da RPC `public.get_send_metrics`: ela existe em produção
 * (SECURITY DEFINER, `is_admin_or_supervisor`) e nenhuma tela a chamava, então
 * "o WhatsApp está falhando" só dava para checar conversa por conversa. Aqui
 * aparecem quantas mensagens saíram, quantas falharam, a taxa de falha, a média
 * de tentativas, a latência p95, os códigos de erro do provedor e a quebra por
 * conexão — sem telefone de cliente, porque a RPC não devolve número.
 */
import { AlertTriangle, Loader2, RefreshCw, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  JANELAS_ENVIO,
  LIMIAR_TAXA_FALHA,
  useSendMetrics,
  type JanelaEnvio,
} from '@/hooks/system/useSendMetrics';
import { useState } from 'react';

const ROTULO_JANELA: Record<JanelaEnvio, string> = {
  '24h': 'Últimas 24 horas',
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
};

const numero = new Intl.NumberFormat('pt-BR');

function porcentagem(taxa: number): string {
  return `${(taxa * 100).toFixed(1).replace('.', ',')}%`;
}

function latencia(ms: number | null): string {
  if (ms === null) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
}

function Kpi({
  rotulo,
  valor,
  detalhe,
  destaque,
  testid,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string;
  destaque?: boolean;
  testid: string;
}) {
  return (
    <div className="rounded-lg border border-border/50 p-3">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p
        className={`text-2xl font-bold ${destaque ? 'text-[hsl(var(--destructive-text))]' : ''}`}
        data-testid={testid}
      >
        {valor}
      </p>
      {detalhe ? <p className="text-xs text-muted-foreground">{detalhe}</p> : null}
    </div>
  );
}

export function SendHealthPanel() {
  const [janela, setJanela] = useState<JanelaEnvio>('24h');
  const { data, loading, isError, error, refetch } = useSendMetrics(janela);

  const acimaDoLimiar = data !== null && data.failureRate > LIMIAR_TAXA_FALHA;

  return (
    <Card className="border-border/50" data-testid="saude-envio">
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle as="h2" className="flex items-center gap-2 text-lg">
              <Send className="h-5 w-5 text-whatsapp" aria-hidden="true" />
              Saúde de envio
            </CardTitle>
            <CardDescription>
              Contado no banco a partir das mensagens de saída. Sem telefone de cliente.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select value={janela} onValueChange={valor => setJanela(valor as JanelaEnvio)}>
              <SelectTrigger className="w-44" aria-label="Período do envio">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(JANELAS_ENVIO) as JanelaEnvio[]).map(chave => (
                  <SelectItem key={chave} value={chave}>
                    {ROTULO_JANELA[chave]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              onClick={refetch}
              disabled={loading}
              aria-label="Atualizar saúde de envio"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="saude-envio-carregando">
            {[0, 1, 2, 3].map(i => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div
            role="alert"
            data-testid="saude-envio-erro"
            className="flex flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium">Não foi possível ler a saúde de envio.</p>
                {error?.message ? <p className="text-xs text-muted-foreground">{error.message}</p> : null}
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={refetch}>
              Tentar de novo
            </Button>
          </div>
        ) : data === null || data.totals.total === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="saude-envio-vazio">
            Nenhuma mensagem de saída neste período.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="saude-envio-kpis">
              <Kpi
                rotulo="Entregues"
                valor={numero.format(data.totals.delivered + data.totals.read)}
                detalhe={`${numero.format(data.totals.total)} no total`}
                testid="saude-envio-entregues"
              />
              <Kpi
                rotulo="Falhas"
                valor={numero.format(data.totals.failed)}
                detalhe={`taxa de ${porcentagem(data.failureRate)}`}
                destaque={acimaDoLimiar}
                testid="saude-envio-falhas"
              />
              <Kpi
                rotulo="Em envio"
                valor={numero.format(data.totals.sending)}
                detalhe={`${data.avgAttempts.toFixed(1).replace('.', ',')} tentativa(s) por mensagem`}
                testid="saude-envio-em-envio"
              />
              <Kpi
                rotulo="Latência p95"
                valor={latencia(data.latencyP95Ms)}
                detalhe="do envio até a confirmação"
                testid="saude-envio-p95"
              />
            </div>

            {acimaDoLimiar ? (
              <div
                role="alert"
                data-testid="saude-envio-alerta"
                className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm"
              >
                Taxa de falha em {porcentagem(data.failureRate)} — acima do limite de{' '}
                {porcentagem(LIMIAR_TAXA_FALHA)}. Veja abaixo qual conexão e qual erro concentram as falhas.
              </div>
            ) : null}

            {data.byConnection.length > 0 ? (
              <div data-testid="saude-envio-conexoes">
                <h3 className="mb-2 text-sm font-semibold">Por conexão</h3>
                <ul className="space-y-1">
                  {data.byConnection.map((conexao, i) => (
                    <li
                      key={conexao.connection_id ?? `sem-conexao-${i}`}
                      className="flex items-center justify-between gap-2 rounded border border-border/40 px-3 py-2 text-sm"
                    >
                      <span className="truncate">{conexao.connection_name ?? 'Sem conexão'}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-muted-foreground">{numero.format(conexao.total)} envios</span>
                        <Badge variant={conexao.failed > 0 ? 'destructive' : 'outline'}>
                          {numero.format(conexao.failed)} falhas
                        </Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {data.topErrors.length > 0 ? (
              <div data-testid="saude-envio-erros">
                <h3 className="mb-2 text-sm font-semibold">Erros do provedor</h3>
                <ul className="space-y-1">
                  {data.topErrors.map(erro => (
                    <li
                      key={erro.error_code}
                      className="flex items-center justify-between gap-2 rounded border border-border/40 px-3 py-2 text-sm"
                    >
                      <code className="truncate">{erro.error_code}</code>
                      <span className="shrink-0 text-muted-foreground">{numero.format(erro.count)}x</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
