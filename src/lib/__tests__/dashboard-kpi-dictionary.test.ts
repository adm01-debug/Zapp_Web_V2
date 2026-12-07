import { describe, it, expect } from 'vitest';
import {
  KPI_DEFINITIONS,
  KPI_DICTIONARY,
  findKpiDefinition,
  searchKpiDefinitions,
} from '@/lib/dashboard-kpi-dictionary';

describe('DASH-006 — dicionário de indicadores', () => {
  it('toda definição tem unidade, numerador e denominador preenchidos', () => {
    for (const def of KPI_DEFINITIONS) {
      expect(def.label.trim(), def.key).not.toBe('');
      expect(def.unitLabel.trim(), def.key).not.toBe('');
      expect(def.numerator.trim(), def.key).not.toBe('');
      expect(def.denominator.trim(), def.key).not.toBe('');
    }
  });

  it('não repete chave nem rótulo dentro do mesmo grupo', () => {
    const keys = KPI_DEFINITIONS.map((def) => def.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const group of KPI_DICTIONARY) {
      const labels = group.items.map((def) => def.label);
      expect(new Set(labels).size, group.id).toBe(labels.length);
    }
  });

  it('responde pelos rótulos que os cartões realmente exibem', () => {
    expect(findKpiDefinition('Taxa Geral SLA')?.key).toBe('taxa-geral-sla');
    expect(findKpiDefinition('No Prazo')?.key).toBe('no-prazo');
    expect(findKpiDefinition('Total Conversas')?.key).toBe('total-conversas-sla');
    expect(findKpiDefinition('Atendentes Online')?.key).toBe('atendentes-online');
    expect(findKpiDefinition('Fila: Não Lidas')?.key).toBe('nao-lidas');
    expect(findKpiDefinition('Minhas Resolvidas Hoje')?.key).toBe('resolvidas');
    expect(findKpiDefinition('Conversas Abertas')?.key).toBe('conversas-abertas');
  });

  it('o grupo desempata rótulos repetidos entre telas', () => {
    // "Conversas resolvidas" só existe no grupo de atendentes, mas a busca por
    // grupo precisa continuar a funcional funcionar quando houver repetição.
    expect(findKpiDefinition('Conversas resolvidas', { groupId: 'atendentes' })?.key)
      .toBe('conversas-resolvidas-atendente');
    expect(findKpiDefinition('Conversas resolvidas', { groupId: 'sla' })).toBeNull();
  });

  it('não inventa definição para rótulo desconhecido', () => {
    expect(findKpiDefinition('Indicador Inventado')).toBeNull();
  });

  it('a busca livre acha por unidade e por fórmula, não só por nome', () => {
    const porUnidade = searchKpiDefinitions('pontos (−100 a 100)');
    expect(porUnidade.map((def) => def.key)).toContain('nps');

    const porFormula = searchKpiDefinitions('promotores');
    expect(porFormula.map((def) => def.key)).toContain('nps');

    expect(searchKpiDefinitions('')).toHaveLength(KPI_DEFINITIONS.length);
    expect(searchKpiDefinitions('zzz-nao-existe')).toHaveLength(0);
  });

  it('CSAT e NPS declaram o denominador que justifica "—" quando não há resposta', () => {
    const csat = findKpiDefinition('CSAT');
    const nps = findKpiDefinition('NPS');
    expect(csat?.unit).toBe('percentual');
    expect(csat?.denominator).toContain('Respostas de satisfação');
    expect(nps?.unit).toBe('pontuacao');
    expect(nps?.numerator).toContain('promotores');
  });
});