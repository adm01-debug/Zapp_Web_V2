import { describe, expect, it } from 'vitest';
import { avisoDeNumeros, conferirNumeros, extrairNumeros, normalizarMoeda } from '../../supabase/functions/_shared/preservar-numeros.ts';

describe('IA-073 — números e condições preservados na reescrita', () => {
  it('não acusa quando o preço é reescrito por extenso no mesmo valor', () => {
    const r = conferirNumeros(
      'O produto sai por R$ 45,90 e chega em 3 dias úteis.',
      'Olha, o produto fica em R$ 45,90 e chega em 3 dias úteis, combinado?',
    );
    expect(r.ok).toBe(true);
    expect(r.perdidos).toEqual([]);
  });

  it('ACUSA o preço trocado — o caso que ia direto para o cliente', () => {
    const r = conferirNumeros('O produto sai por R$ 45,90.', 'O produto sai por R$ 54,90.');
    expect(r.ok).toBe(false);
    expect(r.perdidos.map((p) => p.bruto)).toEqual(['R$ 45,90']);
    expect(r.inventados.map((p) => p.bruto)).toEqual(['R$ 54,90']);
    expect(avisoDeNumeros(r)).toContain('R$ 45,90');
  });

  it('ACUSA o prazo que sumiu', () => {
    const r = conferirNumeros('Entrego em 5 dias úteis.', 'Entrego em breve.');
    expect(r.ok).toBe(false);
    expect(r.perdidos.map((p) => p.bruto)).toEqual(['5']);
  });

  it('ACUSA a data alterada', () => {
    const r = conferirNumeros('A visita é dia 12/03.', 'A visita é dia 12/04.');
    expect(r.ok).toBe(false);
    expect(r.perdidos[0].tipo).toBe('data');
    expect(r.perdidos[0].bruto).toBe('12/03');
  });

  it('distingue data de número solto: 12/03 não vira "12" e "03"', () => {
    const numeros = extrairNumeros('A visita é dia 12/03.');
    expect(numeros.map((n) => n.tipo)).toEqual(['data']);
  });

  it('normaliza os formatos de preço usados no Brasil', () => {
    expect(normalizarMoeda('R$ 1.045,90')).toBe('1045.90');
    expect(normalizarMoeda('R$ 1045.90')).toBe('1045.90');
    expect(normalizarMoeda('R$ 45')).toBe('45.00');
    // 1.045,90 e 1045,90 são o mesmo valor escrito de dois jeitos.
    expect(conferirNumeros('R$ 1.045,90', 'R$ 1045,90').ok).toBe(true);
  });

  it('confere percentual', () => {
    expect(conferirNumeros('Desconto de 15% no total.', 'Com 15% de desconto no total.').ok).toBe(true);
    expect(conferirNumeros('Desconto de 15% no total.', 'Com 50% de desconto no total.').ok).toBe(false);
  });

  it('acrescentar número novo não reprova, mas é reportado para auditoria', () => {
    const r = conferirNumeros('Chega em 3 dias.', 'Chega em 3 dias, até 18h.');
    expect(r.ok).toBe(true);
    expect(r.inventados.map((p) => p.bruto)).toEqual(['18']);
  });

  it('texto sem número algum passa sem aviso', () => {
    const r = conferirNumeros('Vou verificar com o setor.', 'Claro, já vou verificar com o setor.');
    expect(r.ok).toBe(true);
    expect(avisoDeNumeros(r)).toBeNull();
  });

  it('não confunde número de pedido colado ao texto', () => {
    const r = conferirNumeros('Pedido 8842 confirmado.', 'Seu pedido 8842 está confirmado.');
    expect(r.ok).toBe(true);
  });

  it('o mesmo número repetido exige as duas ocorrências', () => {
    const r = conferirNumeros('2 caixas por R$ 10 e 2 brindes.', '2 caixas por R$ 10.');
    expect(r.ok).toBe(false);
    expect(r.perdidos.map((p) => p.bruto)).toEqual(['2']);
  });
});
