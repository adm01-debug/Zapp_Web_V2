import { describe, it, expect } from 'vitest';
import {
  crescimento12s,
  novos30d,
  rotuloBloco30d,
  rotuloSemana12,
  totalNaBase,
} from '../contactsBaseSeries';

/**
 * Leituras das séries de `contacts_stats_series`.
 *
 * O que este arquivo prova: a ordem dos índices da RPC é respeitada (o índice 0 é o mais
 * ANTIGO, nos dois formatos) e série vazia não vira "base vazia".
 */

describe('rotuloBloco30d', () => {
  it('o índice 0 é o bloco mais antigo e o 6 é o mais recente', () => {
    expect(rotuloBloco30d(0)).toBe('30–26 dias atrás');
    expect(rotuloBloco30d(5)).toBe('10–6 dias atrás');
    expect(rotuloBloco30d(6)).toBe('últimos 6 dias');
  });
});

describe('rotuloSemana12', () => {
  it('o índice 11 é a semana atual', () => {
    expect(rotuloSemana12(11)).toBe('esta semana');
    expect(rotuloSemana12(10)).toBe('1 semana atrás');
    expect(rotuloSemana12(0)).toBe('11 semanas atrás');
  });
});

describe('totalNaBase', () => {
  /** Acumulado real de produção (06/12/2026, sem legados). */
  const PRODUCAO = [2125, 2504, 2509, 2511, 2515, 2515, 2703, 2728, 2728, 3404, 3684, 3860];

  it('o total de hoje é o último valor do acumulado', () => {
    expect(totalNaBase(PRODUCAO)).toBe(3860);
  });

  it('série vazia não vira zero — vira "sem dado"', () => {
    expect(totalNaBase([])).toBeNull();
  });

  it('crescimento é o último menos o primeiro, e exige os dois extremos', () => {
    expect(crescimento12s(PRODUCAO)).toBe(1735);
    expect(crescimento12s([7])).toBeNull();
    expect(crescimento12s([])).toBeNull();
  });
});

describe('novos30d', () => {
  it('soma os 7 blocos', () => {
    // Blocos reais de produção (06/12/2026, sem legados).
    expect(novos30d([0, 0, 186, 490, 187, 94, 175])).toBe(1132);
    expect(novos30d([])).toBe(0);
  });
});
