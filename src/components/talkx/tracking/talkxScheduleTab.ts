/**
 * X157 — Tela 13 (Campanha Pausada) · aba "Agendamentos".
 *
 * A aba responde a três perguntas antes de o operador retomar: quando esta
 * campanha foi agendada, dentro de que janela ela envia e se a retomada vai
 * acontecer sozinha. Fonte: a própria linha da campanha (`scheduled_at`,
 * `send_window_*`, `send_weekdays`, `schedule_timezone`, `recurrence_*`) e a
 * pré-checagem do servidor (`talkx_campaign_resume_precheck`), que devolve
 * `window_open` — a RPC NÃO devolve a próxima abertura, então o texto usa o
 * início da própria janela no fuso da campanha em vez de inventar um horário.
 */
import type { TalkXCampaign, TalkXRecurrenceFrequency } from '@/hooks/integrations/useTalkX';
import type { TalkXServerResumePrecheck } from '@/hooks/integrations/useTalkXServerResumePrecheck';
import { formatSendDays, formatSendWindow } from './talkxCampaignRules';

/** Fuso usado pela RPC da pré-checagem quando a campanha não traz um. */
export const TALKX_SCHEDULE_DEFAULT_TZ = 'America/Sao_Paulo';

export type TalkXScheduleCampaign = Pick<
  TalkXCampaign,
  | 'scheduled_at'
  | 'send_window_start'
  | 'send_window_end'
  | 'send_weekdays'
  | 'schedule_timezone'
  | 'business_hours_only'
  | 'recurrence_frequency'
  | 'recurrence_weekdays'
  | 'recurrence_end_at'
>;

export type TalkXScheduleRow = { label: string; value: string };

export const TALKX_RECURRENCE_LABEL: Record<TalkXRecurrenceFrequency, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
};

/** "Envio único" é o caso comum: a campanha não repete. */
export function scheduleKindLabel(campaign: TalkXScheduleCampaign): string {
  const frequency = campaign.recurrence_frequency ?? null;
  if (!frequency) return 'Envio único';
  const days = frequency === 'weekly' ? formatSendDays(campaign.recurrence_weekdays) : null;
  const base = `Recorrente · ${TALKX_RECURRENCE_LABEL[frequency] ?? frequency}`;
  return days ? `${base} (${days})` : base;
}

/** Início da janela em HH:mm, ou `null` quando a campanha não restringe horário. */
export function windowOpensAt(campaign: TalkXScheduleCampaign): string | null {
  const start = campaign.send_window_start;
  return start ? start.slice(0, 5) : null;
}

/**
 * Texto da "janela agora". Sem resultado do servidor não há linha (A9): o front
 * não adivinha o relógio do servidor.
 */
export function windowNowLabel(
  campaign: TalkXScheduleCampaign,
  precheck: TalkXServerResumePrecheck | null,
): string | null {
  if (!precheck || precheck.windowOpen === null) return null;
  if (precheck.windowOpen) return 'Aberta agora';
  const opensAt = windowOpensAt(campaign);
  return opensAt ? `Fechada agora · abre às ${opensAt}` : 'Fechada agora';
}

/**
 * Se a pausa termina sozinha. Só o agendador retoma por conta própria, e ele só
 * age quando a janela abre — dentro da janela, uma campanha pausada espera o
 * operador.
 */
export function autoResumeLabel(
  campaign: TalkXScheduleCampaign,
  precheck: TalkXServerResumePrecheck | null,
): string | null {
  if (!precheck || precheck.windowOpen === null) return null;
  if (precheck.windowOpen) return 'Não — a campanha aguarda retomada manual';
  const opensAt = windowOpensAt(campaign);
  return opensAt
    ? `Sim — quando a janela abrir (${opensAt})`
    : 'Sim — na próxima abertura da janela';
}

/**
 * Linhas da aba, na ordem de leitura. `scheduledAtLabel`/`recurrenceEndAtLabel`
 * chegam já formatados pelas telas (o módulo puro não formata data).
 */
export function buildScheduleRows(
  campaign: TalkXScheduleCampaign,
  precheck: TalkXServerResumePrecheck | null,
  labels: { scheduledAt?: string | null; recurrenceEndAt?: string | null } = {},
): TalkXScheduleRow[] {
  const rows: TalkXScheduleRow[] = [{ label: 'Tipo de agendamento', value: scheduleKindLabel(campaign) }];

  if (labels.scheduledAt) rows.push({ label: 'Agendada para', value: labels.scheduledAt });
  const window = formatSendWindow(campaign.send_window_start, campaign.send_window_end);
  rows.push({ label: 'Janela de envio', value: window ?? 'Sem restrição de horário' });
  rows.push({ label: 'Dias de envio', value: formatSendDays(campaign.send_weekdays) ?? 'Todos os dias' });
  rows.push({
    label: 'Fuso horário',
    value: campaign.schedule_timezone || `${TALKX_SCHEDULE_DEFAULT_TZ} (padrão)`,
  });
  if (campaign.business_hours_only) rows.push({ label: 'Horário comercial', value: 'Somente dentro do horário comercial' });

  const now = windowNowLabel(campaign, precheck);
  if (now) rows.push({ label: 'Janela agora', value: now });
  const autoResume = autoResumeLabel(campaign, precheck);
  if (autoResume) rows.push({ label: 'Retomada automática', value: autoResume });
  if (campaign.recurrence_end_at && labels.recurrenceEndAt) {
    rows.push({ label: 'Fim da recorrência', value: labels.recurrenceEndAt });
  }
  return rows;
}
