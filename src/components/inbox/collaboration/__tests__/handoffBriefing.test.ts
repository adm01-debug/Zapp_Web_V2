/**
 * IA-100 — briefing automático da passagem de atendimento: foto da memória da
 * conversa anexada à nota de handoff.
 */
import { describe, it, expect } from 'vitest';
import type { ConversationMemoryData, MemoryItem } from '@/hooks/crm/useConversationMemory';
import { buildHandoffBriefing, HANDOFF_BRIEFING_MAX_ITEMS } from '../handoffBriefing';

const m = (texto: string, natureza: MemoryItem['natureza'] = 'declarado'): MemoryItem => ({
  texto, origem: 'humano', natureza, autorProfileId: null, em: null,
});

const EMPTY: ConversationMemoryData = {
  facts: [],
  objectionsHandled: [],
  promisesMade: [],
  pendingItems: [],
  commercialSummary: null,
  cumulativeSummary: null,
  updatedAt: null,
};

describe('buildHandoffBriefing', () => {
  it('sem memória ou memória vazia: null (nada a anexar)', () => {
    expect(buildHandoffBriefing(null)).toBeNull();
    expect(buildHandoffBriefing(EMPTY)).toBeNull();
  });

  it('monta resumo, promessas, pendências e fatos, nessa ordem', () => {
    const text = buildHandoffBriefing({
      ...EMPTY,
      cumulativeSummary: 'Cliente quer 500 canecas',
      promisesMade: [m('Enviar orçamento até sexta')],
      pendingItems: [m('Confirmar cor')],
      facts: [m('Empresa de eventos')],
    });
    expect(text).toBe(
      [
        'Briefing automático:',
        'Resumo: Cliente quer 500 canecas',
        'Promessas:\n- Enviar orçamento até sexta',
        'Pendências:\n- Confirmar cor',
        'Fatos:\n- Empresa de eventos',
      ].join('\n')
    );
  });

  it('resumo cumulativo tem prioridade; sem ele usa o comercial', () => {
    expect(
      buildHandoffBriefing({ ...EMPTY, cumulativeSummary: 'acumulado', commercialSummary: 'comercial' })
    ).toContain('Resumo: acumulado');
    expect(buildHandoffBriefing({ ...EMPTY, commercialSummary: 'comercial' })).toBe(
      'Briefing automático:\nResumo: comercial'
    );
  });

  it('omite seções vazias e inclui objeções quando são o único conteúdo', () => {
    const text = buildHandoffBriefing({ ...EMPTY, objectionsHandled: [m('Preço alto')] });
    expect(text).toBe('Briefing automático:\nObjeções tratadas:\n- Preço alto');
    expect(text).not.toContain('Resumo');
    expect(text).not.toContain('Promessas');
  });

  it('corta cada lista no teto e informa quantos ficaram de fora', () => {
    const many = Array.from({ length: HANDOFF_BRIEFING_MAX_ITEMS + 2 }, (_, i) => m(`item ${i + 1}`));
    const text = buildHandoffBriefing({ ...EMPTY, pendingItems: many })!;
    expect(text).toContain(`- item ${HANDOFF_BRIEFING_MAX_ITEMS}`);
    expect(text).not.toContain(`- item ${HANDOFF_BRIEFING_MAX_ITEMS + 1}`);
    expect(text).toContain('- (+2 na memória do contato)');
  });

  it('IA-091: hipótese chega ao colega rotulada, não como fato', () => {
    const text = buildHandoffBriefing({ ...EMPTY, facts: [m('Compra para revenda', 'hipotese'), m('Tem CNPJ')] });
    expect(text).toBe('Briefing automático:\nFatos:\n- Compra para revenda (hipótese)\n- Tem CNPJ');
  });
});
