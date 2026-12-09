// TalkXCampaignPaused.tsx — Tela 13: "Campanha Pausada" (X156 · F11 Acompanhar campanha)
//
// Antes desta tela, uma campanha `paused` abria `TalkXCampaignRunning` sob o
// título "Campanha em Andamento": não havia nome da campanha, data da pausa,
// banner de pausa nem confirmação para retomar/encerrar.
import React, { useEffect, useState } from 'react';
import { ChevronLeft, Pause, Play, RefreshCw, Square } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTalkX, type TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { useTalkXMonitorPanel } from '@/hooks/integrations/useTalkXMonitorPanel';
import { useTalkXSegmentProgress } from '@/hooks/integrations/useTalkXSegmentProgress';
import { fromTable, supabase } from '@/lib/supabaseHelpers';
import {
  AlertCard, IconTile, TalkXEmptyState, TalkXQueryBoundary, TalkXSkeletonRows,
  fmtDateTime,
} from './talkxShared';
import {
  TalkXLifecycleDialog,
  useTalkXLifecycleWith,
  type TalkXLifecycleIntent,
  type TalkXLifecycleOptions,
} from './useTalkXLifecycle';
import { TalkXSentSummaryChart } from './tracking/TalkXSentSummaryChart';
import { TalkXOperationalTimeline } from './tracking/TalkXOperationalTimeline';
import { TIMELINE_LIFECYCLE_KINDS } from './tracking/talkxTimelineCopy';
import { TalkXKeyMetricsCard } from './tracking/TalkXKeyMetricsCard';
import { TalkXCampaignPausedOverview } from './tracking/TalkXCampaignPausedOverview';
import { TalkXResumeChecklist } from './tracking/TalkXResumeChecklist';
import { useTalkXResumeChecklist } from '@/hooks/integrations/useTalkXResumeChecklist';
import {
  TALKX_PAUSED_TABS, TALKX_PAUSED_TAB_LABELS, goPausedTab, parseTalkXPausedTabRoute,
  replaceTalkXPausedTabRoute, type TalkXPausedTab,
} from './talkxRoute';
import { TalkXPausedTabsPanel } from './tracking/TalkXPausedTabsPanel';
import {
  SUMMARY_WINDOWS,
  buildSentSummaryPoints,
  type TalkXReportHourBucket,
  type TalkXSummaryWindow,
} from './tracking/talkxSentSummary';
import {
  KEY_METRICS_NO_BASELINE,
  benchmarksFromJson,
  keyMetricsFromCampaign,
} from './tracking/talkxKeyMetrics';

// X051: o diálogo único mantém o vocabulário desta tela ("Encerrar"). Constante de
// módulo — o controlador pede objeto estável para não recalcular o texto a cada render.
const PAUSED_LIFECYCLE_COPY: TalkXLifecycleOptions['copy'] = {
  cancel: {
    title: 'Encerrar campanha?',
    description: 'Os destinatários restantes não receberão a mensagem. Esta ação não pode ser desfeita.',
    confirmLabel: 'Encerrar',
    cancelLabel: 'Voltar',
    pendingLabel: 'Encerrando…',
  },
};

/** Erro em português no lugar do texto cru da Edge (ex.: "non-2xx status code"). */
function pausedLifecycleError(intent: TalkXLifecycleIntent): string {
  if (intent.kind === 'resume') return 'Erro ao retomar a campanha.';
  if (intent.kind === 'cancel') return 'Erro ao encerrar a campanha.';
  return 'Não foi possível concluir a ação.';
}

interface Props {
  campaignId: string;
  onBack: () => void;
  /** Nome de quem pausou (resolvido pelo contêiner a partir de `paused_by`). */
  pausedByName?: string | null;
  /** Avisa o contêiner pai que a campanha saiu de "pausada" (retomada/encerrada por fora). */
  onStatusChange: (campaign: TalkXCampaign) => void;
}

export function TalkXCampaignPaused({ campaignId, onBack, pausedByName, onStatusChange }: Props) {
  const {
    campaigns, isLoading, isFetching, isError, error, refetchCampaigns,
    startCampaign, pauseCampaign, cancelCampaign, updateCampaign,
  } = useTalkX();
  // Deriva sempre da consulta: a linha do banco é a única fonte do status.
  const campaign = campaigns.find((c) => c.id === campaignId) ?? null;

  // A pausa pode acabar sem passar por esta tela (retomada pelo Monitor, pelo
  // agendador dentro da janela de envio, ou encerrada em outra aba). Quem
  // decide o destino é o contêiner pai — aqui só avisamos a mudança.
  useEffect(() => {
    if (campaign && campaign.status !== 'paused') onStatusChange(campaign);
  }, [campaign, onStatusChange]);

  // X051: retomar e encerrar passam pelo controlador único do ciclo de vida (o
  // mesmo das outras 4 telas), com as operações deste `useTalkX` — um só canal
  // realtime. Retomar é um clique (decisão do dono, 2026-11-13); o aviso de
  // sucesso/erro é o do próprio `startCampaign`. Encerrar abre o diálogo único;
  // o erro fica dentro dele para tentar de novo.
  const lifecycle = useTalkXLifecycleWith(
    { startCampaign, pauseCampaign, cancelCampaign, updateCampaign },
    {
      onSuccess: (intent) => {
        if (intent.kind !== 'cancel') return;
        toast.warning('Campanha encerrada.');
        onBack();
      },
      errorMessage: pausedLifecycleError,
      copy: PAUSED_LIFECYCLE_COPY,
    },
  );

  // Painéis X160 — dados do painel + RPC de benchmarks (T13-050…T13-066).
  // Best-effort por fonte: o painel nunca apaga o cabeçalho nem as ações; fonte
  // indisponível vira série vazia / métricas da linha / valores sem comparativo.
  const [summaryWindow, setSummaryWindow] = useState<TalkXSummaryWindow>('24h');
  // X158 — filtro de público da Visão Geral. `null` = "Todos os segmentos" (o
  // painel recebe `p_segment_id = NULL`, a campanha inteira).
  const [segmentId, setSegmentId] = useState<string | null>(null);
  const overviewPanel = useTalkXMonitorPanel(campaign?.id, { segmentId, refetchInterval: false });
  const segmentProgress = useTalkXSegmentProgress(campaign?.id);
  // X159: "Checklist para retomar" — cinco itens; o hook só lê com a campanha pausada.
  const resumeChecklist = useTalkXResumeChecklist(campaign);
  const segmentNamesQuery = useQuery({
    queryKey: ['talkx-paused-queue-segment', campaign?.id ?? null],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('talkx_campaign_queue_by_segment', {
        p_campaign_id: campaign?.id ?? '',
      });
      if (error) throw error;
      const rows = (data as unknown as { by_segment?: Array<{ segment_id: string | null; segment_name: string }> } | null)
        ?.by_segment ?? [];
      return Object.fromEntries(
        rows
          .filter((row) => row.segment_id && row.segment_name)
          .map((row) => [row.segment_id as string, row.segment_name]),
      );
    },
    enabled: !!campaign,
    staleTime: 60_000,
  });
  const panelsQuery = useQuery({
    queryKey: ['talkx-paused-panels', campaign?.id ?? null, summaryWindow],
    queryFn: async () => {
      const fallback = {
        points: [],
        metrics: keyMetricsFromCampaign(campaign ?? {}, null),
        benchmarks: { ...KEY_METRICS_NO_BASELINE },
      };
      if (!campaign) return fallback;
      const minutes = SUMMARY_WINDOWS.find((w) => w.id === summaryWindow)?.minutes ?? 1440;

      let hourly: TalkXReportHourBucket[] = [];
      let avgReplySeconds: unknown = null;
      try {
        const { data, error } = await supabase.rpc('talkx_campaign_report', { p_campaign: campaign.id });
        if (error) throw error;
        const report = (data ?? {}) as { hourly_series?: unknown; kpis?: { avg_reply_secs?: unknown } };
        if (Array.isArray(report.hourly_series)) hourly = report.hourly_series as TalkXReportHourBucket[];
        avgReplySeconds = report.kpis?.avg_reply_secs ?? null;
      } catch {
        // painel indisponível: série vazia, métricas vêm da linha da campanha.
      }

      // Respostas por hora — o canal que o painel não devolve por balde.
      let replies: string[] = [];
      try {
        const { data, error } = await fromTable('talkx_recipients')
          .select('replied_at')
          .eq('campaign_id', campaign.id)
          .not('replied_at', 'is', null)
          .order('replied_at', { ascending: false })
          .limit(2000);
        if (error) throw error;
        replies = ((data ?? []) as Array<{ replied_at: unknown }>)
          .map((r) => r.replied_at)
          .filter((t): t is string => typeof t === 'string' && t.length > 0);
      } catch {
        // sem respostas por hora: a série mostra só enviados/entregues.
      }

      let benchmarks = { ...KEY_METRICS_NO_BASELINE };
      try {
        const { data, error } = await supabase.rpc('talkx_benchmarks');
        if (error) throw error;
        benchmarks = benchmarksFromJson(data);
      } catch {
        // sem base histórica: valores sem comparativo.
      }

      return {
        points: buildSentSummaryPoints(hourly, replies, minutes),
        metrics: keyMetricsFromCampaign(campaign, avgReplySeconds),
        benchmarks,
      };
    },
    enabled: !!campaign,
  });
  const panelsLoading = panelsQuery.isLoading;
  const panels = panelsQuery.data;

  // X157 — a aba aberta mora no endereço (`&ptab=`): recarregar ou compartilhar
  // o link mantém a aba. `goPausedTab` faz pushState e dispara `popstate`, então
  // o estado é sempre lido da URL, nunca escrito por fora dela.
  const [tab, setTab] = useState<TalkXPausedTab>(() => parseTalkXPausedTabRoute(window.location.search).tab);
  useEffect(() => {
    const sync = () => {
      const parsed = parseTalkXPausedTabRoute(window.location.search);
      setTab(parsed.tab);
      // `ptab` duplicado/desconhecido: reescreve o endereço sem criar histórico.
      if (parsed.needsNormalization) replaceTalkXPausedTabRoute(parsed.tab);
    };
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  return (
    <TalkXQueryBoundary
      query={{ isLoading, isFetching, isError, error }}
      entity="as campanhas"
      onRetry={() => { void refetchCampaigns(); }}
      skeleton={<TalkXSkeletonRows rows={3} variant="cards" />}
      isEmpty={!campaign}
      empty={(
        <TalkXEmptyState
          title="Campanha pausada não encontrada"
          description="Ela pode ter sido retomada, encerrada ou removida. Volte para a lista de campanhas e abra novamente."
        />
      )}
    >
      {campaign ? (
        <div className="min-h-full bg-background p-3 md:p-4 lg:p-6 space-y-4">
          {/* Cabeçalho */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <button type="button" onClick={onBack} aria-label="Voltar" className="p-1.5 rounded-lg hover:bg-muted/50 shrink-0">
                <ChevronLeft className="w-5 h-5 text-foreground-secondary" />
              </button>
              <IconTile icon={Pause} color="amber" size={40} glow />
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-foreground leading-tight truncate">
                  Campanha Pausada • {campaign.name}
                </h1>
                <p className="text-xs text-foreground-secondary">Retome para continuar os envios ou encerre a campanha</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => { void refetchCampaigns(); }}
                title="Atualizar"
                aria-label="Atualizar"
                className="h-9 w-9 flex items-center justify-center rounded-lg border border-border/70 bg-input/40 hover:bg-muted/50"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Banner de pausa */}
          <AlertCard tone="warning">
            <p className="font-semibold text-[13px]">Campanha pausada</p>
            <p className="mt-1">
              Nenhum novo contato será processado até que a campanha seja retomada. Mensagens já em voo continuam
              sendo entregues.
            </p>
            <p className="mt-1 text-2xs">
              {pausedByName
                ? `Pausada por ${pausedByName}${campaign.paused_at ? ` em ${fmtDateTime(campaign.paused_at)}` : ''}`
                : campaign.paused_at ? `Pausada em ${fmtDateTime(campaign.paused_at)}` : 'Pausada sem data registrada'}
            </p>
          </AlertCard>

          {/* X157 — faixa das 8 abas do kit, cada uma com endereço */}
          <div className="rounded-xl border border-border/70 bg-card/60 p-1 overflow-x-auto">
            <div role="tablist" aria-label="Abas da campanha pausada" className="flex items-center gap-1 min-w-max">
              {TALKX_PAUSED_TABS.map((id) => {
                const active = id === tab;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => goPausedTab(id)}
                    className={`h-8 px-3 rounded-lg text-2xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-primary/15 text-primary border border-primary/40'
                        : 'text-foreground-secondary border border-transparent hover:bg-muted/40'
                    }`}
                  >
                    {TALKX_PAUSED_TAB_LABELS[id]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conteúdo da aba (X157). Visão Geral reúne X158 (KPIs, anel e
              segmentos) e X160 (série, benchmarks, checklist e resumo). */}
          <TalkXPausedTabsPanel
            tab={tab}
            campaign={campaign}
            onTab={goPausedTab}
            timelineTitle="Linha do Tempo da Campanha"
            timelineKinds={TIMELINE_LIFECYCLE_KINDS}
            overview={(
              <TalkXCampaignPausedOverview
                campaign={campaign}
                spark={overviewPanel.panel?.spark ?? null}
                segments={segmentProgress.data}
                segmentNames={segmentNamesQuery.data}
                segmentsLoading={segmentProgress.isLoading}
                segmentsError={segmentProgress.isError}
                onRetrySegments={() => { void segmentProgress.refetch(); }}
                segmentId={segmentId}
                onSegmentChange={setSegmentId}
              />
            )}
            summary={{
              points: panels?.points ?? [],
              windowId: summaryWindow,
              onWindowChange: setSummaryWindow,
              pausedAt: campaign.paused_at ?? null,
              loading: panelsLoading,
            }}
            metrics={{
              metrics: panels?.metrics ?? keyMetricsFromCampaign(campaign, null),
              benchmarks: panels?.benchmarks ?? { ...KEY_METRICS_NO_BASELINE },
            }}
          />
          />
          {/* Ações */}
          <div className="rounded-2xl bg-card border border-border/70 p-4">
            <p className="text-[13px] font-bold text-foreground mb-3">Ações da Campanha</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => lifecycle.request({ kind: 'resume', target: { id: campaign.id, name: campaign.name } })}
                disabled={lifecycle.isPending}
                aria-busy={lifecycle.pendingKind === 'resume'}
                className="h-9 px-4 rounded-lg border border-primary/40 bg-primary/10 text-primary text-xs font-semibold flex items-center gap-2 hover:bg-primary/20 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Play className="w-4 h-4" />{lifecycle.pendingKind === 'resume' ? 'Retomando…' : 'Retomar campanha'}
              </button>
              <button
                type="button"
                onClick={() => lifecycle.request({
                  kind: 'cancel',
                  target: { id: campaign.id, name: campaign.name },
                  details: [{ label: 'Campanha', value: campaign.name }],
                })}
                className="h-9 px-4 rounded-lg border border-destructive/30 bg-destructive/8 text-destructive text-xs font-semibold flex items-center gap-2 hover:bg-destructive/15 ml-auto"
              >
                <Square className="w-4 h-4" />Encerrar campanha
              </button>
            </div>
          </div>

          {/* Diálogo único do ciclo de vida (encerrar) */}
          <TalkXLifecycleDialog controller={lifecycle} />
        </div>
      ) : null}
    </TalkXQueryBoundary>
  );
}
