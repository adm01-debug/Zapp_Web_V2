/**
 * Operação — os números que o banco já calculava e ninguém via.
 *
 * `public.ops_metrics` (volume por conexão, espera por fila) e
 * `public.get_send_metrics` (saúde do envio: falhas, tentativas, latência, erros do
 * provedor) existiam sem nenhuma tela: a resposta para "quanto tempo o cliente espera" e
 * "quanto do que saiu falhou" dependia de SQL.
 *
 * As duas RPCs exigem admin ou supervisor (42501) — a tela usa o mesmo filtro
 * (`isSupervisor`, que já inclui admin) em vez de mostrar erro de permissão.
 */
import { Activity, AlertCircle, Loader2, RefreshCw, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useUserRole } from '@/hooks/system/useUserRole';
import {
  JANELAS,
  formatarDuracao,
  formatarLatencia,
  formatarNumero,
  formatarTaxa,
  useOperacaoMetricas,
} from '@/hooks/operacao/operacaoMetricas';

function Estado({ erro, carregando, testIdBase, onTentarNovamente }: {
  erro: string | null;
  carregando: boolean;
  testIdBase: string;
  onTentarNovamente: () => void;
}) {
  if (erro) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center" data-testid={`${testIdBase}-erro`}>
        <AlertCircle aria-hidden="true" className="h-8 w-8 text-destructive" />
        <p role="alert" className="text-muted-foreground">{erro}</p>
        <Button variant="outline" onClick={onTentarNovamente}>Tentar novamente</Button>
      </div>
    );
  }
  if (carregando) {
    return (
      <div className="flex justify-center py-8" data-testid={`${testIdBase}-carregando`}>
        <Loader2 aria-hidden="true" className="h-8 w-8 text-muted-foreground motion-safe:animate-spin" />
      </div>
    );
  }
  return null;
}

function Indicador({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className="mt-1 text-xl font-semibold text-foreground">{valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-muted-foreground">{detalhe}</p>}
    </div>
  );
}

export function OperacaoView() {
  const { isSupervisor, loading: roleLoading } = useUserRole();
  const {
    janela, setJanela,
    ops, opsCarregando, opsErro,
    envio, envioCarregando, envioErro,
    recarregar,
  } = useOperacaoMetricas(!roleLoading && isSupervisor);

  if (roleLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="h-8 w-8 rounded-full border-4 border-primary border-t-transparent motion-safe:animate-spin" />
      </div>
    );
  }

  if (!isSupervisor) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="text-center">
          <Shield className="mx-auto mb-4 h-16 w-16 text-muted-foreground" />
          <h2 className="mb-2 text-xl font-semibold">Acesso Restrito</h2>
          <p className="text-muted-foreground">Você não tem permissão para acessar esta área.</p>
        </div>
      </div>
    );
  }

  const carregandoAlgo = opsCarregando || envioCarregando;

  return (
    <div className="w-full min-w-0 space-y-6 bg-background">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <Activity className="h-6 w-6 text-whatsapp" /> Operação
          </h1>
          <p className="text-muted-foreground">
            Volume por conexão, espera por fila e saúde do envio
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1" role="group" aria-label="Janela de tempo">
            {JANELAS.map(({ horas, label }) => (
              <Button
                key={horas}
                size="sm"
                variant={janela === horas ? 'default' : 'outline'}
                aria-pressed={janela === horas}
                onClick={() => setJanela(horas)}
              >
                {label}
              </Button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={() => void recarregar()} disabled={carregandoAlgo}>
            <RefreshCw className={carregandoAlgo ? 'mr-2 h-4 w-4 motion-safe:animate-spin' : 'mr-2 h-4 w-4'} />
            Atualizar
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Saúde do envio</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Estado erro={envioErro} carregando={envioCarregando} testIdBase="envio" onTentarNovamente={() => void recarregar()} />
          {!envioErro && !envioCarregando && envio && (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Indicador
                  titulo="Mensagens enviadas"
                  valor={formatarNumero(envio.totals.total)}
                  detalhe={`${formatarNumero(envio.totals.delivered)} entregues · ${formatarNumero(envio.totals.read)} lidas`}
                />
                <Indicador
                  titulo="Falhas"
                  valor={formatarNumero(envio.totals.failed)}
                  detalhe={`taxa de ${formatarTaxa(envio.failure_rate)}`}
                />
                <Indicador titulo="Latência p95" valor={formatarLatencia(envio.latency_p95_ms)} />
                <Indicador
                  titulo="Tentativas por mensagem"
                  valor={formatarNumero(envio.avg_attempts)}
                  detalhe={envio.totals.sending > 0 ? `${formatarNumero(envio.totals.sending)} em envio` : undefined}
                />
              </div>

              <div>
                <h3 className="mb-2 text-sm font-medium text-foreground">Erros do provedor</h3>
                {envio.top_errors.length === 0 ? (
                  <p className="text-sm text-muted-foreground" data-testid="envio-sem-erros">
                    Nenhum erro registrado nesta janela.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {envio.top_errors.map((erro) => (
                      <Badge key={erro.error_code} variant="destructive" className="gap-1">
                        {erro.error_code}
                        <span className="font-normal">({formatarNumero(erro.count)})</span>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2 text-sm font-medium text-foreground">Por conexão</h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Conexão</TableHead>
                      <TableHead className="text-right">Enviadas</TableHead>
                      <TableHead className="text-right">Falhas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {envio.by_connection.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={3} className="py-6 text-center text-muted-foreground">
                          Nenhum envio nesta janela.
                        </TableCell>
                      </TableRow>
                    )}
                    {envio.by_connection.map((conexao) => (
                      <TableRow key={conexao.connection_id ?? 'sem-conexao'}>
                        <TableCell className="font-medium">{conexao.connection_name ?? 'Sem conexão'}</TableCell>
                        <TableCell className="text-right">{formatarNumero(conexao.total)}</TableCell>
                        <TableCell className="text-right">{formatarNumero(conexao.failed)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Espera por fila</CardTitle>
        </CardHeader>
        <CardContent>
          <Estado erro={opsErro} carregando={opsCarregando} testIdBase="ops" onTentarNovamente={() => void recarregar()} />
          {!opsErro && !opsCarregando && ops && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fila</TableHead>
                  <TableHead className="text-right">Atendimentos</TableHead>
                  <TableHead className="text-right">Espera média</TableHead>
                  <TableHead className="text-right">Espera p95</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ops.queues.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                      Nenhum atendimento respondido nesta janela.
                    </TableCell>
                  </TableRow>
                )}
                {ops.queues.map((fila) => (
                  <TableRow key={fila.queue_id}>
                    <TableCell className="font-medium">{fila.queue_name ?? 'Sem nome'}</TableCell>
                    <TableCell className="text-right">{formatarNumero(fila.answered)}</TableCell>
                    <TableCell className="text-right">{formatarDuracao(fila.avg_wait_seconds)}</TableCell>
                    <TableCell className="text-right">{formatarDuracao(fila.p95_wait_seconds)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Volume por conexão</CardTitle>
        </CardHeader>
        <CardContent>
          <Estado erro={opsErro} carregando={opsCarregando} testIdBase="volume" onTentarNovamente={() => void recarregar()} />
          {!opsErro && !opsCarregando && ops && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Conexão</TableHead>
                  <TableHead className="text-right">Recebidas</TableHead>
                  <TableHead className="text-right">Enviadas</TableHead>
                  <TableHead className="text-right">Falhas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ops.connections.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                      Nenhuma mensagem nesta janela.
                    </TableCell>
                  </TableRow>
                )}
                {ops.connections.map((conexao) => (
                  <TableRow key={conexao.connection_id ?? 'sem-conexao'}>
                    <TableCell className="font-medium">{conexao.connection_name ?? 'Sem conexão'}</TableCell>
                    <TableCell className="text-right">{formatarNumero(conexao.incoming)}</TableCell>
                    <TableCell className="text-right">{formatarNumero(conexao.outgoing)}</TableCell>
                    <TableCell className="text-right">{formatarNumero(conexao.failed)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
