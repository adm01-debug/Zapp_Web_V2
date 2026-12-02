import { APP_TIMEZONE, appDayStart } from '@/lib/localDay';

/**
 * IA-118 — contrato único dos recortes gerenciais usados pelo copiloto do supervisor.
 *
 * - `today`: dia de calendário corrente no fuso do app (America/Sao_Paulo), de 00:00 até agora.
 *   É o mesmo "hoje" do War Room (`warroom_agent_today`) e dos filtros por dia do painel.
 * - `last24h`: janela móvel das últimas 24 horas até agora (não depende de fuso).
 *
 * "Expediente" não entra aqui: o horário de expediente é configurado por conexão e ainda não
 * existe uma definição única para as métricas gerenciais.
 */
export type ManagerialPeriod = 'today' | 'last24h';

export interface ManagerialPeriodRange {
  since: Date;
  until: Date;
  label: string;
}

const DAY_MS = 86_400_000;

const formatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: APP_TIMEZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

const fmt = (d: Date) => formatter.format(d);

export function resolveManagerialPeriod(period: ManagerialPeriod, now: Date = new Date()): ManagerialPeriodRange {
  if (period === 'today') {
    const since = appDayStart(0, now);
    return { since, until: now, label: `Hoje (desde 00:00 de São Paulo, ${fmt(since)} a ${fmt(now)})` };
  }
  const since = new Date(now.getTime() - DAY_MS);
  return { since, until: now, label: `últimas 24h (${fmt(since)} a ${fmt(now)}, horário de São Paulo)` };
}
