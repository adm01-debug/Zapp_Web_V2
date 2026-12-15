// X158 — Visão Geral da tela 13 (Campanha Pausada).
//
// Junta os três blocos que o mock da tela 13 pede:
//   1. os 4 KPIs por audiência (TalkXLiveKpiRow · variante `tela13`);
//   2. o anel de 3 fatias (TalkXProgressRing) com o seletor de público;
//   3. o card "Segmentos da Campanha" com o status de cada público.
//
// Apresentacional: quem lê o banco é `TalkXCampaignPaused` (painel X140, progresso
// por segmento X142). Aqui só se decide o que desenhar — e nada é inventado: bloco
// sem fonte simplesmente não aparece (regra A9).
import { useMemo } from 'react';
import { Activity } from 'lucide-react';
import { RailCard } from '../talkxShared';
import { TalkXLiveKpiRow, type TalkXLiveKpiSpark } from './TalkXLiveKpiRow';
import { TalkXProgressRing } from './TalkXProgressRing';
import { TalkXSegmentProgressTable } from './TalkXSegmentProgressTable';
import {
  segmentLabel,
  type TalkXSegmentProgressRpcRow,
} from './talkxSegmentProgress';

/** Contadores da própria campanha (a linha de `talkx_campaigns`). */
export interface TalkXPausedOverviewCampaign {
  total_recipients: number;
  sent_count: number;
  delivered_count: number;
  replied_count?: number | null;
  failed_count: number;
  outcome_unknown_count?: number | null;
}

export interface TalkXCampaignPausedOverviewProps {
  campaign: TalkXPausedOverviewCampaign;
  /** Mini-barras do painel (X140). Sem série, o cartão fica só com o número. */
  spark?: TalkXLiveKpiSpark | null;
  /** Linhas de `talkx_campaign_segment_progress` (X142). */
  segments?: TalkXSegmentProgressRpcRow[] | null;
  segmentNames?: Record<string, string> | null;
  segmentsLoading?: boolean;
  segmentsError?: boolean;
  onRetrySegments?: () => void;
  /** `null` = "Todos os segmentos" (o painel recebe `p_segment_id = NULL`). */
  segmentId: string | null;
  onSegmentChange: (segmentId: string | null) => void;
}

/** Valor do select para "todos": string vazia, porque `option value` não aceita null. */
const TODOS = 'all';

export function TalkXCampaignPausedOverview({
  campaign,
  spark,
  segments,
  segmentNames,
  segmentsLoading = false,
  segmentsError = false,
  onRetrySegments,
  segmentId,
  onSegmentChange,
}: TalkXCampaignPausedOverviewProps) {
  const outcomeUnknown = campaign.outcome_unknown_count ?? 0;
  const processed = campaign.sent_count + campaign.failed_count + outcomeUnknown;
  const audience = campaign.total_recipients;

  const opcoes = useMemo(() => {
    const vistos = new Set<string>();
    const lista: { id: string; label: string }[] = [];
    for (const row of segments ?? []) {
      if (!row.segment_id || vistos.has(row.segment_id)) continue;
      vistos.add(row.segment_id);
      lista.push({ id: row.segment_id, label: segmentLabel(row.segment_id, row.position, segmentNames) });
    }
    return lista;
  }, [segments, segmentNames]);

  // "Segmentos pendentes" vem da própria RPC: `total_segments`/`pending_segments`
  // se repetem em toda linha, então a primeira basta.
  const primeiro = segments?.[0] ?? null;
  const segmentos = primeiro
    ? { total: Number(primeiro.total_segments ?? 0), pending: Number(primeiro.pending_segments ?? 0) }
    : null;

  return (
    <div data-testid="talkx-paused-overview" className="space-y-4">
      <TalkXLiveKpiRow
        variant="tela13"
        panel={{
          sent: campaign.sent_count,
          delivered: campaign.delivered_count,
          replied: campaign.replied_count ?? 0,
          failed: campaign.failed_count,
          outcome_unknown: outcomeUnknown,
          audience,
          spark: spark ?? undefined,
          segments: segmentos,
        }}
      />

      <RailCard
        title="Progresso da Campanha"
        subtitle="Acompanhamento da execução por audiência"
        color="blue"
        icon={Activity}
        right={(
          <select
            aria-label="Segmento"
            value={segmentId ?? TODOS}
            onChange={(evento) => {
              const valor = evento.target.value;
              onSegmentChange(valor === TODOS ? null : valor);
            }}
            className="h-8 max-w-[190px] rounded-lg border border-border/70 bg-input/40 px-2 text-2xs text-foreground"
          >
            <option value={TODOS}>Todos os segmentos</option>
            {opcoes.map((opcao) => (
              <option key={opcao.id} value={opcao.id}>{opcao.label}</option>
            ))}
          </select>
        )}
      >
        <div className="pt-2">
          <TalkXProgressRing audience={audience} processed={processed} failed={campaign.failed_count} />
        </div>
      </RailCard>

      <TalkXSegmentProgressTable
        title="Segmentos da Campanha"
        subtitle="Status de cada segmento na execução"
        showStatus
        previewSize={4}
        rows={segments}
        segmentNames={segmentNames ?? undefined}
        isLoading={segmentsLoading}
        isError={segmentsError}
        onRetry={onRetrySegments}
        onSelectSegment={onSegmentChange}
      />
    </div>
  );
}
