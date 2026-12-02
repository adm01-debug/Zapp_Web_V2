import { describe, it, expect } from 'vitest';
import { diffWords, LIMITE_CELULAS, type DiffPart } from '../textDiff';

const juntar = (partes: DiffPart[], tipos: DiffPart['type'][]) =>
  partes.filter((p) => tipos.includes(p.type)).map((p) => p.text).join('');

describe('diffWords (IA-072)', () => {
  it('textos iguais viram um único trecho equal', () => {
    expect(diffWords('Olá mundo', 'Olá mundo')).toEqual([{ type: 'equal', text: 'Olá mundo' }]);
    expect(diffWords('', '')).toEqual([]);
  });

  it('vazio × texto e texto × vazio', () => {
    expect(diffWords('', 'novo')).toEqual([{ type: 'add', text: 'novo' }]);
    expect(diffWords('velho', '')).toEqual([{ type: 'del', text: 'velho' }]);
  });

  it('inclusão de palavra', () => {
    const partes = diffWords('Olá cliente', 'Olá querido cliente');
    expect(partes.filter((p) => p.type === 'add').map((p) => p.text.trim())).toEqual(['querido']);
    expect(partes.some((p) => p.type === 'del')).toBe(false);
  });

  it('remoção de palavra', () => {
    const partes = diffWords('Olá querido cliente', 'Olá cliente');
    expect(partes.filter((p) => p.type === 'del').map((p) => p.text.trim())).toEqual(['querido']);
    expect(partes.some((p) => p.type === 'add')).toBe(false);
  });

  it('troca de palavra marca a removida e a incluída', () => {
    const partes = diffWords('O pedido chega amanhã', 'O pedido chega hoje');
    expect(juntar(partes, ['del'])).toBe('amanhã');
    expect(juntar(partes, ['add'])).toBe('hoje');
  });

  it('equal+del reconstrói o original e equal+add reconstrói a reescrita (espaços e quebras preservados)', () => {
    const a = 'Oi,  tudo bem?\nSeu pedido saiu hoje.';
    const b = 'Olá! Tudo bem?\n\nSeu pedido foi enviado hoje.';
    const partes = diffWords(a, b);
    expect(juntar(partes, ['equal', 'del'])).toBe(a);
    expect(juntar(partes, ['equal', 'add'])).toBe(b);
  });

  it('acima do limite não monta a matriz: devolve a troca inteira', () => {
    const lado = Math.ceil(Math.sqrt(LIMITE_CELULAS)) + 10;
    const a = Array.from({ length: lado }, (_, i) => `a${i}`).join(' ');
    const b = Array.from({ length: lado }, (_, i) => `b${i}`).join(' ');
    expect(diffWords(a, b)).toEqual([
      { type: 'del', text: a },
      { type: 'add', text: b },
    ]);
  });
});
