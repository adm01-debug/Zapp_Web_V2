/**
 * IA-062 (fechamento) — o recorte que o SERVIDOR recebe.
 *
 * Os atalhos em dias já iam ao servidor; "Qualquer data", "Última interação" e
 * "Personalizado" ficavam presos ao que estava carregado na tela. Aqui fica fixado
 * o contrato de cada um: qual modo vai, com quais pontas e com o MESMO corte da
 * tela (meia-noite local no início, fim do dia no fim).
 */
import { describe, it, expect } from 'vitest';
import { buildServerPeriodPayload } from '../periodCutoff';

describe('buildServerPeriodPayload (IA-062)', () => {
  it('"hoje" manda o modo de dias com a meia-noite local', () => {
    const payload = buildServerPeriodPayload('today', null, null, new Date('2026-12-12T15:30:00-03:00'));
    expect(payload.periodMode).toBe('days');
    const inicio = new Date(payload.periodStart as string);
    expect(inicio.getHours()).toBe(0);
    expect(inicio.getDate()).toBe(12);
  });

  it('"qualquer data" não impõe ponta nenhuma', () => {
    expect(buildServerPeriodPayload('all')).toEqual({ periodMode: 'all' });
  });

  it('"última interação" não impõe ponta: quem acha a sessão é o servidor', () => {
    expect(buildServerPeriodPayload('last_interaction')).toEqual({ periodMode: 'last_interaction' });
  });

  it('"personalizado" usa as duas pontas, do início do "de" ao fim do "até"', () => {
    const de = new Date('2026-10-01T11:00:00-03:00');
    const ate = new Date('2026-10-05T09:00:00-03:00');
    const payload = buildServerPeriodPayload('custom', de, ate);
    expect(payload.periodMode).toBe('custom');
    expect(new Date(payload.periodStart as string).getHours()).toBe(0);
    expect(new Date(payload.periodStart as string).getDate()).toBe(1);
    const fim = new Date(payload.periodEnd as string);
    expect(fim.getDate()).toBe(5);
    expect(fim.getHours()).toBe(23);
  });

  it('"personalizado" com uma ponta só mantém a outra aberta', () => {
    const soInicio = buildServerPeriodPayload('custom', new Date('2026-10-01T11:00:00-03:00'), null);
    expect(soInicio.periodStart).toBeTruthy();
    expect(soInicio.periodEnd).toBeUndefined();

    const soFim = buildServerPeriodPayload('custom', null, new Date('2026-10-05T09:00:00-03:00'));
    expect(soFim.periodStart).toBeUndefined();
    expect(soFim.periodEnd).toBeTruthy();
  });

  it('"personalizado" sem datas vira janela aberta, como a tela mostra tudo', () => {
    expect(buildServerPeriodPayload('custom', null, null)).toEqual({ periodMode: 'custom' });
  });
});
