// TalkXCrmLinkBatchCard.tsx — painel "Vínculo em lote com o CRM 360" (X036).
//
// O backend do lote existia desde a X036 (edge `crm-integration`, ação
// `linkBatch` + RPCs `talkx_run_crm_link_batch` / `talkx_record_crm_link_batch_result`
// + trilha `talkx_crm_link_issues`), mas nenhuma tela disparava nem mostrava
// nada: o operador não tinha como ligar os contatos que nunca escreveram nem
// descobrir por que um contato não vinculou. Este card fecha a cadeia.

import { useState } from 'react';
import { Link2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/dashboard/overview/DashboardCard';
import { KpiCardSkeleton, RailCard } from '../talkxShared';
import { TalkXQueryBoundary } from '../kit/states';
import {
  useRunCrmLinkBatch,
  useTalkXCrmLinkIssues,
  type TalkXCrmLinkIssueStatus,
} from '@/hooks/integrations/useTalkXCrmLinkBatch';

/** Limite por lote aceito pela edge (contrato: 1..100). */
const BATCH_LIMIT = 100;

const STATUS_LABEL: Record<TalkXCrmLinkIssueStatus, { label: string; tone: 'warning' | 'danger' | 'muted' }> = {
  no_phone: { label: 'Sem telefone', tone: 'muted' },
  invalid_phone: { label: 'Telefone inválido', tone: 'warning' },
  no_match: { label: 'Não achei no CRM', tone: 'warning' },
  conflict: { label: 'Mais de um contato no CRM', tone: 'danger' },
  error: { label: 'Erro', tone: 'danger' },
};

export function TalkXCrmLinkBatchCard() {
  const [ultimoResultado, setUltimoResultado] = useState<string | null>(null);
  const { data, isLoading, error, refetch } = useTalkXCrmLinkIssues();
  const lote = useRunCrmLinkBatch();
  const issues = data ?? [];

  const rodarLote = () => {
    setUltimoResultado(null);
    lote.mutate(BATCH_LIMIT, {
      onSuccess: (resultado) => {
        setUltimoResultado(
          resultado.queued === 0
            ? 'Nenhum contato na fila: todo mundo já está vinculado.'
            : `Lote de ${resultado.queued}: ${resultado.linked} vinculado(s) e ${resultado.issues} ficaram na trilha.`,
        );
      },
    });
  };

  return (
    <RailCard
      icon={Link2}
      color="violet"
      title="Vínculo em lote com o CRM 360"
      subtitle="Liga ao CRM os contatos que ainda não têm vínculo, mesmo os que nunca escreveram"
      right={
        <Button
          size="sm"
          variant="outline"
          onClick={rodarLote}
          disabled={lote.isPending}
          data-testid="talkx-crm-link-batch-rodar"
        >
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${lote.isPending ? 'animate-spin' : ''}`} />
          {lote.isPending ? 'Vinculando…' : 'Vincular lote'}
        </Button>
      }
    >
      {ultimoResultado && (
        <p className="text-xs text-muted-foreground mb-2" data-testid="talkx-crm-link-batch-resultado">
          {ultimoResultado}
        </p>
      )}
      {lote.isError && (
        <p className="text-xs text-destructive mb-2" data-testid="talkx-crm-link-batch-erro">
          Não foi possível rodar o lote: {lote.error.message}
        </p>
      )}

      <TalkXQueryBoundary
        query={{ isLoading, isError: !!error, error: (error as Error) ?? null }}
        entity="os contatos sem vínculo"
        onRetry={() => refetch()}
        skeleton={<div className="space-y-2"><KpiCardSkeleton /><KpiCardSkeleton /></div>}
        isEmpty={issues.length === 0}
        empty={
          <p className="text-xs text-muted-foreground" data-testid="talkx-crm-link-batch-vazio">
            Nenhum contato na trilha de problemas: todos os contatos da fila vinculariam.
          </p>
        }
      >
        <ul className="divide-y rounded-lg border" aria-label="Contatos sem vínculo com o CRM">
          {issues.map((issue) => {
            const status = STATUS_LABEL[issue.status] ?? STATUS_LABEL.error;
            return (
              <li key={issue.contact_id} className="flex items-start gap-3 px-3 py-2.5">
                <div className="flex-1 min-w-0">
                  <code className="text-xs font-mono text-foreground">{issue.contact_id.slice(0, 8)}</code>
                  {issue.detail && (
                    <p className="text-2xs text-muted-foreground mt-0.5 truncate">{issue.detail}</p>
                  )}
                  <p className="text-2xs text-muted-foreground">
                    {issue.attempts} tentativa(s) · última em{' '}
                    {new Date(issue.last_seen_at).toLocaleDateString('pt-BR')}
                  </p>
                </div>
                <Pill label={status.label} tone={status.tone} dot />
              </li>
            );
          })}
        </ul>
      </TalkXQueryBoundary>
    </RailCard>
  );
}
