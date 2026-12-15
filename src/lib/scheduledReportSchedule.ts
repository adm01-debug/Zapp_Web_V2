import { APP_TIMEZONE, appDayKey, appShiftDayKey } from '@/lib/localDay';

/**
 * DASH-082 — próximo envio de um relatório agendado: **08:00 de Brasília** (fuso do app),
 * independente do fuso do navegador. CÓPIA da regra da edge `send-scheduled-report`
 * (`nextScheduledSend` em supabase/functions/send-scheduled-report/index.ts): edge e front não
 * compartilham módulo, então as duas cópias têm os mesmos casos de teste.
 *
 * - daily    → dia seguinte (no calendário de SP)
 * - weekly   → próxima segunda (se hoje já é segunda, a da semana seguinte)
 * - biweekly → +14 dias
 * - monthly  → dia 1 do mês seguinte
 * - custom   → `null` (sob demanda, botão "Enviar agora")
 * - desconhecida → o instante atual (mesmo comportamento da edge)
 */
export const SCHEDULED_REPORT_HOUR = 8;

/** Instante em que o relógio de `APP_TIMEZONE` marca `hour`:00 no dia `key` (yyyy-MM-dd). */
function appWallTimeToInstant(key: string, hour: number): Date {
  const [ano, mes, dia] = key.split('-').map(Number);
  const palpite = Date.UTC(ano, mes - 1, dia, hour);
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIMEZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(palpite));
  const v = (t: string) => Number(partes.find((p) => p.type === t)?.value ?? '0');
  const comoUtc = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour') % 24, v('minute'), v('second'));
  // comoUtc - palpite = deslocamento do fuso naquele instante (ex.: -3h em SP).
  return new Date(palpite - (comoUtc - palpite));
}

export function nextScheduledSend(frequency: string, now: Date = new Date()): string | null {
  if (frequency === 'custom') return null;
  const hoje = appDayKey(now);
  const diaDaSemana = new Date(`${hoje}T00:00:00.000Z`).getUTCDay();
  let alvo: string;
  switch (frequency) {
    case 'daily': alvo = appShiftDayKey(hoje, 1); break;
    case 'weekly': alvo = appShiftDayKey(hoje, (1 + 7 - diaDaSemana) % 7 || 7); break;
    case 'biweekly': alvo = appShiftDayKey(hoje, 14); break;
    case 'monthly': {
      const [ano, mes] = hoje.split('-').map(Number);
      alvo = new Date(Date.UTC(ano, mes, 1)).toISOString().slice(0, 10);
      break;
    }
    default: return now.toISOString();
  }
  return appWallTimeToInstant(alvo, SCHEDULED_REPORT_HOUR).toISOString();
}
