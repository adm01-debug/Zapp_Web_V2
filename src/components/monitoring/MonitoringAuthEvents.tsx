import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { KeyRound, RefreshCw, Loader2, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  useInstanceAuthEvents,
  type AuthEventWindow,
  type InstanceAuthSummary,
} from '@/hooks/monitoring/useInstanceAuthEvents';

/**
 * Falhas de autenticação por instância, contadas no banco
 * (`instance_auth_event_series`, ver `useInstanceAuthEvents`).
 *
 * O que esta aba responde e o resto do Monitoramento não respondia: em que
 * instância a credencial do WhatsApp caiu, quantas vezes e quando foi a última —
 * com janela de 7 dias, que a tela não tinha (o log cru vinha limitado).
 *
 * Honestidade do número: a RPC separa `no_credentials`, `disconnected` e
 * (`error`|`timeout`), e NÃO separa `healthy` de `degraded` — os dois caem no
 * `total`. Por isso a coluna "Outros checks" existe: sem ela a tela diria
 * "0 falhas" para uma instância que passou a semana degradada.
 */
const JANELAS: Array<{ valor: AuthEventWindow; rotulo: string; descricao: string }> = [
  { valor: '24h', rotulo: '24 h', descricao: 'por hora' },
  { valor: '7d', rotulo: '7 dias', descricao: 'por dia' },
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

function LinhaInstancia({ resumo }: { resumo: InstanceAuthSummary }) {
  const semProblema = resumo.authFailures === 0 && resumo.disconnected === 0 && resumo.errors === 0;
  return (
    <div
      className={cn(
        'p-3 rounded-lg border space-y-2',
        resumo.authFailures > 0
          ? 'border-destructive/30 bg-destructive/5'
          : resumo.disconnected > 0 || resumo.errors > 0
            ? 'border-amber-500/30 bg-amber-500/5'
            : 'border-border',
      )}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="font-semibold text-sm truncate">{resumo.instance}</span>
        {semProblema ? (
          <Badge variant="outline" className="text-3xs text-emerald-600 border-emerald-500/40">
            Sem falha no período
          </Badge>
        ) : (
          <Badge variant="destructive" className="text-3xs">
            {resumo.authFailures > 0 ? 'Credencial caiu' : 'Instabilidade'}
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Contador rotulo="Sem credencial" valor={resumo.authFailures} tom="ruim" />
        <Contador rotulo="Desconectada" valor={resumo.disconnected} tom="atencao" />
        <Contador rotulo="Erro / timeout" valor={resumo.errors} tom="atencao" />
        <Contador rotulo="Outros checks" valor={resumo.outros} tom="neutro" />
      </div>

      <p className="text-2xs text-muted-foreground">
        {resumo.lastAuthFailureAt
          ? `Última falha de credencial ${relativo(resumo.lastAuthFailureAt)}`
          : 'Nenhuma falha de credencial neste período'}
        {' · '}
        {resumo.total} {resumo.total === 1 ? 'check' : 'checks'} em {resumo.buckets.length}{' '}
        {resumo.buckets.length === 1 ? 'intervalo' : 'intervalos'}
      </p>
    </div>
  );
}

export function MonitoringAuthEvents() {
  const { summaries, janela, setJanela, isLoading, isFetching, errorMessage, lastUpdated, refetch } =
    useInstanceAuthEvents('24h');

  const descricaoJanela = JANELAS.find((j) => j.valor === janela)?.descricao ?? '';
  const temDados = summaries.length > 0;

  return (
    <Card>
      <CardHeader className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="w-4 h-4" />
              Autenticação das instâncias
            </CardTitle>
            <CardDescription>
              Falhas de credencial, quedas e erros contados no banco, agrupados {descricaoJanela}.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            aria-label="Atualizar eventos de autenticação"
          >
            {isFetching
              ? <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" />
              : <RefreshCw className="w-3.5 h-3.5" />}
          </Button>
        </div>

        <div role="group" aria-label="Janela do período" className="flex gap-1">
          {JANELAS.map((opcao) => (
            <Button
              key={opcao.valor}
              size="sm"
              variant={janela === opcao.valor ? 'default' : 'outline'}
              aria-pressed={janela === opcao.valor}
              onClick={() => setJanela(opcao.valor)}
            >
              {opcao.rotulo}
            </Button>
          ))}
        </div>

        {lastUpdated && !isFetching && !errorMessage && (
          <p className="text-3xs text-muted-foreground tabular-nums">
            Atualizado {relativo(lastUpdated.toISOString())}
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-3">
        {errorMessage && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-destructive/30 bg-destructive/5 text-sm text-destructive"
          >
            {errorMessage}
          </div>
        )}

        {isLoading && !temDados && !errorMessage && (
          <div
            role="status"
            aria-label="Carregando eventos de autenticação"
            className="py-8 text-center text-sm text-muted-foreground"
          >
            <Loader2 className="w-5 h-5 mx-auto mb-2 motion-safe:animate-spin" />
            Carregando eventos de autenticação…
          </div>
        )}

        {!isLoading && !errorMessage && !temDados && (
          <div className="py-8 text-center">
            <ShieldCheck className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">
              Nenhum check de saúde registrado neste período.
            </p>
          </div>
        )}

        {temDados &&
          summaries.map((resumo) => <LinhaInstancia key={resumo.instance} resumo={resumo} />)}
      </CardContent>
    </Card>
  );
}
