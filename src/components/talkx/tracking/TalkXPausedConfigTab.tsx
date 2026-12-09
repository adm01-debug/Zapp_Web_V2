/**
 * X157 — Tela 13 (Campanha Pausada) · aba "Configurações".
 *
 * Somente leitura enquanto a campanha está pausada — a exceção é o botão
 * "Editar limites" (X154/E78), que é o ajuste permitido a qualquer momento e
 * vale a partir do próximo envio.
 */
import React, { useCallback, useState } from 'react';
import { Activity } from 'lucide-react';
import { toast } from 'sonner';
import { useTalkX, type TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { fmtDateTime, MetaRow, RailCard } from '../talkxShared';
import { msToSeconds } from '../talkxLimits';
import {
  EMPTY_LIMITS_DRAFT, formatSendDays, limitsDraftFromCampaign,
  type TalkXLimitsDraft, type TalkXLimitsPayload,
} from './talkxCampaignRules';
import { TalkXLimitsDialog } from './TalkXLimitsDialog';

const SPEED_LABEL: Record<string, string> = {
  slow: 'Lento (seguro)', moderate: 'Moderado', fast: 'Rápido',
};

export function TalkXPausedConfigTab({ campaign }: { campaign: TalkXCampaign }) {
  const { updateCampaignLimits } = useTalkX();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<TalkXLimitsDraft>(EMPTY_LIMITS_DRAFT);

  const openLimits = useCallback(() => {
    setDraft(limitsDraftFromCampaign(campaign));
    setOpen(true);
  }, [campaign]);
  const changeLimits = useCallback((patch: Partial<TalkXLimitsDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  }, []);
  const saveLimits = useCallback(async (limits: TalkXLimitsPayload) => {
    try {
      await updateCampaignLimits.mutateAsync({
        id: campaign.id,
        expectedRevision: campaign.revision ?? null,
        limits,
      });
      setOpen(false);
      toast.success('Limites atualizados. Vale a partir do próximo envio.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      toast.error(msg.includes('stale_revision')
        ? 'A campanha mudou em outra aba. Recarregue e tente de novo.'
        : 'Erro ao salvar limites.');
    }
  }, [campaign, updateCampaignLimits]);

  const daysLabel = formatSendDays(campaign.send_weekdays);

  return (
    <>
      <RailCard
        title="Configurações da Campanha"
        subtitle="Somente leitura enquanto a campanha está pausada"
        color="amber"
        icon={Activity}
        right={(
          <button
            type="button"
            onClick={openLimits}
            className="h-8 px-3 rounded-lg border border-primary/40 bg-primary/10 text-primary text-2xs font-semibold hover:bg-primary/20"
          >
            Editar limites
          </button>
        )}
      >
        <div className="pt-1 space-y-0.5">
          <MetaRow label="Velocidade" value={SPEED_LABEL[campaign.speed_profile ?? ''] ?? campaign.speed_profile ?? '—'} />
          <MetaRow label="Intervalo entre msgs" value={`${msToSeconds(campaign.send_interval_min)}s – ${msToSeconds(campaign.send_interval_max)}s`} />
          <MetaRow label="Delay de digitação" value={`${campaign.typing_delay_min}s – ${campaign.typing_delay_max}s`} />
          <MetaRow
            label="Janela de envio"
            value={campaign.send_window_start
              ? `${campaign.send_window_start.slice(0, 5)} – ${campaign.send_window_end?.slice(0, 5) ?? '—'}`
              : 'Sem restrição'}
          />
          <MetaRow label="Horário comercial" value={campaign.business_hours_only ? 'Sim' : 'Não'} />
          {daysLabel !== null && <MetaRow label="Dias de envio" value={daysLabel} />}
          {campaign.schedule_timezone ? <MetaRow label="Fuso horário" value={campaign.schedule_timezone} /> : null}
          <MetaRow label="Iniciada em" value={fmtDateTime(campaign.started_at) ?? '—'} />
          <MetaRow label="Pausada em" value={fmtDateTime(campaign.paused_at) ?? 'Sem data registrada'} />
        </div>
      </RailCard>

      <TalkXLimitsDialog
        open={open}
        onOpenChange={setOpen}
        draft={draft}
        onChange={changeLimits}
        onSave={saveLimits}
        saving={updateCampaignLimits.isPending}
      />
    </>
  );
}
