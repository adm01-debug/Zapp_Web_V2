// TalkXServerInsightsCard.tsx — painel "Medido no servidor" da aba Analytics do Talk X.
//
// Ao lado das recomendações calculadas no navegador (useTalkXInsights, por amostra de
// campanhas), este painel mostra as MESMAS regras aplicadas pelo banco sobre o período
// inteiro (RPC `talkx_insights`), com a amostra que sustenta cada conclusão.
//
// As regras de texto estão em ./talkxServerInsights.ts (o lint só admite componente
// exportado em arquivo .tsx).

import { ServerCog } from 'lucide-react';
import { Pill } from '@/components/dashboard/overview/DashboardCard';
import { KpiCardSkeleton, RailCard } from '../talkxShared';
import { TalkXQueryBoundary } from '../kit/states';
import { useTalkXServerInsights } from '@/hooks/integrations/useTalkXServerInsights';
import {
  ROTULO_PRIORIDADE,
  TOM_POR_PRIORIDADE,
  resumoDoServidor,
  textoDoInsight,
  type TalkXServerInsightsPayload,
} from './talkxServerInsights';

export interface TalkXServerInsightsListProps {
  payload: TalkXServerInsightsPayload;
}

/** Lista das recomendações com prioridade, números e amostra. */
export function TalkXServerInsightsList({ payload }: TalkXServerInsightsListProps) {
  return (
    <div className="space-y-2" data-talkx-server-insights={payload.insights.length > 0 ? 'dados' : 'vazio'}>
      <p className="text-2xs text-foreground-secondary">{resumoDoServidor(payload)}</p>
      <ul className="divide-y rounded-lg border" aria-label="Recomendações medidas no servidor">
        {payload.insights.map((insight) => {
          const texto = textoDoInsight(insight);
          return (
            <li key={insight.id} className="flex items-start gap-3 px-3 py-2.5">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground">{texto.titulo}</p>
                <p className="text-2xs text-muted-foreground mt-0.5">{texto.descricao}</p>
                <p className="text-2xs text-muted-foreground mt-0.5">Base da conta: {texto.amostra}</p>
              </div>
              <Pill label={ROTULO_PRIORIDADE[insight.priority]} tone={TOM_POR_PRIORIDADE[insight.priority]} dot />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface TalkXServerInsightsCardProps {
  /** Início do período escolhido na barra de filtros da tela. */
  from: Date;
  /** Fim do período escolhido na barra de filtros da tela. */
  to: Date;
}

export function TalkXServerInsightsCard({ from, to }: TalkXServerInsightsCardProps) {
  const query = useTalkXServerInsights(from, to);
  const payload = query.data ?? null;

  return (
    <RailCard
      icon={ServerCog}
      color="violet"
      title="Medido no servidor"
      subtitle="As mesmas regras, contadas no banco sobre o período inteiro"
    >
      <TalkXQueryBoundary
        query={query}
        entity="recomendações do servidor"
        onRetry={() => void query.refetch()}
        skeleton={<KpiCardSkeleton />}
        isEmpty={payload !== null && payload.insights.length === 0}
        empty={
          <p className="text-2xs text-foreground-secondary" data-talkx-server-insights="vazio">
            {resumoDoServidor({ insights: [], estimatedLiftPct: null, ruleCount: 0 })}
          </p>
        }
      >
        {payload && <TalkXServerInsightsList payload={payload} />}
      </TalkXQueryBoundary>
    </RailCard>
  );
}
