import { describe, it, expect, vi, afterAll } from 'vitest';

/**
 * DASH-008 — os recortes de período do SLA são no fuso do app (America/Sao_Paulo), não no do
 * navegador. O processo roda em UTC aqui de propósito: no fuso SP (o padrão do vitest) o recorte
 * local e o do app coincidem e o teste não provaria nada.
 */
const TZ_ORIGINAL = process.env.TZ;
process.env.TZ = 'UTC';
afterAll(() => {
  if (TZ_ORIGINAL === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_ORIGINAL;
});

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { getPeriodStart } from '@/hooks/sla/useSLAMetrics';
import { historyDayKeys, historyWindowStart } from '@/hooks/sla/useSLAHistory';

describe('getPeriodStart — fuso de São Paulo', () => {
  it('"hoje" às 01:30Z ainda é o dia anterior em SP e começa às 03:00Z', () => {
    expect(getPeriodStart('today', new Date('2026-03-10T01:30:00Z'))?.toISOString()).toBe(
      '2026-03-09T03:00:00.000Z',
    );
  });

  it('"semana" começa na SEGUNDA em SP, mesmo quando em UTC já é segunda', () => {
    // Domingo 15/03/2026 às 22:00 em SP = segunda 16/03 01:00Z.
    expect(getPeriodStart('week', new Date('2026-03-16T01:00:00Z'))?.toISOString()).toBe(
      '2026-03-09T03:00:00.000Z',
    );
    // Segunda 16/03 às 09:00 em SP: a semana é a própria segunda.
    expect(getPeriodStart('week', new Date('2026-03-16T12:00:00Z'))?.toISOString()).toBe(
      '2026-03-16T03:00:00.000Z',
    );
  });

  it('"mês" às 01:00Z do dia 1 ainda é o mês anterior em SP', () => {
    expect(getPeriodStart('month', new Date('2026-04-01T01:00:00Z'))?.toISOString()).toBe(
      '2026-03-01T03:00:00.000Z',
    );
  });

  it('"todos" segue sem limite inferior', () => {
    expect(getPeriodStart('all', new Date('2026-04-01T01:00:00Z'))).toBeNull();
  });
});

describe('histórico de SLA — janela e dias em SP', () => {
  const agora = new Date('2026-03-10T01:30:00Z'); // 09/03 22:30 em SP

  it('a janela de 7 dias começa 6 dias antes do dia de SP, às 03:00Z', () => {
    expect(historyWindowStart('7d', agora).toISOString()).toBe('2026-03-03T03:00:00.000Z');
  });

  it('os dias da janela são os 7 dias civis de SP, terminando no "hoje" de SP', () => {
    expect(historyDayKeys('7d', agora)).toEqual([
      '2026-03-03',
      '2026-03-04',
      '2026-03-05',
      '2026-03-06',
      '2026-03-07',
      '2026-03-08',
      '2026-03-09',
    ]);
    expect(historyDayKeys('30d', agora)).toHaveLength(30);
  });
});
