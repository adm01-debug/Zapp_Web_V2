import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { History, RefreshCw, TriangleAlert } from 'lucide-react';
import { formatSmartDate } from '@/lib/formatters';
import { ACTION_TYPES } from './automationConstants';
import {
  useAutomationExecutions,
  contarAcoes,
  listaDeAcoes,
  AUTOMATION_EXECUTIONS_LIMIT,
} from '@/hooks/automations/useAutomationExecutions';

const ROTULO_DA_ACAO = new Map<string, string>(ACTION_TYPES.map((acao) => [acao.type, acao.label]));

/** `send_message:<id>` → "Enviar Mensagem"; `add_tag: tag nao informada` → "Adicionar Tag: tag nao informada". */
function descreverAcao(acao: string, comMotivo: boolean): string {
  const corte = acao.indexOf(':');
  const tipo = corte < 0 ? acao : acao.slice(0, corte);
  const rotulo = ROTULO_DA_ACAO.get(tipo) ?? tipo;
  const motivo = corte < 0 ? '' : acao.slice(corte + 1).trim();
  return comMotivo && motivo ? `${rotulo}: ${motivo}` : rotulo;
}

interface AutomationExecutionsPanelProps {
  /** Filtra por uma automação; sem ele mostra o histórico de todas. */
  automationId?: string;
  /** Nome da automação, só para o texto do estado vazio. */
  automationName?: string;
}

/**
 * Histórico de disparos das automações. Quatro estados, todos reais:
 * carregando, erro, vazio e lista — nenhum mock e nenhum dado inventado.
 */
export function AutomationExecutionsPanel({ automationId, automationName }: AutomationExecutionsPanelProps) {
  const { execucoes, isLoading, isError, error, refetch, isFetching, comErro } =
    useAutomationExecutions(automationId);

  if (isLoading) {
    return (
      <div className="space-y-3" data-testid="execucoes-carregando">
        {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="text-center py-10" role="alert" data-testid="execucoes-erro">
        <TriangleAlert className="w-10 h-10 mx-auto mb-3 text-destructive" />
        <p className="font-medium">Não foi possível carregar o histórico</p>
        <p className="text-sm text-muted-foreground mb-4">{error?.message ?? 'Erro desconhecido'}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={`w-4 h-4 mr-2 ${isFetching ? 'animate-spin' : ''}`} />Tentar de novo
        </Button>
      </div>
    );
  }

  if (execucoes.length === 0) {
    return (
      <div className="text-center py-10 text-muted-foreground" data-testid="execucoes-vazio">
        <History className="w-10 h-10 mx-auto mb-3 opacity-50" />
        <p className="font-medium">Nenhum disparo registrado</p>
        <p className="text-sm">
          {automationName
            ? `A automação "${automationName}" ainda não disparou.`
            : 'Assim que uma automação disparar, o resultado aparece aqui.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="execucoes-lista">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          {execucoes.length === AUTOMATION_EXECUTIONS_LIMIT
            ? `Últimos ${AUTOMATION_EXECUTIONS_LIMIT} disparos`
            : `${execucoes.length} ${execucoes.length === 1 ? 'disparo' : 'disparos'}`}
        </span>
        {comErro > 0 && (
          <Badge variant="destructive">{comErro} com erro</Badge>
        )}
      </div>
      <ScrollArea className="h-80">
        <ul className="space-y-2 pr-3">
          {execucoes.map((execucao) => (
            <li
              key={execucao.id}
              data-testid="execucao-item"
              className="rounded-md border border-border bg-card p-3 text-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium truncate">{execucao.trigger_type}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {execucao.matched_keyword
                      ? `palavra-chave: ${execucao.matched_keyword}`
                      : execucao.event_key}
                  </p>
                </div>
                {(execucao.contact?.name || execucao.contact?.phone) && (
                  <p className="min-w-0 truncate text-xs" data-testid="execucao-contato">
                    {execucao.contact.name || execucao.contact.phone}
                  </p>
                )}
                <time
                  className="text-xs text-muted-foreground whitespace-nowrap"
                  dateTime={execucao.created_at}
                >
                  {formatSmartDate(execucao.created_at)}
                </time>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{contarAcoes(execucao.actions_applied)} aplicada(s)</Badge>
                {contarAcoes(execucao.actions_skipped) > 0 && (
                  <Badge variant="outline">{contarAcoes(execucao.actions_skipped)} pulada(s)</Badge>
                )}
                {contarAcoes(execucao.actions_planned) > 0 && (
                  <span className="text-xs text-muted-foreground">
                    de {contarAcoes(execucao.actions_planned)} planejada(s)
                  </span>
                )}
              </div>
              {listaDeAcoes(execucao.actions_applied).length > 0 && (
                <p className="mt-2 text-xs text-muted-foreground break-words">
                  Feito: {listaDeAcoes(execucao.actions_applied).map((acao) => descreverAcao(acao, false)).join(', ')}
                </p>
              )}
              {listaDeAcoes(execucao.actions_skipped).length > 0 && (
                <p className="mt-1 text-xs text-muted-foreground break-words">
                  Não feito: {listaDeAcoes(execucao.actions_skipped).map((acao) => descreverAcao(acao, true)).join('; ')}
                </p>
              )}
              {execucao.error && (
                <p className="mt-2 text-xs text-destructive break-words">{execucao.error}</p>
              )}
            </li>
          ))}
        </ul>
      </ScrollArea>
    </div>
  );
}
