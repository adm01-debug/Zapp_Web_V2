import { describe, it, expect } from 'vitest';
import { prazoDoSla, reguaDoPrazo, rotuloPrazoUtil, statusSla } from '../prazoUtil';

const iso = (dia: string, hora: string) => `${dia}T${hora}:00-03:00`;
const agora = new Date(iso('2026-12-07', '10:00')); // segunda

describe('statusSla (adaptado do statusSlaKanban do Supply)', () => {
  const base = { status: 'doing', criadaEm: iso('2026-12-07', '08:00'), agora };
  it('concluída e cancelada nunca alertam', () => {
    expect(statusSla({ ...base, status: 'done', prazo: iso('2026-12-01', '10:00') })).toBe('ok');
    expect(statusSla({ ...base, status: 'cancelled', prazo: iso('2026-12-01', '10:00') })).toBe('ok');
  });
  it('prazo vencido é crítico — inclusive o que venceu no fim de semana', () => {
    expect(statusSla({ ...base, prazo: iso('2026-12-07', '09:00') })).toBe('critical');
    expect(statusSla({ ...base, agora: new Date(iso('2026-12-05', '12:00')), prazo: iso('2026-12-05', '10:00') })).toBe('critical');
  });
  it('vence em até 2 dias de expediente (20 h úteis) é atenção; além disso, ok', () => {
    expect(statusSla({ ...base, prazo: iso('2026-12-08', '10:00') })).toBe('warning'); // 10 h úteis
    expect(statusSla({ ...base, prazo: iso('2026-12-09', '10:00') })).toBe('warning'); // 20 h úteis (limite)
    expect(statusSla({ ...base, prazo: iso('2026-12-09', '11:00') })).toBe('ok');      // 21 h úteis
  });
  it('mesma data corrida, mais fim de semana no meio: a conta é em horas úteis', () => {
    const sexta = new Date(iso('2026-12-04', '16:00'));
    // segunda 10h está a 2 h (sexta) + 2 h (segunda) = 4 h úteis, não 66 h corridas
    expect(statusSla({ ...base, agora: sexta, prazo: iso('2026-12-07', '10:00') })).toBe('warning');
  });
  it('feriado no meio não conta como hora útil', () => {
    const sexta = new Date(iso('2026-12-04', '16:00'));
    // com segunda e terça feriado, quarta 10h = 2 + 2 = 4 h úteis ainda dentro da janela
    expect(statusSla({ ...base, agora: sexta, prazo: iso('2026-12-09', '10:00'), feriados: ['2026-12-07', '2026-12-08'] })).toBe('warning');
    expect(statusSla({ ...base, agora: sexta, prazo: iso('2026-12-11', '10:00'), feriados: ['2026-12-07', '2026-12-08'] })).toBe('ok');
  });
  it('sem prazo cai na idade do cartão em horas úteis: >20 h atenção, >30 h crítico', () => {
    const criada = iso('2026-12-01', '08:00'); // terça
    expect(statusSla({ status: 'todo', criadaEm: criada, agora: new Date(iso('2026-12-02', '17:00')) })).toBe('ok');      // 19 h
    expect(statusSla({ status: 'todo', criadaEm: criada, agora: new Date(iso('2026-12-03', '12:00')) })).toBe('warning'); // 24 h
    expect(statusSla({ status: 'todo', criadaEm: criada, agora: new Date(iso('2026-12-04', '12:00')) })).toBe('critical'); // 34 h
  });
  it('prazo inválido cai na idade', () => {
    expect(statusSla({ ...base, prazo: 'xx' })).toBe('ok');
  });
});

describe('prazoDoSla e rotuloPrazoUtil', () => {
  it('SLA de 8 h úteis da régua 5.11 a partir de sexta 17h', () => {
    expect(prazoDoSla(iso('2026-12-04', '17:00'), 8).toISOString()).toBe(new Date(iso('2026-12-07', '15:00')).toISOString());
  });
  it('rótulos em horas úteis', () => {
    expect(rotuloPrazoUtil(iso('2026-12-07', '16:30'), agora)).toBe('faltam 6,5h úteis');
    expect(rotuloPrazoUtil(iso('2026-12-07', '08:30'), agora)).toBe('atrasada há 1,5h úteis');
    expect(rotuloPrazoUtil(null, agora)).toBe('Sem prazo');
    expect(rotuloPrazoUtil(iso('2026-12-06', '10:00'), new Date(iso('2026-12-06', '12:00')))).toBe('venceu fora do expediente');
    expect(rotuloPrazoUtil(iso('2026-12-06', '10:00'), new Date(iso('2026-12-06', '08:00')))).toBe('vence fora do expediente');
  });
});

describe('reguaDoPrazo (Parte 5.11 — "Toda tarefa com prazo")', () => {
  const nivel = (dia: string) => reguaDoPrazo(iso(dia, '15:00'), agora);
  it('antes de vencer', () => {
    expect(reguaDoPrazo(null, agora).nivel).toBe('sem_prazo');
    expect(nivel('2026-12-31').nivel).toBe('este_mes');
    expect(nivel('2026-12-28').nivel).toBe('em_2_semanas'); // 21 dias
    expect(nivel('2026-12-21').nivel).toBe('proxima_semana'); // 14 dias
    expect(nivel('2026-12-14').nivel).toBe('esta_semana'); // 7 dias
    expect(nivel('2026-12-09').nivel).toBe('prestes_a_vencer'); // 2 dias antes
    expect(nivel('2026-12-08').nivel).toBe('amanha');
  });
  it('hoje avisa o coordenador', () => {
    expect(nivel('2026-12-07')).toMatchObject({ nivel: 'hoje', alertar: ['coordenador'] });
  });
  it('depois de vencer: +1 vencido, +2 atrasado, +3 risco iminente, +10, +15, +30', () => {
    expect(nivel('2026-12-06')).toMatchObject({ nivel: 'vencido', alertar: ['coordenador'] });
    expect(nivel('2026-12-05')).toMatchObject({ nivel: 'atrasado', alertar: ['coordenador', 'direcao'] });
    expect(nivel('2026-12-04')).toMatchObject({ nivel: 'risco_iminente', alertar: ['coordenador', 'direcao'] });
    expect(nivel('2026-11-27').nivel).toBe('mais_10_dias');
    expect(nivel('2026-11-22').nivel).toBe('mais_15_dias');
    expect(nivel('2026-11-07')).toMatchObject({ nivel: 'mais_30_dias', rotulo: '+30 dias' });
  });
  it('o dia é o do fuso do expediente, não o do UTC', () => {
    // 22:30 em SP = 01:30 UTC do dia seguinte: continua sendo "hoje"
    expect(reguaDoPrazo(iso('2026-12-07', '22:30'), agora).nivel).toBe('hoje');
  });
});
