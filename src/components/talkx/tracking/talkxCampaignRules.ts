/**
 * X154 (TL-161) — regras de leitura/escrita da campanha usadas pelo card de ações e
 * pelo modal de limites da tela 12 (Em Andamento).
 *
 * Fica fora dos arquivos `.tsx` de propósito: eles exportam só componentes (a regra de
 * fast refresh do projeto reprova constante/função exportada junto de componente).
 *
 * A9 (base mínima): cada linha da tela só existe quando a campanha traz o dado.
 * X060: os dias de envio ficam em `talkx_campaigns.send_weekdays` (smallint[],
 * 0=dom … 6=sáb; nulo = todos os dias) e o "não perturbe" em `respect_dnd`
 * (NOT NULL, padrão true). Os dois já estão em `TalkXCampaign`.
 */
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { msToSeconds, secondsToMs, intervalForProfile, isValidIntervalSeconds } from '../talkxLimits';

/** `max_per_minute` já existe na tabela, mas ainda não está tipado em `TalkXCampaign`. */
export interface TalkXCampaignWithRules extends TalkXCampaign {
  max_per_minute?: number | null;
}

/** Dias da semana no formato da coluna (`extract(dow)`: 0=dom … 6=sáb). */
export const TALKX_WEEKDAYS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: 'Dom' }, { value: 1, label: 'Seg' }, { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' }, { value: 4, label: 'Qui' }, { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' },
];
export const ALL_WEEKDAYS: number[] = TALKX_WEEKDAYS.map((day) => day.value);
/** Ordem de exibição: semana começando na segunda. */
const DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

/**
 * Dias marcados → valor canônico do banco: sem repetição, ordenado, só 0..6.
 * Nenhum dia ou os 7 viram `null` (= sem restrição de dia).
 */
export function normalizeSendWeekdays(days: readonly number[] | null | undefined): number[] | null {
  const known = Array.from(new Set((days ?? []).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)))
    .sort((a, b) => a - b);
  if (known.length === 0 || known.length === ALL_WEEKDAYS.length) return null;
  return known;
}

/** Dias de envio → rótulo curto. Sem dias informados não há linha (A9). */
export function formatSendDays(days: readonly number[] | null | undefined): string | null {
  const known = DISPLAY_ORDER.filter((day) => (days ?? []).includes(day));
  if (known.length === 0) return null;
  if (known.length === DISPLAY_ORDER.length) return 'Todos os dias';
  if (known.length === 5 && [1, 2, 3, 4, 5].every((day) => known.includes(day))) return 'Dias úteis (seg a sex)';
  return known.map((day) => TALKX_WEEKDAYS[day].label).join(', ');
}

/** Janela de envio (`time` do Postgres, "08:00:00") → "08:00 - 18:00". */
export function formatSendWindow(start?: string | null, end?: string | null): string | null {
  if (!start || !end) return null;
  return `${start.slice(0, 5)} - ${end.slice(0, 5)}`;
}

/** Rascunho do formulário de limites: intervalos em SEGUNDOS, como o operador digita. */
export interface TalkXLimitsDraft {
  speedProfile: string;
  intervalMin: number;
  intervalMax: number;
  windowStart: string;
  windowEnd: string;
  businessHoursOnly: boolean;
  /** X060: dias marcados (0=dom … 6=sáb). Os 7 marcados = sem restrição. */
  sendWeekdays: number[];
  /** X060: respeitar o horário "não perturbe" global (`talkx_settings.dnd_hours`). */
  respectDnd: boolean;
}

/**
 * Payload da RPC de limites: intervalos em MILISSEGUNDOS.
 *
 * É `type` (e não `interface`) de propósito: o modal entrega este objeto ao
 * `updateCampaignLimits`, cujo parâmetro é `Record<string, unknown>` — interface não
 * tem assinatura de índice implícita e a atribuição falharia no typecheck.
 */
export type TalkXLimitsPayload = {
  speed_profile: string;
  send_interval_min: number;
  send_interval_max: number;
  send_window_start: string | null;
  send_window_end: string | null;
  business_hours_only: boolean;
  /**
   * X060: `[]` = todos os dias. Nunca `null`: a RPC valida a chave com
   * `validate_talkx_send_weekdays`, e JSON `null` não é array (responde 22023).
   */
  send_weekdays: number[];
  respect_dnd: boolean;
};

export const EMPTY_LIMITS_DRAFT: TalkXLimitsDraft = {
  speedProfile: 'moderate', intervalMin: 0, intervalMax: 0,
  windowStart: '', windowEnd: '', businessHoursOnly: false,
  sendWeekdays: [...ALL_WEEKDAYS], respectDnd: true,
};

/** Campanha (banco) → rascunho do formulário (segundos, "HH:mm"). */
export function limitsDraftFromCampaign(campaign: TalkXCampaign): TalkXLimitsDraft {
  return {
    speedProfile: campaign.speed_profile ?? 'moderate',
    intervalMin: msToSeconds(campaign.send_interval_min),
    intervalMax: msToSeconds(campaign.send_interval_max),
    windowStart: campaign.send_window_start?.slice(0, 5) ?? '',
    windowEnd: campaign.send_window_end?.slice(0, 5) ?? '',
    businessHoursOnly: campaign.business_hours_only ?? false,
    sendWeekdays: normalizeSendWeekdays(campaign.send_weekdays) ?? [...ALL_WEEKDAYS],
    respectDnd: campaign.respect_dnd !== false,
  };
}

/**
 * Rascunho (segundos) → payload aceito pela RPC `update_talkx_campaign_limits`
 * (supabase/migrations/20260930180000_talkx_update_campaign_limits_rpc.sql): só as
 * chaves da lista branca dela. Qualquer outra faz o servidor responder
 * `invalid_talkx_limits_field`. X060: dias da semana e DND seguem junto (a RPC
 * aceita `send_weekdays` e `respect_dnd`); limite por minuto ainda não tem campo.
 */
export function limitsPayload(draft: TalkXLimitsDraft): TalkXLimitsPayload {
  return {
    speed_profile: draft.speedProfile,
    send_interval_min: secondsToMs(draft.intervalMin),
    send_interval_max: secondsToMs(draft.intervalMax),
    send_window_start: draft.windowStart ? `${draft.windowStart}:00` : null,
    send_window_end: draft.windowEnd ? `${draft.windowEnd}:00` : null,
    business_hours_only: draft.businessHoursOnly,
    send_weekdays: normalizeSendWeekdays(draft.sendWeekdays) ?? [],
    respect_dnd: draft.respectDnd,
  };
}

/**
 * X006: o intervalo digitado (segundos) respeita o piso e o teto do modal, e o
 * mínimo não pode passar do máximo — nunca salvar um valor diferente do digitado
 * sem avisar (bug da varredura de QA: antes o máximo era ajustado em silêncio
 * via `Math.max` dentro de `limitsPayload`).
 */
export function isValidLimitsDraft(draft: TalkXLimitsDraft): boolean {
  return (
    isValidIntervalSeconds(draft.intervalMin) &&
    isValidIntervalSeconds(draft.intervalMax) &&
    draft.intervalMin <= draft.intervalMax &&
    // X060: nenhum dia marcado iria ao servidor como `[]` = TODOS os dias, o
    // contrário do que o operador quis.
    draft.sendWeekdays.length > 0
  );
}

/** Intervalo do perfil de velocidade em segundos, para o select do modal. */
export function profileIntervalSeconds(profile: string): [number, number] {
  const [minMs, maxMs] = intervalForProfile(profile);
  return [msToSeconds(minMs), msToSeconds(maxMs)];
}
