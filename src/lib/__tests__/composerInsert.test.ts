import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assinarInsercaoComposer,
  consumirInsercaoComposer,
  limparInsercaoComposer,
  pedirInsercaoNoComposer,
} from '../composerInsert';

describe('composerInsert — ponte do painel do contato para o rascunho', () => {
  beforeEach(() => limparInsercaoComposer());

  it('entrega o texto uma vez ao contato dono (sem enviar)', () => {
    expect(pedirInsercaoNoComposer('c1', '  O prazo é de 10 dias.  ')).toBe(true);
    expect(consumirInsercaoComposer('c1')).toBe('O prazo é de 10 dias.');
    expect(consumirInsercaoComposer('c1')).toBeNull();
  });

  it('pedido de outro contato não aparece no compositor de conversa diferente', () => {
    pedirInsercaoNoComposer('c1', 'artigo A');
    expect(consumirInsercaoComposer('c2')).toBeNull();
    expect(consumirInsercaoComposer('c1')).toBe('artigo A');
  });

  it('avisa os ouvintes do ChatPanel montado quando um pedido chega', () => {
    const ouvinte = vi.fn();
    const cancelar = assinarInsercaoComposer(ouvinte);
    pedirInsercaoNoComposer('c1', 'artigo');
    expect(ouvinte).toHaveBeenCalledTimes(1);
    cancelar();
    pedirInsercaoNoComposer('c1', 'outro');
    expect(ouvinte).toHaveBeenCalledTimes(1);
  });

  it('sem contato ou sem texto não guarda pedido e devolve false (painel avisa)', () => {
    expect(pedirInsercaoNoComposer(null, 'artigo')).toBe(false);
    expect(pedirInsercaoNoComposer('c1', '   ')).toBe(false);
    expect(consumirInsercaoComposer('c1')).toBeNull();
  });
});
