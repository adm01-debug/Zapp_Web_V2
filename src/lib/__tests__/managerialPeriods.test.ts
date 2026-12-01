import { describe, it, expect } from 'vitest';
import { resolveManagerialPeriod } from '../managerialPeriods';

/**
 * IA-118 — "hoje" e "últimas 24h" são recortes diferentes e têm de vir do mesmo contrato:
 * "hoje" começa às 00:00 de São Paulo; "últimas 24h" é a janela móvel até agora.
 */
describe('resolveManagerialPeriod (IA-118)', () => {
  it('"hoje" começa às 00:00 de São Paulo, mesmo quando em UTC já é o dia seguinte', () => {
    // 02:00 UTC de 10/03 = 23:00 de 09/03 em São Paulo.
    const now = new Date('2026-03-10T02:00:00.000Z');
    const today = resolveManagerialPeriod('today', now);
    expect(today.since.toISOString()).toBe('2026-03-09T03:00:00.000Z');
    expect(today.until).toBe(now);
    expect(today.label).toContain('Hoje (desde 00:00 de São Paulo');
    expect(today.label).toContain('09/03/2026');
    expect(today.label).toContain('23:00');
  });

  it('"últimas 24h" é janela móvel e difere de "hoje"', () => {
    const now = new Date('2026-03-10T02:00:00.000Z');
    const last24h = resolveManagerialPeriod('last24h', now);
    expect(last24h.since.toISOString()).toBe('2026-03-09T02:00:00.000Z');
    expect(last24h.until).toBe(now);
    expect(last24h.label.startsWith('últimas 24h (')).toBe(true);
    expect(last24h.since.getTime()).not.toBe(resolveManagerialPeriod('today', now).since.getTime());
  });

  it('no meio do dia, "hoje" cobre só desde a meia-noite de São Paulo (UTC-3)', () => {
    const now = new Date('2026-07-15T15:30:00.000Z'); // 12:30 em São Paulo
    expect(resolveManagerialPeriod('today', now).since.toISOString()).toBe('2026-07-15T03:00:00.000Z');
  });
});
