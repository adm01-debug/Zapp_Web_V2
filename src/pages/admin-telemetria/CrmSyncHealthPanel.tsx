import { AlertTriangle, CheckCircle2, CircleSlash, PauseCircle, RefreshCw, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useCrmSyncHealth, diagnosticoCrmSync } from '@/hooks/admin/useCrmSyncHealth';
import type { CrmSyncGravidade, CrmSyncMotor } from '@/hooks/admin/useCrmSyncHealth';
import { formatSegundos } from '@/lib/formatDuration';
import { formatTime } from './telemetryUtils';

/**
 * Aba "Sincronização CRM": o que a RPC `get_crm_sync_health` mede na fila
 * `crm_sync_outbox`. Nenhuma tela mostrava isso, então uma fila parada (em produção, item
 * mais antigo esperando ~70 dias) passava despercebida. A tela só lê; não reprocessa nada.
 *
 * Desde a migration 20261204170000 a RPC também devolve o MOTOR do envio, e é ele que vai no
 * topo: a fila de produção está parada porque a integração está ligada sem os dois segredos no
 * cofre — o cron roda a cada 2 min, grava `succeeded` e não envia nada. Mostrar só a fila
 * repetia o sintoma e escondia a causa.
 */
export function CrmSyncHealthPanel() {
  const { saude, loading, isError, erro, refetch, isRefetching } = useCrmSyncHealth();

  const estado = loading ? 'carregando' : isError ? 'falha' : !saude ? 'vazio' : 'dados';
  const diagnostico = saude ? diagnosticoCrmSync(saude) : null;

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

      {!loading && !isError && saude && diagnostico && (
        <>
          <div
            role="status"
            data-crm-sync-gravidade={diagnostico.gravidade}
            className={`flex items-start gap-2 rounded-xl border p-3 ${molduraPorGravidade(diagnostico.gravidade)}`}
          >
            <IconePorGravidade gravidade={diagnostico.gravidade} />
            <div className="min-w-0">
              <p className="text-sm text-foreground">{diagnostico.titulo}</p>
              {diagnostico.acao && (
                <p className="mt-0.5 text-xs text-muted-foreground">{diagnostico.acao}</p>
              )}
              {diagnostico.gravidade === 'atencao' && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  O item pronto mais antigo espera há {formatSegundos(saude.oldestReadyAgeSeconds)}.
                </p>
              )}
            </div>
            {saude.generatedAt && (
              <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                medido às {formatTime(saude.generatedAt)}
              </span>
            )}
          </div>

          <MotorDoEnvio motor={saude.motor} />

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <Indicador titulo="Esperando" valor={saude.pending} />
            <Indicador
              titulo="Nunca tentados"
              valor={saude.neverAttempted}
              alerta={saude.neverAttempted > 0}
            />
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
                ligação gravada entre o contato do Zapp e o do CRM. "Nunca tentados" são itens
                liberados que o envio automático não pegou nenhuma vez — quando esse número é
                alto, o problema está no motor acima, não na fila.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function molduraPorGravidade(gravidade: CrmSyncGravidade): string {
  if (gravidade === 'parado') return 'border-destructive/40 bg-destructive/5';
  if (gravidade === 'atencao') return 'border-warning/40 bg-warning/5';
  return 'border-border/40 bg-muted/20';
}

function IconePorGravidade({ gravidade }: { gravidade: CrmSyncGravidade }) {
  if (gravidade === 'parado') return <CircleSlash className="h-4 w-4 shrink-0 text-destructive" />;
  if (gravidade === 'atencao') return <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />;
  if (gravidade === 'desligado') return <PauseCircle className="h-4 w-4 shrink-0 text-muted-foreground" />;
  return <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />;
}

/**
 * O motor do envio, item por item. É o bloco que responde "por que a fila não anda": sem os
 * dois segredos no cofre o cron sai sem fazer nada, mesmo com a integração marcada como ligada.
 * Mostra apenas se o segredo EXISTE — nenhum valor de credencial chega ao navegador.
 */
function MotorDoEnvio({ motor }: { motor: CrmSyncMotor }) {
  return (
    <Card className="border border-border/30 bg-card" data-crm-sync-motor={motor.canDrain ? 'pronto' : 'bloqueado'}>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Motor do envio</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-2">
        <LinhaMotor rotulo="Integração ligada" ok={motor.flagEnabled} />
        <LinhaMotor rotulo="Endereço do CRM no cofre" ok={motor.hasUrlSecret} />
        <LinhaMotor rotulo="Senha do envio automático no cofre" ok={motor.hasCronSecret} />
        <LinhaMotor rotulo="Tarefa automática ativa" ok={motor.cronJobActive} />
        <p className="text-xs text-muted-foreground sm:col-span-2">
          {motor.cronLastRunAt
            ? `Última tentativa do envio automático às ${formatTime(motor.cronLastRunAt)}${
                motor.cronLastStatus ? ` (${motor.cronLastStatus})` : ''
              }.`
            : 'O envio automático não rodou nas últimas 24 horas.'}
        </p>
      </CardContent>
    </Card>
  );
}

function LinhaMotor({ rotulo, ok }: { rotulo: string; ok: boolean }) {
  return (
    <p className="flex items-center gap-2 text-sm">
      {ok ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
      ) : (
        <CircleSlash className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
      )}
      <span className="text-muted-foreground">{rotulo}:</span>
      <span className={ok ? 'font-medium text-foreground' : 'font-medium text-destructive'}>
        {ok ? 'sim' : 'não'}
      </span>
    </p>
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
