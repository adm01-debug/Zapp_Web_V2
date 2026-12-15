import { describe, it, expect } from 'vitest';
import { parseShiftWindow, resolveManagerialPeriod, resolveShiftPeriod } from '../managerialPeriods';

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

/**
 * IA-118 — o recorte "expediente" vem do servidor (`managerial_shift_window`), que
 * monta a UNIÃO das janelas das conexões conectadas: abre na mais cedo, fecha na mais
 * tarde. Aqui trava-se a leitura dessa resposta e a janela de medição — inclusive o
 * caso de perguntar depois do fechamento, que mede o expediente inteiro.
 */
describe('expediente gerencial (IA-118)', () => {
  const ABRE = '2026-07-15T11:00:00.000Z'; // 08:00 em São Paulo
  const FECHA = '2026-07-15T21:00:00.000Z'; // 18:00 em São Paulo

  it('lista vazia (dia fechado) ou resposta torta não vira horário comercial inventado', () => {
    expect(parseShiftWindow([])).toBeNull();
    expect(parseShiftWindow(null)).toBeNull();
    expect(parseShiftWindow([{ opens_at: 'nao-e-data', closes_at: FECHA, is_open_now: true }])).toBeNull();
    expect(parseShiftWindow([{ opens_at: ABRE }])).toBeNull();
    expect(parseShiftWindow([{ opens_at: ABRE, closes_at: FECHA, is_open_now: true }, { opens_at: ABRE, closes_at: FECHA, is_open_now: true }])).toBeNull();
  });

  it('lê a linha do servidor com as duas pontas da janela', () => {
    const janela = parseShiftWindow([{ opens_at: ABRE, closes_at: FECHA, is_open_now: true }]);
    expect(janela).not.toBeNull();
    expect(janela!.opensAt.toISOString()).toBe(ABRE);
    expect(janela!.closesAt.toISOString()).toBe(FECHA);
    expect(janela!.isOpenNow).toBe(true);
  });

  it('dentro do expediente mede da abertura até agora', () => {
    const agora = new Date('2026-07-15T16:00:00.000Z'); // 13:00 em São Paulo
    const janela = parseShiftWindow([{ opens_at: ABRE, closes_at: FECHA, is_open_now: true }])!;
    const recorte = resolveShiftPeriod(janela, agora)!;
    expect(recorte.since.toISOString()).toBe(ABRE);
    expect(recorte.until.toISOString()).toBe(agora.toISOString());
    expect(recorte.label).toContain('em andamento');
  });

  it('depois do fechamento mede o expediente inteiro, não uma janela vazia', () => {
    const agora = new Date('2026-07-16T02:00:00.000Z'); // 23:00 em São Paulo
    const janela = parseShiftWindow([{ opens_at: ABRE, closes_at: FECHA, is_open_now: false }])!;
    const recorte = resolveShiftPeriod(janela, agora)!;
    expect(recorte.since.toISOString()).toBe(ABRE);
    expect(recorte.until.toISOString()).toBe(FECHA);
    expect(recorte.label).toContain('já encerrado');
  });

  it('sem janela não existe recorte de expediente', () => {
    expect(resolveShiftPeriod(null)).toBeNull();
    expect(resolveShiftPeriod({ opensAt: new Date(FECHA), closesAt: new Date(ABRE), isOpenNow: false })).toBeNull();
  });

  it('o recorte "expediente" do contrato exige a janela do servidor em vez de chutar 09:00–18:00', () => {
    expect(() => resolveManagerialPeriod('expediente')).toThrow(/managerial_shift_window/);
  });
});
