import { AlertTriangle, CheckCircle2, HeartPulse, Loader2, RefreshCw, ShieldX, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useSaudeSistema, type EstadoEdge } from '@/hooks/admin/useSaudeSistema';

/**
 * Aba "Saúde do sistema": edges `status`, `health` e `metrics`, que estavam
 * deployadas e sem nenhuma tela — ninguém via, de dentro do produto, se o backend
 * estava no ar nem os contadores de 24 h.
 *
 * Fora do ar e acesso negado são estados DIFERENTES e aparecem diferentes: "fora"
 * é resposta do servidor (informação); "negado" é permissão; "erro" é não deu para
 * saber. Nenhum deles vira número zero.
 */
const RUBRICA: Record<EstadoEdge, { rotulo: string; Icone: typeof CheckCircle2; cor: string }> = {
  ok: { rotulo: 'No ar', Icone: CheckCircle2, cor: 'text-emerald-500' },
  fora: { rotulo: 'Fora do ar', Icone: XCircle, cor: 'text-destructive' },
  negado: { rotulo: 'Sem permissão', Icone: ShieldX, cor: 'text-amber-500' },
  erro: { rotulo: 'Não deu para checar', Icone: AlertTriangle, cor: 'text-amber-500' },
};

const inteiro = (v: number | null) => (v === null ? '—' : v.toLocaleString('pt-BR'));

function Selo({ estado }: { estado: EstadoEdge }) {
  const { rotulo, Icone, cor } = RUBRICA[estado];
  return (
    <span className={`flex items-center gap-1.5 text-sm font-medium ${cor}`}>
      <Icone className="h-4 w-4" aria-hidden="true" />
      {rotulo}
    </span>
  );
}

function Checagem({
  titulo, explicacao, estado, detalhe, children,
}: {
  titulo: string;
  explicacao: string;
  estado: EstadoEdge | null;
  detalhe: string | null;
  children?: React.ReactNode;
}) {
  return (
    <Card className="border border-border/30 bg-card" data-checagem={estado ?? 'carregando'}>
      <CardContent className="space-y-2 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{titulo}</h3>
          {estado === null ? (
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" /> Checando…
            </span>
          ) : (
            <Selo estado={estado} />
          )}
        </div>
        <p className="text-xs text-muted-foreground">{explicacao}</p>
        {detalhe && (
          <p role={estado === 'negado' || estado === 'erro' ? 'alert' : 'status'} className="text-sm text-muted-foreground">
            {detalhe}
          </p>
        )}
        {children}
      </CardContent>
    </Card>
  );
}

export function SystemHealthPanel() {
  const { status, saude, metricas, carregando, atualizando, atualizar } = useSaudeSistema();

  return (
    <div className="space-y-6" data-saude-sistema={carregando ? 'carregando' : 'pronto'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <HeartPulse className="h-6 w-6 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Saúde do sistema</h2>
            <p className="text-sm text-muted-foreground">
              Se o servidor do Zapp está respondendo, se o banco de dados está de pé e quanto
              movimento o sistema registrou nas últimas 24 horas.
            </p>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={() => void atualizar()} disabled={atualizando} aria-label="Checar de novo">
          <RefreshCw className={`h-4 w-4 ${atualizando ? 'animate-spin' : ''}`} />
          <span className="ml-2">Checar de novo</span>
        </Button>
      </div>

      <Checagem
        titulo="Servidor do Zapp"
        explicacao="Responde às chamadas do sistema. Esta checagem não consulta o banco."
        estado={status?.estado ?? null}
        detalhe={status?.detalhe ?? null}
      >
        {status?.estado === 'ok' && (
          <dl className="grid grid-cols-2 gap-3 pt-1 text-sm md:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Serviço</dt>
              <dd className="font-medium">{status.servico ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Versão publicada</dt>
              <dd className="font-medium">{status.versao === 'unknown' ? 'não informada' : status.versao ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Hora do servidor</dt>
              <dd className="font-medium">
                {status.horaDoServidor ? new Date(status.horaDoServidor).toLocaleString('pt-BR') : '—'}
              </dd>
            </div>
          </dl>
        )}
      </Checagem>

      <Checagem
        titulo="Banco de dados"
        explicacao="Uma leitura real nas conexões de WhatsApp: se ela não volta, o atendimento para."
        estado={saude?.estado ?? null}
        detalhe={saude?.detalhe ?? null}
      >
        {saude && saude.latenciaMs !== null && (
          <p className="pt-1 text-sm">
            Resposta em <span className="font-semibold tabular-nums">{saude.latenciaMs} ms</span>
            {saude.banco === 'up' ? '' : ' (na última tentativa, que falhou)'}
          </p>
        )}
      </Checagem>

      <Checagem
        titulo="Movimento das últimas 24 horas"
        explicacao="Contadores do próprio servidor: webhooks com limite registrado, bloqueios por limite de uso e consultas medidas."
        estado={metricas?.estado ?? null}
        detalhe={metricas?.detalhe ?? null}
      >
        {metricas?.estado === 'ok' && (
          <dl className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
            <div className="rounded-md border border-border/30 p-3">
              <dt className="text-xs text-muted-foreground">Webhooks com limite registrado</dt>
              <dd className="text-lg font-semibold tabular-nums">{inteiro(metricas.webhookRateLimit24h)}</dd>
            </div>
            <div className="rounded-md border border-border/30 p-3">
              <dt className="text-xs text-muted-foreground">Bloqueios por limite de uso</dt>
              <dd className="text-lg font-semibold tabular-nums">{inteiro(metricas.eventosRateLimit24h)}</dd>
            </div>
            <div className="rounded-md border border-border/30 p-3">
              <dt className="text-xs text-muted-foreground">Consultas medidas</dt>
              <dd className="text-lg font-semibold tabular-nums">{inteiro(metricas.consultasTelemetria24h)}</dd>
            </div>
          </dl>
        )}
      </Checagem>
    </div>
  );
}
