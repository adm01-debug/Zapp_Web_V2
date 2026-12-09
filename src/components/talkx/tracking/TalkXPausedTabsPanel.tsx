/**
 * X157 — Tela 13 (Campanha Pausada): conteúdo das 8 abas.
 *
 * Cada aba usa o componente que já existe no módulo — nenhuma tela nova é
 * reimplementada aqui: Segmentos (TalkXSegmentProgressTable), Destinatários
 * (TalkXRecipientsTable), Mensagens (TalkXPausedMessagesTab), Agendamentos
 * (TalkXScheduleTab), Análises (TalkXPausedAnalyticsTab), Histórico
 * (TalkXOperationalTimeline) e Configurações (TalkXPausedConfigTab). O estado de
 * carregamento/erro/vazio de cada uma vem dos componentes (kit A17).
 */
import React, { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fromTable } from '@/lib/supabaseHelpers';
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { useTalkXResumeChecklist, type TalkXResumeChecklistItemKey } from '@/hooks/integrations/useTalkXResumeChecklist';
import { useTalkXServerResumePrecheck } from '@/hooks/integrations/useTalkXServerResumePrecheck';
import { useTalkXSegmentProgress } from '@/hooks/integrations/useTalkXSegmentProgress';
import { TalkXResumeChecklist } from './TalkXResumeChecklist';
import { TalkXSegmentProgressTable } from './TalkXSegmentProgressTable';
import { TalkXRecipientsTable } from './TalkXRecipientsTable';
import { TalkXOperationalTimeline } from './TalkXOperationalTimeline';
import { TalkXKeyMetricsCard } from './TalkXKeyMetricsCard';
import { TalkXSentSummaryChart } from './TalkXSentSummaryChart';
import { TalkXPausedMessagesTab } from './TalkXPausedMessagesTab';
import { TalkXPausedAnalyticsTab } from './TalkXPausedAnalyticsTab';
import { TalkXPausedConfigTab } from './TalkXPausedConfigTab';
import { TalkXScheduleTab } from './TalkXScheduleTab';
import type { TalkXPausedTab } from '../talkxRoute';

type SummaryChartProps = React.ComponentProps<typeof TalkXSentSummaryChart>;
type KeyMetricsProps = React.ComponentProps<typeof TalkXKeyMetricsCard>;

interface Props {
  tab: TalkXPausedTab;
  campaign: TalkXCampaign;
  onTab: (tab: TalkXPausedTab) => void;
  summary: SummaryChartProps;
  metrics: KeyMetricsProps;
  /** Bloco da Visao Geral (X158) montado pela tela: KPIs, anel e segmentos. */
  overview?: React.ReactNode;
  /** Titulo e recorte do card de historico (X160: so o ciclo de vida). */
  timelineTitle?: string;
  timelineKinds?: React.ComponentProps<typeof TalkXOperationalTimeline>['kinds'];
}

/** Atalho de cada item do checklist leva à aba em que ele se resolve. */
const CHECKLIST_TAB: Partial<Record<TalkXResumeChecklistItemKey, TalkXPausedTab>> = {
  segments: 'segmentos',
  templates: 'mensagens',
};

/** Nome legível do público para as tabelas (a RPC devolve só o id). */
function useSegmentIndex() {
  const { data } = useQuery({
    queryKey: ['talkx-paused-segments'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await fromTable('talkx_segments').select('id, name');
      if (error) throw error;
      return ((data ?? []) as { id: string; name: string }[]);
    },
  });
  const list = useMemo(() => data ?? [], [data]);
  const names = useMemo(() => new Map(list.map((s) => [s.id, s.name])), [list]);
  const resolve = useCallback((id: string | null) => (id ? names.get(id) ?? null : null), [names]);
  const byId = useMemo<Record<string, string>>(() => Object.fromEntries(list.map((s) => [s.id, s.name])), [list]);
  return { list, resolve, byId };
}

export function TalkXPausedTabsPanel({
  tab, campaign, onTab, summary, metrics, overview, timelineTitle, timelineKinds,
}: Props) {
  const segments = useSegmentIndex();
  const progress = useTalkXSegmentProgress(campaign.id);
  const checklist = useTalkXResumeChecklist(campaign);
  const { precheck } = useTalkXServerResumePrecheck(campaign);

  const handleChecklistNavigate = useCallback((key: TalkXResumeChecklistItemKey) => {
    const target = CHECKLIST_TAB[key] ?? 'configuracoes';
    onTab(target);
  }, [onTab]);

  if (tab === 'segmentos') {
    return (
      <TalkXSegmentProgressTable
        rows={progress.data}
        segmentNames={segments.byId}
        isLoading={progress.isLoading}
        isError={progress.isError}
        onRetry={progress.refetch}
        previewSize={progress.rows?.length ?? 0}
      />
    );
  }

  if (tab === 'destinatarios') {
    return (
      <TalkXRecipientsTable
        campaignId={campaign.id}
        segmentName={segments.resolve}
        segments={segments.list}
      />
    );
  }

  if (tab === 'mensagens') {
    return <TalkXPausedMessagesTab campaignId={campaign.id} />;
  }

  if (tab === 'agendamentos') {
    return <TalkXScheduleTab campaign={campaign} precheck={precheck} />;
  }

  if (tab === 'analises') {
    return (
      <div className="space-y-4">
        <TalkXKeyMetricsCard {...metrics} />
        <TalkXPausedAnalyticsTab campaign={campaign} />
      </div>
    );
  }

  if (tab === 'historico') {
    return <TalkXOperationalTimeline campaignId={campaign.id} title={timelineTitle} kinds={timelineKinds} />;
  }

  if (tab === 'configuracoes') {
    return <TalkXPausedConfigTab campaign={campaign} />;
  }

  // Visão Geral (aba canônica): checklist, painéis de acompanhamento e o resumo
  // dos públicos com atalho para a aba Segmentos.
  return (
    <div className="space-y-4">
      <TalkXResumeChecklist
        items={checklist.items}
        onToggle={checklist.toggle}
        onNavigate={handleChecklistNavigate}
        disabled={checklist.isSaving}
      />
      {overview}
      {/* X160 aprovado na main: o ciclo de vida resume o que aconteceu */}
      <TalkXOperationalTimeline
        campaignId={campaign.id}
        title={timelineTitle}
        kinds={timelineKinds}
      />
      <TalkXSentSummaryChart {...summary} />
      <TalkXKeyMetricsCard {...metrics} />
      <TalkXSegmentProgressTable
        rows={progress.data}
        segmentNames={segments.byId}
        isLoading={progress.isLoading}
        isError={progress.isError}
        onRetry={progress.refetch}
        onSelectSegment={() => onTab('segmentos')}
        previewSize={4}
      />
    </div>
  );
}
