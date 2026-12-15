/**
 * X157 — Tela 13 (Campanha Pausada) · aba "Agendamentos".
 *
 * Mostra o agendamento da campanha pausada sem sair da tela: tipo (envio único ou
 * recorrência), janela de envio, dias, fuso, o estado da janela agora e se a
 * retomada acontece sozinha. Quando a série tem próxima ocorrência já criada pelo
 * servidor, a data dela vem do banco — nada é calculado no front.
 */
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, Repeat } from 'lucide-react';
import { fromTable } from '@/lib/supabaseHelpers';
import { MetaRow, RailCard, fmtDateTime } from '../talkxShared';
import type { TalkXServerResumePrecheck } from '@/hooks/integrations/useTalkXServerResumePrecheck';
import { buildScheduleRows, scheduleKindLabel, type TalkXScheduleCampaign } from './talkxScheduleTab';

interface Props {
  campaign: TalkXScheduleCampaign & { recurrence_next_campaign_id?: string | null };
  precheck: TalkXServerResumePrecheck | null;
}

/** Próxima ocorrência da série: a campanha que o servidor já criou (se houver). */
function useNextOccurrence(campaignId: string | null) {
  return useQuery({
    queryKey: ['talkx-schedule-next-occurrence', campaignId],
    enabled: !!campaignId,
    queryFn: async () => {
      const { data, error } = await fromTable('talkx_campaigns')
        .select('id, name, scheduled_at')
        .eq('id', campaignId as string)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as { id: string; name: string | null; scheduled_at: string | null } | null;
    },
  });
}

export function TalkXScheduleTab({ campaign, precheck }: Props) {
  const nextQuery = useNextOccurrence(campaign.recurrence_next_campaign_id ?? null);
  const next = nextQuery.data ?? null;
  const recurring = scheduleKindLabel(campaign) !== 'Envio único';

  const rows = buildScheduleRows(campaign, precheck, {
    scheduledAt: fmtDateTime(campaign.scheduled_at),
    recurrenceEndAt: fmtDateTime(campaign.recurrence_end_at),
  });

  return (
    <div className="space-y-4">
      <RailCard
        title="Agendamentos da Campanha"
        subtitle="Quando esta campanha envia e o que acontece quando a janela abre"
        color="blue"
        icon={CalendarClock}
      >
        <div className="pt-1">
          {rows.map((row) => <MetaRow key={row.label} label={row.label} value={row.value} />)}
        </div>
      </RailCard>

      {recurring && (
        <RailCard title="Recorrência" subtitle="Série de campanhas desta mesma mensagem" color="amber" icon={Repeat}>
          <div className="pt-1 space-y-2">
            <MetaRow label="Frequência" value={scheduleKindLabel(campaign)} />
            {next ? (
              <>
                <MetaRow label="Próxima ocorrência" value={next.name ?? 'Campanha da série'} />
                <MetaRow label="Agendada para" value={fmtDateTime(next.scheduled_at) ?? 'Ainda sem data'} />
              </>
            ) : (
              <p className="text-xs text-foreground-secondary">
                {nextQuery.isLoading
                  ? 'Consultando a próxima ocorrência…'
                  : 'Nenhuma próxima ocorrência criada ainda — o servidor cria a seguinte quando esta é encerrada.'}
              </p>
            )}
          </div>
        </RailCard>
      )}
    </div>
  );
}
