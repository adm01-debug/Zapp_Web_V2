import { describe, it, expect } from 'vitest';
import {
  ehDiaUtil, horasDoDiaUtil, horasUteisEntre, proximoDiaUtil, somarHorasUteis,
} from '../horasUteis';

// -03:00 o ano todo (sem horário de verão desde 2019). 04/12/2026 é sexta.
const iso = (dia: string, hora: string) => `${dia}T${hora}:00-03:00`;

describe('ehDiaUtil', () => {
  it('fim de semana não é dia útil', () => {
    expect(ehDiaUtil('2026-12-05')).toBe(false); // sábado
    expect(ehDiaUtil('2026-12-06')).toBe(false); // domingo
    expect(ehDiaUtil('2026-12-07')).toBe(true);
  });
  it('só vale feriado que o chamador passou (nenhum fixo no código)', () => {
    expect(ehDiaUtil('2026-12-25')).toBe(true);
    expect(ehDiaUtil('2026-12-25', ['2026-12-25'])).toBe(false);
    expect(ehDiaUtil('2026-12-25', [{ data: '2026-12-25' }])).toBe(false);
  });
});

describe('somarHorasUteis (espelha calendario_somar_horas_uteis do DP)', () => {
  it('8 h úteis a partir de sexta 17h cai na segunda 15h', () => {
    const r = somarHorasUteis(iso('2026-12-04', '17:00'), 8);
    expect(r.toISOString()).toBe(new Date(iso('2026-12-07', '15:00')).toISOString());
  });
  it('feriado na segunda empurra para terça', () => {
    const r = somarHorasUteis(iso('2026-12-04', '17:00'), 8, { feriados: ['2026-12-07'] });
    expect(r.toISOString()).toBe(new Date(iso('2026-12-08', '15:00')).toISOString());
  });
  it('1 h útil dentro do expediente soma 1 h', () => {
    expect(somarHorasUteis(iso('2026-12-07', '09:30'), 1).toISOString()).toBe(new Date(iso('2026-12-07', '10:30')).toISOString());
  });
  it('prazo que termina no fim do expediente fica no fim do expediente', () => {
    expect(somarHorasUteis(iso('2026-12-07', '16:00'), 2).toISOString()).toBe(new Date(iso('2026-12-07', '18:00')).toISOString());
  });
  it('início fora do expediente conta da próxima abertura (noite, sábado)', () => {
    expect(somarHorasUteis(iso('2026-12-07', '20:00'), 2).toISOString()).toBe(new Date(iso('2026-12-08', '10:00')).toISOString());
    expect(somarHorasUteis(iso('2026-12-05', '11:00'), 1).toISOString()).toBe(new Date(iso('2026-12-07', '09:00')).toISOString());
  });
  it('0 h devolve o próprio início; horas inválidas são recusadas', () => {
    expect(somarHorasUteis(iso('2026-12-05', '11:00'), 0).toISOString()).toBe(new Date(iso('2026-12-05', '11:00')).toISOString());
    expect(() => somarHorasUteis(iso('2026-12-07', '09:00'), -1)).toThrow(RangeError);
    expect(() => somarHorasUteis(iso('2026-12-07', '09:00'), 20_001)).toThrow(RangeError);
    expect(() => somarHorasUteis('nao-e-data', 1)).toThrow(RangeError);
  });
  it('aceita expediente diferente (o DP é quem decide, aqui só entra como dado)', () => {
    const r = somarHorasUteis(iso('2026-12-07', '09:00'), 2, { expediente: { inicio: '09:00', fim: '12:00', fuso: 'America/Sao_Paulo' } });
    expect(r.toISOString()).toBe(new Date(iso('2026-12-07', '11:00')).toISOString());
    expect(() => somarHorasUteis(iso('2026-12-07', '09:00'), 1, { expediente: { inicio: '18:00', fim: '08:00', fuso: 'America/Sao_Paulo' } })).toThrow(RangeError);
  });
});

describe('horasUteisEntre (espelha calendario_horas_uteis_entre do DP)', () => {
  it('sexta 17h até segunda 15h = 8 h', () => {
    expect(horasUteisEntre(iso('2026-12-04', '17:00'), iso('2026-12-07', '15:00'))).toBe(8);
  });
  it('é negativo quando fim < início', () => {
    expect(horasUteisEntre(iso('2026-12-07', '15:00'), iso('2026-12-04', '17:00'))).toBe(-8);
  });
  it('feriado não conta', () => {
    expect(horasUteisEntre(iso('2026-12-04', '17:00'), iso('2026-12-08', '10:00'), { feriados: ['2026-12-07'] })).toBe(3);
  });
  it('fim de semana inteiro vale 0', () => {
    expect(horasUteisEntre(iso('2026-12-05', '08:00'), iso('2026-12-06', '18:00'))).toBe(0);
  });
  it('é o inverso de somarHorasUteis', () => {
    const ini = iso('2026-12-03', '14:20');
    const fim = somarHorasUteis(ini, 23.5, { feriados: ['2026-12-07'] });
    expect(horasUteisEntre(ini, fim, { feriados: ['2026-12-07'] })).toBe(23.5);
  });
});

describe('apoios', () => {
  it('horasDoDiaUtil e proximoDiaUtil', () => {
    expect(horasDoDiaUtil()).toBe(10);
    expect(proximoDiaUtil('2026-12-05')).toBe('2026-12-07');
    expect(proximoDiaUtil('2026-12-05', ['2026-12-07'])).toBe('2026-12-08');
    expect(proximoDiaUtil('2026-12-07')).toBe('2026-12-07');
  });
});
