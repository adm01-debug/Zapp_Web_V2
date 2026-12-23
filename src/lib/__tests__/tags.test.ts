/**
 * E18 — teste nominal do helper de etiquetas.
 *
 * A regra `wa:` separa a etiqueta do WhatsApp (`wa:<labelId>:<nome>`) da
 * etiqueta livre do CRM. Sem ela a remoção em massa apagava label do WhatsApp.
 */
import { describe, expect, it } from 'vitest';
import { filterCustomTags, getTagDisplayName, isWhatsAppTag } from '@/lib/tags';

describe('isWhatsAppTag', () => {
  it('reconhece o prefixo wa: sem diferenciar caixa', () => {
    expect(isWhatsAppTag('wa:123:Cliente')).toBe(true);
    expect(isWhatsAppTag('WA:123:Cliente')).toBe(true);
    expect(isWhatsAppTag('Wa:abc:Vip')).toBe(true);
  });

  it('nao trata etiqueta livre como do WhatsApp', () => {
    expect(isWhatsAppTag('Cliente')).toBe(false);
    expect(isWhatsAppTag('')).toBe(false);
    expect(isWhatsAppTag('wa')).toBe(false);
    expect(isWhatsAppTag(' wa:123:Cliente')).toBe(false);
    expect(isWhatsAppTag('whatsapp:123:Cliente')).toBe(false);
  });
});

describe('getTagDisplayName', () => {
  it('devolve o nome do label, nao o id', () => {
    expect(getTagDisplayName('wa:123456:Cliente Antigo')).toBe('Cliente Antigo');
  });

  it('preserva dois-pontos dentro do nome do label', () => {
    expect(getTagDisplayName('wa:123:Nome: com dois-pontos')).toBe('Nome: com dois-pontos');
  });

  it('devolve a etiqueta original quando nao e do WhatsApp', () => {
    expect(getTagDisplayName('Cliente')).toBe('Cliente');
  });

  it('devolve a etiqueta original quando o formato esta incompleto', () => {
    expect(getTagDisplayName('wa:123')).toBe('wa:123');
    expect(getTagDisplayName('wa::Cliente')).toBe('wa::Cliente');
  });
});

describe('filterCustomTags', () => {
  it('remove as do WhatsApp e preserva a ordem das livres', () => {
    expect(filterCustomTags(['Cliente', 'wa:1:A', 'Vip', 'wa:2:B'])).toEqual(['Cliente', 'Vip']);
  });

  it('devolve lista vazia quando so ha etiquetas do WhatsApp', () => {
    expect(filterCustomTags(['wa:1:A'])).toEqual([]);
  });

  it('nao muta o array recebido', () => {
    const entrada = ['wa:1:A', 'Cliente'];
    filterCustomTags(entrada);
    expect(entrada).toEqual(['wa:1:A', 'Cliente']);
  });
});