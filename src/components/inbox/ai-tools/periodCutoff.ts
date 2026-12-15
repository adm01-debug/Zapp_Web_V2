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
