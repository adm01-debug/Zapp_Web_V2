import { startOfDay } from 'date-fns';
import type { AnalysisPeriod } from './PeriodFilterSelector';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Início (meia-noite local) dos atalhos em dias. `null` para os períodos que não
 * são uma janela em dias (qualquer data, última interação, personalizado).
 * IA-062: o mesmo corte vai ao servidor, que busca o histórico do período.
 */
export function getPeriodCutoff(period: AnalysisPeriod, now: Date = new Date()): Date | null {
  const dayMap: Record<string, number> = { today: 0, '3d': 3, '7d': 7, '14d': 14, '30d': 30, '90d': 90 };
  const days = dayMap[period];
  if (days === undefined) return null;
  return days === 0 ? startOfDay(now) : startOfDay(new Date(now.getTime() - days * DAY_MS));
}

/**
 * IA-062 — recorte que o SERVIDOR precisa resolver. Até aqui só os atalhos em dias
 * saíam da tela; "Qualquer data", "Última interação" e "Personalizado" ficavam
 * limitados ao que estava carregado. `periodMode` diz QUAL recorte, e as pontas
 * seguem o mesmo corte da tela (meia-noite local iniciais, fim do dia finais).
 */
export type ServerPeriodMode = 'days' | 'all' | 'last_interaction' | 'custom';

export interface ServerPeriodPayload {
  periodMode: ServerPeriodMode;
  periodStart?: string;
  periodEnd?: string;
}

export function buildServerPeriodPayload(
  period: AnalysisPeriod,
  customFrom?: Date | null,
  customTo?: Date | null,
  now: Date = new Date(),
): ServerPeriodPayload {
  if (period === 'all') return { periodMode: 'all' };
  if (period === 'last_interaction') return { periodMode: 'last_interaction' };
  if (period === 'custom') {
    const inicio = customFrom ? startOfDay(customFrom) : null;
    const fim = customTo ? new Date(startOfDay(customTo).getTime() + DAY_MS - 1) : null;
    // Sem nenhuma ponta, "Personalizado" na tela mostra tudo: o servidor também.
    return {
      periodMode: 'custom',
      ...(inicio ? { periodStart: inicio.toISOString() } : {}),
      ...(fim ? { periodEnd: fim.toISOString() } : {}),
    };
  }
  const cutoff = getPeriodCutoff(period, now);
  return { periodMode: 'days', ...(cutoff ? { periodStart: cutoff.toISOString() } : {}) };
}
