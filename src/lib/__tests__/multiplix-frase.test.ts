/**
 * EVO-1 — "seleção por linguagem natural, com conferência".
 * O que estes testes travam é o contrato da especificação §12: a frase vira
 * filtro estruturado, o que foi entendido fica visível e a interpretação nunca
 * amplia a base em silêncio.
 */
import { describe, it, expect } from 'vitest';
import { interpretarFrase } from '@/lib/multiplix-frase';

const RAMOS = [
  'Embalagens',
  'Brindes',
  'Material de escritório',
  'Transporte de cargas',
];
const UFS = ['SP', 'MG', 'RJ', 'MS', 'MT'];

describe('interpretarFrase', () => {
  it('frase da especificação vira papel + ramo + UF', () => {
    const r = interpretarFrase('fornecedores de embalagens de São Paulo', RAMOS, UFS);
    expect(r.filtros).toEqual({ roles: ['fornecedor'], ramo: 'Embalagens', uf: 'SP' });
    expect(r.filtros.search).toBeUndefined();
    expect(r.entendidos.map((e) => e.campo).sort()).toEqual(['ramo', 'roles', 'uf']);
  });

  it('acento e caixa não importam', () => {
    expect(interpretarFrase('FORNECEDORES DE EMBALAGENS DE SAO PAULO', RAMOS, UFS).filtros).toEqual(
      interpretarFrase('fornecedores de embalagens de São Paulo', RAMOS, UFS).filtros,
    );
  });

  it('mato grosso do sul ganha de mato grosso (nome mais longo primeiro)', () => {
    expect(interpretarFrase('clientes de mato grosso do sul', RAMOS, UFS).filtros.uf).toBe('MS');
    expect(interpretarFrase('clientes de mato grosso', RAMOS, UFS).filtros.uf).toBe('MT');
  });

  it('vários papéis na mesma frase', () => {
    const r = interpretarFrase('clientes e fornecedores do Pará', RAMOS, UFS);
    expect(r.filtros.roles).toEqual(['cliente', 'fornecedor']);
    expect(r.filtros.uf).toBeUndefined(); // PA não está na lista do servidor usada aqui
  });

  it('sem acento na UF também casa', () => {
    expect(interpretarFrase('transportadoras da Bahia').filtros.uf).toBe('BA');
  });

  it('o que não é filtro vira busca — a frase nunca some', () => {
    const r = interpretarFrase('clientes de embalagens em Campinas', RAMOS, UFS);
    expect(r.filtros.roles).toEqual(['cliente']);
    expect(r.filtros.ramo).toBe('Embalagens');
    expect(r.filtros.search).toBe('campinas');
    const busca = r.entendidos.find((e) => e.campo === 'search');
    expect(busca?.valor).toBe('campinas');
  });

  it('sem lista de ramos do servidor, nenhum ramo é inventado', () => {
    const r = interpretarFrase('fornecedores de embalagens de São Paulo');
    expect(r.filtros.ramo).toBeUndefined();
    // "embalagens" não desaparece: vai para a busca livre
    expect(r.filtros.search).toBe('embalagens');
  });

  it('frase sem nada reconhecível devolve só busca — nunca uma base ampliada', () => {
    const r = interpretarFrase('quem compra caixas', RAMOS, UFS);
    expect(r.filtros).toEqual({ search: 'quem compra caixas' });
    expect(r.filtros.roles).toBeUndefined();
  });

  it('frase vazia não produz filtro nenhum', () => {
    expect(interpretarFrase('   ', RAMOS, UFS)).toEqual({ filtros: {}, entendidos: [], naoReconhecido: [] });
  });

  it('ramo com nome que contém outro é escolhido pelo mais específico', () => {
    const r = interpretarFrase('fornecedores de material de escritorio', RAMOS, UFS);
    expect(r.filtros.ramo).toBe('Material de escritório');
    expect(r.filtros.search).toBeUndefined();
  });
});
