import { AlertTriangle, CheckCircle2, RefreshCw, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  useCrmOutboxCadastroPendente,
  formatarTelefone,
  LIMITE_TRIAGEM,
} from '@/hooks/admin/useCrmOutboxCadastroPendente';
import type { CrmCadastroPendente } from '@/hooks/admin/useCrmOutboxCadastroPendente';
import { formatTime } from './telemetryUtils';

/**
 * Triagem de cadastro do CRM: a lista de interações que não saem porque o telefone ainda não
 * é contato no CRM. A view `v_crm_outbox_cadastro_pendente` foi criada para humano olhar
 * (`GRANT SELECT ... TO authenticated`, migration 20261218090000) e não tinha tela nenhuma —
 * em produção, 588 interações retidas e invisíveis.
 *
 * A tela só lê. A ação que resolve é fora do Zapp: cadastrar aquele telefone no CRM. Quando o
 * cadastro nasce, `requeue_crm_sync_outbox` (service_role) devolve o item à fila sozinha, por
 * isso não há botão de reprocessar aqui — teria de ser feito por `service_role`, e um botão
 * que só dá "acesso negado" é pior que botão nenhum.
 */
export function CrmOutboxCadastroPendentePanel() {
  const { itens, loading, isError, erro, refetch, isRefetching } = useCrmOutboxCadastroPendente();

  const estado = loading ? 'carregando' : isError ? 'falha' : itens.length === 0 ? 'vazio' : 'dados';
  const esperaLonga = itens.filter((i) => i.esperas >= 4).length;

  return (
    <Card className="border border-border/30 bg-card" data-crm-cadastro-pendente={estado}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <CardTitle className="text-base">Esperando cadastro no CRM</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Interações que ficam na fila porque o telefone ainda não existe como contato no
                CRM. Cadastre o contato lá e a fila volta a andar sozinha — nada é descartado.
              </p>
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
        {loading && <p className="text-sm text-muted-foreground">Lendo a fila de triagem…</p>}

        {!loading && isError && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            <p className="text-sm text-foreground">
              {erro ?? 'A leitura da fila de triagem de cadastro falhou.'}
            </p>
          </div>
        )}

        {!loading && !isError && itens.length === 0 && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-border/40 bg-muted/20 p-3"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            <p className="text-sm text-foreground">
              Nenhuma interação esperando cadastro: todo telefone da fila já tem contato no CRM.
            </p>
          </div>
        )}

        {!loading && !isError && itens.length > 0 && (
          <>
            <p className="text-sm text-foreground">
              <strong>{itens.length}</strong>
              {itens.length === LIMITE_TRIAGEM ? '+' : ''} interação(ões) esperando cadastro
              {esperaLonga > 0 && (
                <>
                  {' '}
                  — <strong>{esperaLonga}</strong> já em espera longa (48h ou mais entre as
                  tentativas)
                </>
              )}
              .
            </p>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="text-right">Esperas</TableHead>
                    <TableHead>Próxima tentativa</TableHead>
                    <TableHead>Na fila desde</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {itens.map((item) => (
                    <LinhaTriagem key={item.id} item={item} />
                  ))}
                </TableBody>
              </Table>
            </div>

            {itens.length === LIMITE_TRIAGEM && (
              <p className="text-xs text-muted-foreground">
                Mostrando as {LIMITE_TRIAGEM} de espera mais longa. A fila pode ter mais.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function LinhaTriagem({ item }: { item: CrmCadastroPendente }) {
  return (
    <TableRow data-espera-longa={item.esperas >= 4 ? 'sim' : 'nao'}>
      <TableCell className="font-medium text-foreground">{formatarTelefone(item.telefone)}</TableCell>
      <TableCell>
        <Badge variant={item.status === 'failed' ? 'destructive' : 'secondary'}>
          {item.status === 'failed' ? 'em triagem' : 'vai tentar de novo'}
        </Badge>
      </TableCell>
      <TableCell className={item.esperas >= 4 ? 'text-right font-semibold text-destructive' : 'text-right'}>
        {item.esperas}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {item.proximaTentativaEm ? formatTime(item.proximaTentativaEm) : '—'}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {item.criadoEm ? formatTime(item.criadoEm) : '—'}
      </TableCell>
    </TableRow>
  );
}
