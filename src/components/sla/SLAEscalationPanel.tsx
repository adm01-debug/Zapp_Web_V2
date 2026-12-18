import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertOctagon, Loader2, RefreshCw, Timer } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useUserRole } from '@/hooks/system/useUserRole';
import {
  SLA_ESCALATION_LABELS,
  SLA_VIOLATION_TYPE_LABELS,
  useRunSlaViolationCheck,
  useSlaViolations,
  type SlaEscalationPct,
  type SlaViolation,
} from '@/hooks/sla/useSlaViolations';

/** Cor do selo por faixa. A cor é reforço: o texto de SLA_ESCALATION_LABELS é o que nomeia. */
const CLASSE_FAIXA: Record<SlaEscalationPct, string> = {
  150: 'bg-warning/10 text-[hsl(var(--warning-text))]',
  200: 'bg-destructive/10 text-[hsl(var(--destructive-text))]',
  300: 'bg-destructive text-destructive-foreground',
};

const quando = (iso: string): string =>
  formatDistanceToNow(new Date(iso), { addSuffix: true, locale: ptBR });

const horaCurta = (iso: string): string =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const rotuloContato = (v: SlaViolation): string => v.contactName ?? v.contactPhone ?? 'Contato sem nome';

/**
 * Escalonamento de SLA (SLA-ESC): o que já passou de 150/200/300% do prazo.
 *
 * A tabela `sla_violations` é alimentada pela função `check_sla_violations()`, agendada
 * de 5 em 5 minutos. Esta tela só lê. O botão de varredura existe para o supervisor
 * não precisar esperar o próximo ciclo quando o painel parece atrasado — e é a mesma
 * função do cron, seguro rodar quantas vezes quiser (idempotente por faixa).
 */
export const SLAEscalationPanel = () => {
  const { data: violacoes = [], isLoading, isError, refetch, isFetching } = useSlaViolations();
  const { isSupervisor } = useUserRole();
  const { mutate: varrer, isPending: varrendo } = useRunSlaViolationCheck();

  const rodarVarredura = () =>
    varrer(undefined, {
      onSuccess: (novas) => {
        toast.success(
          novas > 0
            ? `${novas} novo${novas === 1 ? '' : 's'} escalonamento${novas === 1 ? '' : 's'} registrado${novas === 1 ? '' : 's'}.`
            : 'Nenhum escalonamento novo desde a última varredura.',
        );
      },
      onError: () => toast.error('Não foi possível rodar a varredura de SLA agora.'),
    });

  const grave = violacoes.filter((v) => v.escalationPct === 300).length;

  return (
    <Card className="p-5" data-testid="sla-escalonamento-painel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
            <AlertOctagon className="h-5 w-5 text-destructive" />
            Escalonamento de SLA
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Atendimentos que passaram de 150%, 200% ou 300% do prazo. A varredura roda sozinha a cada
            5 minutos.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {grave > 0 && (
            <Badge className={CLASSE_FAIXA[300]}>{grave} em situação grave</Badge>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            aria-label="Recarregar escalonamentos"
          >
            {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </Button>
          {isSupervisor && (
            <Button
              size="sm"
              onClick={rodarVarredura}
              disabled={varrendo}
              aria-label="Rodar varredura de SLA agora"
            >
              {varrendo && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Rodar agora
            </Button>
          )}
        </div>
      </div>

      <div className="mt-4">
        {isLoading ? (
          <div className="space-y-2" role="status" aria-label="Carregando escalonamentos">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-foreground">
            Não foi possível carregar os escalonamentos agora.{' '}
            <button type="button" className="underline" onClick={() => void refetch()}>
              Tentar de novo
            </button>
          </div>
        ) : violacoes.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-border/40 bg-muted/20 p-4 text-sm text-muted-foreground">
            <Timer className="h-4 w-4 shrink-0" />
            Nenhum atendimento fora do prazo neste momento.
          </div>
        ) : (
          <ul className="divide-y divide-border/40" data-testid="sla-escalonamento-lista">
            {violacoes.map((v) => {
              const relogio = `${Math.floor(v.elapsedMinutes / 60)}h${String(v.elapsedMinutes % 60).padStart(2, '0')}`;
              return (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{rotuloContato(v)}</p>
                    <p className="text-xs text-muted-foreground">
                      {SLA_VIOLATION_TYPE_LABELS[v.violationType]} · prazo {v.targetMinutes} min · decorrido{' '}
                      {relogio}
                      {v.queueName ? ` · ${v.queueName}` : ''}
                      {v.assignedName ? ` · ${v.assignedName}` : ' · sem responsável'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-2xs text-muted-foreground">{quando(v.detectedAt)}</span>
                    {v.notifiedAt ? (
                      <span className="text-2xs text-muted-foreground">avisado {horaCurta(v.notifiedAt)}</span>
                    ) : (
                      <span className="text-2xs text-muted-foreground">aguardando aviso</span>
                    )}
                    <Badge className={CLASSE_FAIXA[v.escalationPct]}>
                      {SLA_ESCALATION_LABELS[v.escalationPct]} · {v.escalationPct}%
                    </Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
};
