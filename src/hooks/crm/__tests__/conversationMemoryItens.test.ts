/**
 * IA-091 — itens da memória da conversa com origem (autoria, fato/hipótese).
 */
import { describe, it, expect } from 'vitest';
import { toMemoryItemList, memoryItemText, parseConversationMemory } from '@/hooks/crm/useConversationMemory';

describe('toMemoryItemList', () => {
  it('string legada vira item declarado por pessoa, sem autor', () => {
    expect(toMemoryItemList(['  Compra para revenda '])).toEqual([
      { texto: 'Compra para revenda', origem: 'humano', natureza: 'declarado', autorProfileId: null, em: null },
    ]);
  });

  it('objeto com origem é lido com autor e data', () => {
    expect(
      toMemoryItemList([{ texto: 'Tem CNPJ', origem: 'humano', natureza: 'confirmado', autor_profile_id: 'p1', em: '2026-11-01T10:00:00Z' }]),
    ).toEqual([{ texto: 'Tem CNPJ', origem: 'humano', natureza: 'confirmado', autorProfileId: 'p1', em: '2026-11-01T10:00:00Z' }]);
  });

  it('valor desconhecido cai no padrão seguro; item da IA sem natureza é hipótese, nunca confirmado', () => {
    const [humano, ia] = toMemoryItemList([
      { texto: 'A', origem: 'robo', natureza: 'certeza' },
      { texto: 'B', origem: 'ia' },
    ]);
    expect(humano).toMatchObject({ origem: 'humano', natureza: 'declarado' });
    expect(ia).toMatchObject({ origem: 'ia', natureza: 'hipotese' });
  });

  it('objeto sem texto não some: vira JSON, como antes', () => {
    expect(toMemoryItemList([{ valor: 1 }, null, '', 42])).toEqual([
      { texto: '{"valor":1}', origem: 'humano', natureza: 'declarado', autorProfileId: null, em: null },
      { texto: '42', origem: 'humano', natureza: 'declarado', autorProfileId: null, em: null },
    ]);
  });

  it('chave "text" vale como "texto" (mesma leitura do banco)', () => {
    expect(toMemoryItemList([{ text: ' Ligar sexta ' }, { texto: 'A', text: 'B' }]).map((i) => i.texto)).toEqual(['Ligar sexta', 'A']);
  });

  it('soTexto espelha o banco: ignora número, booleano, array e objeto sem texto', () => {
    const lista = [' Enviar amostra ', { texto: 'Ligar' }, { text: 'Visitar' }, { valor: 1 }, 42, true, ['x'], null, '', '  ', { texto: '  ' }, { texto: null, text: 'Cair no text' }];
    expect(toMemoryItemList(lista, { soTexto: true }).map((i) => i.texto)).toEqual(
      ['Enviar amostra', 'Ligar', 'Visitar', 'Cair no text'],
    );
  });

  it('promises_made usa soTexto (contador do banner = o que o banco importa); as outras listas seguem sem perder dado', () => {
    const mem = parseConversationMemory({ promises_made: ['A', 7, { valor: 1 }, { text: 'B' }], facts: [7, { valor: 1 }] });
    expect(mem?.promisesMade.map((i) => i.texto)).toEqual(['A', 'B']);
    expect(mem?.facts.map((i) => i.texto)).toEqual(['7', '{"valor":1}']);
  });

  it('parseConversationMemory aceita listas mistas (legado + objeto)', () => {
    const mem = parseConversationMemory({
      promises_made: ['Enviar amostra', { texto: 'Ligar sexta', origem: 'humano', natureza: 'declarado' }],
    });
    expect(mem?.promisesMade.map((i) => i.texto)).toEqual(['Enviar amostra', 'Ligar sexta']);
  });
});

describe('memoryItemText', () => {
  it('lê string legada e objeto com texto', () => {
    expect(memoryItemText('Enviar amostra')).toBe('Enviar amostra');
    expect(memoryItemText({ texto: 'Ligar sexta' })).toBe('Ligar sexta');
    expect(memoryItemText(null)).toBe('');
  });
});
