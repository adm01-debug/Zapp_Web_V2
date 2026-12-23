import { AlertTriangle, CheckCircle2, PlugZap, RefreshCw, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useReconnectionLogs } from '@/hooks/connections/useReconnectionLogs';

/**
 * Religamento automático das conexões (`reconnection_logs`): quantas vezes o WhatsApp
 * caiu e o backend o trouxe de volta sozinho, e quando não conseguiu.
 *
 * A tabela tinha dado real em produção (7 tentativas, com três falhas seguidas em 11/12)
 * e nenhuma tela. O painel de saúde ao lado mostra o heartbeat de agora; este mostra o
 * histórico de queda e volta, que é o que antecipa a próxima queda.
 */

/** Data e hora curtas, no fuso de quem olha. */
function quando(iso: string | null): string {
  if (!iso) return '—';
  const data = new Date(iso);
  return Number.isNaN(data.getTime())
    ? '—'
    : data.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function ReconnectionLogPanel() {
  const { religamentos, falhas, loading, isError, erro, refetch, isRefetching } = useReconnectionLogs();

  const estado = loading
    ? 'carregando'
    : isError
      ? 'falha'
      : religamentos.length === 0
        ? 'vazio'
        : 'dados';

  return (
    <Card data-reconnection-log={estado}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <PlugZap className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="text-base">Quedas e religamentos</CardTitle>
              <CardDescription className="text-xs">
                Toda vez que a conexão caiu e o sistema tentou religar sozinho. Falha seguida de
                falha é aviso de que a próxima queda pode não voltar.
              </CardDescription>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isRefetching}>
            <RefreshCw
              className={isRefetching ? 'h-3.5 w-3.5 mr-1.5 animate-spin' : 'h-3.5 w-3.5 mr-1.5'}
              aria-hidden="true"
            />
            Atualizar
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Lendo o histórico de religamento…</p>}

        {!loading && isError && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            <p className="text-sm text-foreground">{erro ?? 'A leitura do histórico falhou.'}</p>
          </div>
        )}

        {!loading && !isError && religamentos.length === 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-border/40 bg-muted/30 p-3">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              Nenhuma queda registrada: as conexões não precisaram ser religadas.
            </p>
          </div>
        )}

        {!loading && !isError && religamentos.length > 0 && (
          <>
            {falhas > 0 && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3"
                data-religamentos-falhos={String(falhas)}
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                <p className="text-sm text-foreground">
                  {falhas === 1
                    ? '1 tentativa de religar não deu certo.'
                    : `${falhas} tentativas de religar não deram certo.`}
                </p>
              </div>
            )}

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Conexão</TableHead>
                    <TableHead className="text-right">Tentativa</TableHead>
                    <TableHead>Resultado</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead>Quando</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {religamentos.map((religamento) => (
                    <TableRow key={religamento.id} data-religamento={religamento.sucesso ? 'ok' : 'falhou'}>
                      <TableCell className="font-medium">{religamento.conexao}</TableCell>
                      <TableCell className="text-right tabular-nums">{religamento.tentativa}</TableCell>
                      <TableCell>
                        {religamento.sucesso ? (
                          <Badge variant="secondary" className="text-xs">
                            <CheckCircle2 className="h-3 w-3 mr-1" aria-hidden="true" />
                            voltou
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="text-xs">
                            <XCircle className="h-3 w-3 mr-1" aria-hidden="true" />
                            não voltou
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="max-w-[22rem] truncate text-sm text-muted-foreground">
                        {religamento.motivo ?? '—'}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {quando(religamento.quando)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
