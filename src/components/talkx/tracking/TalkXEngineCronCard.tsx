// TalkXEngineCronCard.tsx — painel "Motor do Talk X" das Configurações do Talk X.
//
// Mostra o histórico do job do pg_cron que dispara o tick do motor (`talkx-scheduler-1min`),
// lido pela RPC `talkx_engine_cron_runs`. Somente leitura: quem agenda o job é o banco, com
// `service_role`. A regra dos estados está em ./talkxCronRuns.ts (o lint só admite
// componente exportado em arquivo .tsx).

import { Timer } from 'lucide-react';
import { Pill } from '@/components/dashboard/overview/DashboardCard';
import { KpiCardSkeleton, RailCard, fmtAgo } from '../talkxShared';
import { TalkXQueryBoundary } from '../kit/states';
import { useTalkXEngineCronRuns, TALKX_CRON_RUNS_LIMIT } from '@/hooks/integrations/useTalkXEngineCronRuns';
import { formatSegundos } from '@/lib/formatDuration';
import { resumirCronRuns, type TalkXCronSummary } from './talkxCronRuns';
import type { TalkXCronRun } from '@/hooks/integrations/useTalkXEngineCronRuns';

export interface TalkXEngineCronSummaryProps {
  runs: TalkXCronRun[];
  /** Relógio fixo para teste; em produção, `Date.now()`. */
  nowMs?: number;
}

function Linha({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-3 py-2">
      <span className="text-2xs text-muted-foreground">{titulo}</span>
      <span className="text-xs font-mono text-foreground">{valor}</span>
    </div>
  );
}

/** Resumo do agendador: estado, idade da última execução e falhas da janela. */
export function TalkXEngineCronSummary({ runs, nowMs }: TalkXEngineCronSummaryProps) {
  const resumo: TalkXCronSummary = resumirCronRuns(runs, nowMs);

  return (
    <div className="space-y-3" data-talkx-cron={resumo.state}>
      <div className="flex items-start gap-3">
        <p className="text-xs text-foreground flex-1">{resumo.label}</p>
        <Pill label={resumo.pillLabel} tone={resumo.tone} dot />
      </div>

      <div className="divide-y rounded-lg border">
        <Linha
          titulo="Última execução"
          valor={
            resumo.idadeSegundos === null
              ? 'nunca executou'
              : `${fmtAgo(resumo.ultimaExecucao)} (${formatSegundos(resumo.idadeSegundos)})`
          }
        />
        <Linha
          titulo="Duração da última"
          valor={resumo.duracaoUltimaSegundos === null ? '—' : formatSegundos(resumo.duracaoUltimaSegundos)}
        />
        <Linha titulo="Execuções lidas" valor={`${resumo.total} de ${TALKX_CRON_RUNS_LIMIT}`} />
        <Linha titulo="Com erro" valor={String(resumo.falhas)} />
      </div>

      {resumo.ultimaFalhaMensagem && (
        <p className="text-2xs text-muted-foreground">
          Erro mais recente: <span className="font-mono">{resumo.ultimaFalhaMensagem}</span>
        </p>
      )}
    </div>
  );
}

/**
 * "Motor do Talk X": diz se o agendador está rodando, parado, falhando ou se nem está
 * agendado. Sem botão de rodar porque o disparo não é do usuário — é do pg_cron.
 */
export function TalkXEngineCronCard() {
  const { data, isLoading, error, refetch } = useTalkXEngineCronRuns();
  const runs = data ?? [];

  return (
    <RailCard
      icon={Timer}
      color="amber"
      title="Motor do Talk X"
      subtitle="Execuções do agendador que dispara o envio das campanhas (a cada 1 min)"
    >
      <TalkXQueryBoundary
        query={{ isLoading, isError: !!error, error: (error as Error) ?? null }}
        entity="as execuções do motor"
        onRetry={() => refetch()}
        skeleton={<div className="space-y-2"><KpiCardSkeleton /><KpiCardSkeleton /></div>}
        /* `isEmpty` é sempre falso: lista vazia NÃO é "nada a mostrar", é o diagnóstico de
           que o job não está agendado — e quem diz isso é o resumo. */
        isEmpty={false}
        empty={<></>}
      >
        <TalkXEngineCronSummary runs={runs} />
      </TalkXQueryBoundary>
    </RailCard>
  );
}
