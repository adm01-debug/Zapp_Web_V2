/**
 * X157 — Tela 13 (Campanha Pausada) · aba "Análises".
 *
 * Resultados já apurados (contagens da linha da campanha) + resultado por
 * variante quando o A/B está ligado (X065). Sem ETA nem ritmo: campanha pausada
 * não está enviando, então "tempo para concluir" seria número inventado.
 */
import React, { useCallback, useState } from 'react';
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';
import {
  useTalkXAbStats, useDecidirTalkXAbWinner, TALKX_AB_MOTIVO_LABEL,
  type TalkXAbMetric,
} from '@/hooks/integrations/useTalkXAbStats';
import { fmtInt } from '../talkxShared';
import { TalkXAbTestResults } from './TalkXAbTestResults';

export function TalkXPausedAnalyticsTab({ campaign }: { campaign: TalkXCampaign }) {
  const abLigado = Boolean(campaign.ab_enabled);
  const ab = useTalkXAbStats(campaign.id, abLigado, false);
  const decidirAb = useDecidirTalkXAbWinner(campaign.id);
  const [motivoAb, setMotivoAb] = useState<string | null>(null);
  const decidirVencedora = useCallback((variantId?: string | null) => {
    setMotivoAb(null);
    decidirAb.mutate(variantId, {
      onSuccess: (resultado) => {
        if (resultado?.status === 'decided') return;
        const motivo = resultado?.status === 'insufficient_data' ? resultado.reason : '';
        setMotivoAb(TALKX_AB_MOTIVO_LABEL[motivo] ?? 'Ainda não há base para decidir a vencedora.');
      },
      onError: (erro: unknown) => {
        setMotivoAb(erro instanceof Error ? erro.message : 'Não foi possível decidir a vencedora.');
      },
    });
  }, [decidirAb]);

  const outcomeUnknown = campaign.outcome_unknown_count ?? 0;
  const totalProcessed = campaign.sent_count + campaign.failed_count + outcomeUnknown;
  const pending = Math.max(0, campaign.total_recipients - totalProcessed);
  const deliveryRate = campaign.sent_count > 0 ? Math.round((campaign.delivered_count / campaign.sent_count) * 1000) / 10 : null;
  const failRate = totalProcessed > 0 ? Math.round((campaign.failed_count / totalProcessed) * 1000) / 10 : null;

  const metrics: { label: string; value: string; sub?: string }[] = [
    { label: 'Total de destinatários', value: fmtInt(campaign.total_recipients) },
    { label: 'Enviadas', value: fmtInt(campaign.sent_count), sub: campaign.total_recipients > 0 ? `${Math.round((campaign.sent_count / campaign.total_recipients) * 100)}% do total` : undefined },
    { label: 'Entregues', value: fmtInt(campaign.delivered_count), sub: deliveryRate !== null ? `${deliveryRate.toString().replace('.', ',')}% das enviadas` : undefined },
    { label: 'Falhas', value: fmtInt(campaign.failed_count), sub: failRate !== null ? `${failRate.toString().replace('.', ',')}% do processado` : undefined },
    { label: 'A confirmar', value: fmtInt(outcomeUnknown) },
    { label: 'Pendentes', value: fmtInt(pending) },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {metrics.map(({ label, value, sub }) => (
          <div key={label} className="rounded-xl border border-border/60 bg-card p-3">
            <p className="text-2xl font-bold text-foreground">{value}</p>
            <p className="text-2xs font-semibold text-foreground-secondary mt-0.5">{label}</p>
            {sub && <p className="text-3xs text-muted-foreground mt-0.5">{sub}</p>}
          </div>
        ))}
      </div>

      <TalkXAbTestResults
        abEnabled={campaign.ab_enabled}
        metric={(campaign.ab_metric ?? 'reply_rate') as TalkXAbMetric}
        minSample={campaign.ab_min_sample ?? 50}
        winnerVariantId={campaign.ab_winner_variant_id}
        variants={ab.variants}
        isLoading={ab.isLoading}
        isError={ab.isError}
        onRetry={() => { void ab.refetch(); }}
        onDecidir={decidirVencedora}
        decidindo={decidirAb.isPending}
        motivoNaoDecidiu={motivoAb}
      />
    </div>
  );
}
