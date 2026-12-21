import { describe, it, expect } from 'vitest';
import { chaveDaOcorrencia, ehRegraValida, proximaOcorrencia, proximoPrazoRecorrente, RECURRENCE_LABELS } from '../recorrencia';
import { cartao } from './fixturesEquipe';

const iso = (dia: string, hora: string) => `${dia}T${hora}:00-03:00`;
const utc = (dia: string, hora: string) => new Date(iso(dia, hora)).toISOString();

describe('formato do Champions (task_assignments.recurrence_rule)', () => {
  it('as três regras e os rótulos são os do Champions', () => {
    expect(RECURRENCE_LABELS).toEqual({ daily: 'Diária', weekly: 'Semanal', monthly: 'Mensal' });
    expect(['daily', 'weekly', 'monthly'].every(ehRegraValida)).toBe(true);
    expect(ehRegraValida('yearly')).toBe(false);
    expect(ehRegraValida(null)).toBe(false);
  });
});

describe('proximoPrazoRecorrente', () => {
  it('diária, semanal e mensal mantêm a hora do dia', () => {
    expect(proximoPrazoRecorrente(iso('2026-12-07', '15:00'), 'daily')).toBe(utc('2026-12-08', '15:00'));
    expect(proximoPrazoRecorrente(iso('2026-12-07', '15:00'), 'weekly')).toBe(utc('2026-12-14', '15:00'));
    expect(proximoPrazoRecorrente(iso('2026-12-07', '15:00'), 'monthly')).toBe(utc('2027-01-07', '15:00'));
  });
  it('diária de sexta pula o fim de semana', () => {
    expect(proximoPrazoRecorrente(iso('2026-12-04', '15:00'), 'daily')).toBe(utc('2026-12-07', '15:00'));
  });
  it('feriado cadastrado no DP também empurra', () => {
    expect(proximoPrazoRecorrente(iso('2026-12-04', '15:00'), 'daily', { feriados: ['2026-12-07'] })).toBe(utc('2026-12-08', '15:00'));
  });
  it('mensal em dia 31 cai no último dia do mês curto (e ajusta para dia útil)', () => {
    // 31/01/2027 (domingo) + 1 mês = 28/02/2027 (domingo) → segunda 01/03
    expect(proximoPrazoRecorrente(iso('2027-01-31', '10:00'), 'monthly')).toBe(utc('2027-03-01', '10:00'));
    // 31/12/2026 + 1 mês = 31/01/2027 (domingo) → segunda 01/02
    expect(proximoPrazoRecorrente(iso('2026-12-31', '10:00'), 'monthly')).toBe(utc('2027-02-01', '10:00'));
    // mês curto sem cair em fim de semana: 31/03/2026 (terça) → 30/04/2026 (quinta)
    expect(proximoPrazoRecorrente(iso('2026-03-31', '10:00'), 'monthly')).toBe(utc('2026-04-30', '10:00'));
  });
  it('o dia é o do fuso (22:30 em SP é o mesmo dia, não o do UTC)', () => {
    expect(proximoPrazoRecorrente(iso('2026-12-07', '22:30'), 'daily')).toBe(utc('2026-12-08', '22:30'));
  });
});

describe('proximaOcorrencia', () => {
  const base = cartao({
    id: 'raiz', status: 'done', due_date: iso('2026-12-07', '15:00'), recurrence_rule: 'weekly',
    assigned_to: 'ana', time_id: 'compras', sla_horas_uteis: 8, coluna_id: 'c-pronto',
    checklist: [{ id: 'i1', item: 'Conferir', obrigatorio: true, feito: true }],
  });
  it('gera o cartão novo: aberto, checklist zerado, mesma série, coluna a resolver', () => {
    const r = proximaOcorrencia(base)!;
    expect(r.rascunho).toMatchObject({
      status: 'todo', due_date: utc('2026-12-14', '15:00'), assigned_to: 'ana', time_id: 'compras', sla_horas_uteis: 8,
      recurrence_rule: 'weekly', parent_recurrence_id: 'raiz', coluna_id: null,
    });
    expect(r.rascunho.checklist).toEqual([{ id: 'i1', item: 'Conferir', obrigatorio: true, feito: false }]);
    expect(r.chave_idempotencia).toBe('recorrencia:raiz:2026-12-14');
  });
  it('a série mantém o parent_recurrence_id da raiz', () => {
    expect(proximaOcorrencia({ ...base, id: 'filha', parent_recurrence_id: 'raiz' })!.rascunho.parent_recurrence_id).toBe('raiz');
  });
  it('não gera sem regra, com regra inválida, ainda aberta ou sem prazo-base', () => {
    expect(proximaOcorrencia({ ...base, recurrence_rule: null })).toBeNull();
    expect(proximaOcorrencia({ ...base, recurrence_rule: 'yearly' as never })).toBeNull();
    expect(proximaOcorrencia({ ...base, status: 'doing' })).toBeNull();
    expect(proximaOcorrencia({ ...base, due_date: null })).toBeNull();
  });
  it('a chave é a mesma para a mesma ocorrência (refazer não duplica)', () => {
    expect(chaveDaOcorrencia('s', iso('2026-12-14', '15:00'))).toBe(proximaOcorrencia(base)!.chave_idempotencia.replace('raiz', 's'));
  });
});
