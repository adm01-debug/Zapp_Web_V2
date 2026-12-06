import { AlertTriangle, CheckCircle2, RefreshCw, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useCrmSyncHealth, crmSyncPrecisaDeAtencao } from '@/hooks/admin/useCrmSyncHealth';
import { formatSegundos } from '@/lib/formatDuration';
import { formatTime } from './telemetryUtils';

/**
 * Aba "Sincronização CRM": o que a RPC `get_crm_sync_health` mede na fila
 * `crm_sync_outbox`. Nenhuma tela mostrava isso, então uma fila parada (em produção, item
 * mais antigo esperando ~70 dias) passava despercebida. A tela só lê; não reprocessa nada.
 */
export function CrmSyncHealthPanel() {
  const { saude, loading, isError, erro, refetch, isRefetching } = useCrmSyncHealth();

  const estado = loading ? 'carregando' : isError ? 'falha' : !saude ? 'vazio' : 'dados';
  const atencao = saude ? crmSyncPrecisaDeAtencao(saude) : false;

  return (
    <div className="space-y-6" data-crm-sync={estado}>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Share2 className="h-6 w-6 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Sincronização com o CRM</h2>
            <p className="text-sm text-muted-foreground">
              Fila de envio ao CRM medida pelo banco: o que está esperando, o que falhou e há
              quanto tempo o item mais antigo não sai.
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isRefetching}>
          <RefreshCw className={isRefetching ? 'h-3.5 w-3.5 mr-1.5 animate-spin' : 'h-3.5 w-3.5 mr-1.5'} />
          Atualizar
        </Button>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Medindo a fila…</p>}

      {!loading && isError && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
          <p className="text-sm text-foreground">{erro ?? 'A leitura da fila do CRM falhou.'}</p>
        </div>
      )}

      {!loading && !isError && saude && (
        <>
          <div
            role="status"
            className={
              atencao
                ? 'flex items-center gap-2 rounded-xl border border-warning/40 bg-warning/5 p-3'
                : 'flex items-center gap-2 rounded-xl border border-border/40 bg-muted/20 p-3'
            }
          >
            {atencao ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
            )}
            <p className="text-sm text-foreground">
              {atencao
                ? `Fila exige atenção: o item pronto mais antigo espera há ${formatSegundos(saude.oldestReadyAgeSeconds)}.`
                : 'Fila em dia: nada falhando e nada esperando há mais de uma hora.'}
            </p>
            {saude.generatedAt && (
              <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                medido às {formatTime(saude.generatedAt)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <Indicador titulo="Esperando" valor={saude.pending} />
            <Indicador titulo="Processando" valor={saude.processing} />
            <Indicador titulo="Falhas" valor={saude.failed} alerta={saude.failed > 0} />
            <Indicador titulo="Carta morta" valor={saude.deadLetter} alerta={saude.deadLetter > 0} />
            <Indicador titulo="Concluídos 24h" valor={saude.succeeded24h} />
            <Indicador
              titulo="Sem vínculo no CRM"
              valor={saude.succeededWithoutLink}
              alerta={saude.succeededWithoutLink > 0}
            />
          </div>

          <Card className="border border-border/30 bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Espera do item mais antigo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              <p className="text-2xl font-bold text-foreground">
                {saude.oldestReadyAgeSeconds > 0 ? formatSegundos(saude.oldestReadyAgeSeconds) : 'Nenhum item pronto na fila'}
              </p>
              <p className="text-xs text-muted-foreground">
                Conta pendentes e falhas já liberadas, mais o que está travado em processamento há
                mais de 5 minutos. "Sem vínculo no CRM" é envio dado como concluído que não deixou
                ligação gravada entre o contato do Zapp e o do CRM.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Indicador({ titulo, valor, alerta = false }: { titulo: string; valor: number; alerta?: boolean }) {
  return (
    <Card className="border border-border/30 bg-card">
      <CardContent className="p-4 space-y-1">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{titulo}</p>
        <p className={alerta && valor > 0 ? 'text-2xl font-bold text-destructive' : 'text-2xl font-bold text-foreground'}>
          {valor}
        </p>
      </CardContent>
    </Card>
  );
}
