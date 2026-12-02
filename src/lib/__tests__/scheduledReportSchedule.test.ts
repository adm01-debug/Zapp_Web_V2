import { describe, it, expect, afterAll } from 'vitest';
import { nextScheduledSend } from '@/lib/scheduledReportSchedule';

/**
 * DASH-082 — os mesmos casos de `supabase/functions/send-scheduled-report/index.test.ts`
 * (cópia da regra da edge). Processo em UTC de propósito: o fuso do navegador não pode mudar
 * o horário — o envio é sempre 08:00 de Brasília (11:00Z).
 */
const TZ_ORIGINAL = process.env.TZ;
process.env.TZ = 'UTC';
afterAll(() => {
  if (TZ_ORIGINAL === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_ORIGINAL;
});

describe('nextScheduledSend — 08:00 de Brasília', () => {
  it('daily às 23:30 de SP (02:30Z do dia seguinte) vai para o dia seguinte de SP às 11:00Z', () => {
    expect(nextScheduledSend('daily', new Date('2026-03-11T02:30:00Z'))).toBe('2026-03-11T11:00:00.000Z');
  });

  it('weekly num domingo 22h de SP (segunda em UTC) cai na segunda seguinte de SP', () => {
    expect(nextScheduledSend('weekly', new Date('2026-03-16T01:00:00Z'))).toBe('2026-03-16T11:00:00.000Z');
  });

  it('weekly agendado numa segunda vai para a segunda seguinte', () => {
    expect(nextScheduledSend('weekly', new Date('2026-03-16T12:00:00Z'))).toBe('2026-03-23T11:00:00.000Z');
  });

  it('biweekly +14 dias de SP às 11:00Z', () => {
    expect(nextScheduledSend('biweekly', new Date('2026-03-11T02:30:00Z'))).toBe('2026-03-24T11:00:00.000Z');
  });

  it('monthly às 22h de SP do último dia → dia 1 do mês seguinte; dezembro vira janeiro', () => {
    expect(nextScheduledSend('monthly', new Date('2026-04-01T01:00:00Z'))).toBe('2026-04-01T11:00:00.000Z');
    expect(nextScheduledSend('monthly', new Date('2026-12-15T15:00:00Z'))).toBe('2027-01-01T11:00:00.000Z');
  });

  it('custom → null; frequência desconhecida → o instante atual', () => {
    const agora = new Date('2026-03-10T15:00:00Z');
    expect(nextScheduledSend('custom', agora)).toBeNull();
    expect(nextScheduledSend('a_cada_minuto', agora)).toBe(agora.toISOString());
  });
});
