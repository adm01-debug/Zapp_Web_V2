import { useMemo } from 'react';
import { useTalkXCampaignSummary } from '@/hooks/integrations/useTalkXCampaignSummary';
import { completedRules } from './useCampaignEditor';
import { estimateSeconds, fmtDurationShort, fmtInt, fmtPct } from './talkxShared';
import type { WizardState } from './TalkXCampaignWizard';

/**
 * X131 — resumo do público do wizard calculado no SERVIDOR, em um lugar só.
 *
 * Antes, só o rail lia a RPC `talkx_resolve_audience` (modo `count`); a
 * "Duração estimada" e as etapas Entrega/Revisão seguiam com a contagem local
 * do editor (`eligibleCount = audienceTotal - suppressedCount`, com supressão
 * sempre 0 para segmento) e divergiam do rail. O wizard chama este hook uma vez
 * e repassa o resultado ao rail, à Entrega e à Revisão.
 *
 * `status`:
 *  - `server`        → números do servidor valem (`total`, `eligible`, `suppressed`, `durationLabel`);
 *  - `loading`/`error` → consulta em curso / falhou: a tela mostra "…"/"—";
 *  - `manual`        → seleção manual sem regras: o público é a própria seleção (local);
 *  - `manualNarrows` → seleção manual + regras: o disparo manda `contact_ids` e o
 *                      servidor conta só as regras — nenhum número do servidor vale;
 *  - `none`          → sem recorte consultável (origem sem filtro, segmento não escolhido).
 */
export type WizardAudienceStatus = 'server' | 'loading' | 'error' | 'manual' | 'manualNarrows' | 'none';

export interface WizardAudienceSummary {
  status: WizardAudienceStatus;
  /** Contagens do servidor; só valem com `status === 'server'`. */
  total: number;
  eligible: number;
  suppressed: number;
  /** Duração estimada a partir dos elegíveis do servidor (`null` sem elegíveis). */
  durationLabel: string | null;
  /** Tamanho da seleção manual (origem `contacts`). */
  manualCount: number;
}

type WizardAudienceInput = Pick<
  WizardState,
  'audienceRules' | 'audienceSource' | 'segmentIds' | 'selectedContacts' | 'typingDelay' | 'sendInterval'
>;

export function useWizardAudienceSummary(ed: WizardAudienceInput): WizardAudienceSummary {
  const completeRules = useMemo(() => completedRules(ed.audienceRules ?? { groups: [] }), [ed.audienceRules]);
  const hasRules = completeRules.groups.some((group) => group.rules.length > 0);
  const summarySegmentIds = ed.audienceSource === 'segment' ? ed.segmentIds : [];
  const hasSegments = summarySegmentIds.length > 0;
  // X125: a origem CRM 360 sempre tem resumo (o universo vinculado), com ou sem filtro.
  const isCrm360 = ed.audienceSource === 'crm360';
  const summaryEnabled = (ed.audienceSource === 'contacts' && hasRules) || hasSegments || isCrm360;
  // Mesma chave de consulta de sempre: rail, Entrega e Revisão dividem o cache (sem RPC extra).
  const summary = useTalkXCampaignSummary({
    rules: ed.audienceSource === 'contacts' ? completeRules : null,
    segmentIds: hasSegments ? summarySegmentIds : null,
    crm360: isCrm360,
    enabled: summaryEnabled,
  });
  const manualCount = ed.audienceSource === 'contacts' ? ed.selectedContacts.length : 0;
  const manualNarrows = manualCount > 0 && hasRules;

  let status: WizardAudienceStatus = 'none';
  if (manualNarrows) status = 'manualNarrows';
  else if (summaryEnabled) status = summary.isLoading ? 'loading' : summary.isError ? 'error' : 'server';
  else if (manualCount > 0) status = 'manual';

  const [typingMin, typingMax] = ed.typingDelay;
  const [intervalMin, intervalMax] = ed.sendInterval;
  // `estimateSeconds` recebe milissegundos (como em useCampaignEditor); os controles guardam segundos.
  const durationLabel = summary.eligible > 0
    ? fmtDurationShort(estimateSeconds(summary.eligible, typingMin * 1000, typingMax * 1000, intervalMin * 1000, intervalMax * 1000))
    : null;

  return {
    status,
    total: summary.total,
    eligible: summary.eligible,
    suppressed: summary.suppressed,
    durationLabel,
    manualCount,
  };
}

/**
 * Duração a mostrar: a do servidor quando há resumo; "…" carregando; "—" quando
 * nenhum número vale (erro, manual + regras); a estimativa local do editor no
 * caso manual sem regras (o público é a própria seleção) ou sem resumo.
 */
export function wizardDurationLabel(
  audience: WizardAudienceSummary | undefined,
  localEstimate: string | null,
): string | null {
  if (!audience) return localEstimate;
  switch (audience.status) {
    case 'server': return audience.durationLabel;
    case 'loading': return '…';
    case 'error':
    case 'manualNarrows': return '—';
    default: return localEstimate;
  }
}

/**
 * Números do público para Entrega/Revisão. Com o resumo do servidor
 * (`status === 'server'`) valem os dele; carregando/erro mostram "…"/"—"; no caso
 * manual (ou sem `audience`, como nos renders isolados) vale o local do editor.
 */
export function wizardAudienceNumbers(
  audience: WizardAudienceSummary | undefined,
  ed: Pick<WizardState, 'eligibleCount' | 'suppressedCount' | 'audienceTotal' | 'estimatedTime'>,
) {
  const server = audience?.status === 'server' ? audience : null;
  const pendingText = audience?.status === 'loading' ? '…' : audience?.status === 'error' ? '—' : null;
  const eligible = server ? server.eligible : ed.eligibleCount;
  const suppressed = server ? server.suppressed : ed.suppressedCount;
  const total = server ? server.total : ed.audienceTotal;
  return {
    pending: pendingText !== null,
    eligible,
    suppressed,
    eligibleText: pendingText ?? fmtInt(eligible),
    suppressedText: pendingText ?? fmtInt(suppressed),
    suppressedPct: pendingText ? '' : fmtPct(suppressed, total),
    duration: wizardDurationLabel(audience, ed.estimatedTime),
  };
}
