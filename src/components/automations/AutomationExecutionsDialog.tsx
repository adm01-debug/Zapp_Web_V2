import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { History, AlertTriangle } from 'lucide-react';
import { describeAccessError } from '@/lib/rlsError';
import { TRIGGER_TYPES } from './automationConstants';
import type { AutomationRow } from './useAutomations';
import {
  LIMITE_DE_EXECUCOES,
  descreverAcao,
  listaDeAcoes,
  useAutomationExecutions,
  type AutomationExecutionRow,
} from '@/hooks/automations/useAutomationExecutions';

interface AutomationExecutionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  automation: AutomationRow | null;
}

function dataHora(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;
  return data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function quemRecebeu(execucao: AutomationExecutionRow): string {
  const nome = execucao.contact?.name?.trim();
  if (nome) return nome;
  const telefone = execucao.contact?.phone?.trim();
  if (telefone) return telefone;
  // Sem embed: ou o contato foi removido, ou a RLS de `contacts` não liberou.
  return 'Contato não disponível';
}

function Execucao({ execucao }: { execucao: AutomationExecutionRow }) {
  const gatilho = TRIGGER_TYPES.find((tipo) => tipo.type === execucao.trigger_type);
  const aplicadas = listaDeAcoes(execucao.actions_applied);
  const puladas = listaDeAcoes(execucao.actions_skipped);

  return (
    <li className="rounded-lg border border-border p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium truncate">{quemRecebeu(execucao)}</span>
        <span className="text-xs text-muted-foreground shrink-0">{dataHora(execucao.created_at)}</span>
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        <Badge variant="outline" className="text-xs">{gatilho?.label ?? execucao.trigger_type}</Badge>
        {execucao.matched_keyword && (
          <Badge variant="secondary" className="text-xs">palavra: {execucao.matched_keyword}</Badge>
        )}
      </div>

      {aplicadas.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Aplicadas</p>
          <div className="flex items-center gap-1 flex-wrap">
            {aplicadas.map((entrada, indice) => {
              const { rotulo } = descreverAcao(entrada);
              return <Badge key={`${entrada}-${indice}`} className="text-xs">{rotulo}</Badge>;
            })}
          </div>
        </div>
      )}

      {puladas.length > 0 && (
        <div className="space-y-1">
          {/* O motivo vem do banco (`add_tag: tag nao informada`) e é o que diz
              ao operador o que consertar na automação — nunca some da tela. */}
          <p className="text-xs text-muted-foreground">Puladas</p>
          <ul className="space-y-0.5">
            {puladas.map((entrada, indice) => {
              const { rotulo, detalhe } = descreverAcao(entrada);
              return (
                <li key={`${entrada}-${indice}`} className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{rotulo}</span>
                  {detalhe ? ` — ${detalhe}` : ''}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {aplicadas.length === 0 && puladas.length === 0 && (
        <p className="text-xs text-muted-foreground">Nenhuma ação registrada nesta execução.</p>
      )}

      {execucao.error && (
        <p className="text-xs text-destructive flex items-start gap-1">
          <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
          <span>{execucao.error}</span>
        </p>
      )}
    </li>
  );
}

export function AutomationExecutionsDialog({ open, onOpenChange, automation }: AutomationExecutionsDialogProps) {
  const { data: execucoes = [], isLoading, error } = useAutomationExecutions(open ? automation?.id ?? null : null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="w-5 h-5 text-primary" />
            Histórico de execuções
          </DialogTitle>
          <DialogDescription>
            {automation
              ? `Últimas ${LIMITE_DE_EXECUCOES} execuções de "${automation.name}", da mais recente para a mais antiga.`
              : 'Selecione uma automação.'}
          </DialogDescription>
        </DialogHeader>

        {isLoading && (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
          </div>
        )}

        {!isLoading && error && (
          <p role="alert" className="text-sm text-destructive">{describeAccessError(error)}</p>
        )}

        {!isLoading && !error && execucoes.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <History className="w-10 h-10 mx-auto mb-3 opacity-50" />
            <p className="font-medium">Nenhuma execução ainda</p>
            <p className="text-sm">
              O registro aparece aqui assim que o gatilho acontecer com a automação ativa.
            </p>
          </div>
        )}

        {!isLoading && !error && execucoes.length > 0 && (
          <ScrollArea className="max-h-96">
            <ul className="space-y-2 pr-3">
              {execucoes.map((execucao) => <Execucao key={execucao.id} execucao={execucao} />)}
            </ul>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}
