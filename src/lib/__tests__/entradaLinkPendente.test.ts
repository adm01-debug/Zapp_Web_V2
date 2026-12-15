import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  consumirRascunhoExterno,
  guardarRascunhoExterno,
  limparRascunhoExterno,
} from '@/lib/rascunhoExterno';
import {
  consumirBroadcastPendente,
  guardarBroadcastPendente,
  lerBroadcastPendente,
  limparBroadcastPendente,
} from '@/lib/broadcastPendente';

/**
 * Transporte do link até a tela: inbox (rascunho por contato) e grupos (broadcast).
 *
 * Caso que este teste protege: o texto do link deve aparecer UMA vez, na conversa
 * certa. Reaplicado, o atendente mandaria a mesma cobrança duas vezes; entregue ao
 * contato errado, sairia mensagem para quem não devia.
 */

const CONTATO_A = 'contato-a';
const CONTATO_B = 'contato-b';

describe('rascunho externo', () => {
  beforeEach(() => limparRascunhoExterno());
  afterEach(() => {
    limparRascunhoExterno();
    vi.useRealTimers();
  });

  it('entrega o texto uma única vez, ao contato do link', () => {
    guardarRascunhoExterno(CONTATO_A, 'Segue a cobrança');
    expect(consumirRascunhoExterno(CONTATO_B)).toBeNull();
    expect(consumirRascunhoExterno(CONTATO_A)).toBe('Segue a cobrança');
    expect(consumirRascunhoExterno(CONTATO_A)).toBeNull();
  });

  it('ignora contato ou texto vazio', () => {
    guardarRascunhoExterno(null, 'texto');
    guardarRascunhoExterno(CONTATO_A, '   ');
    expect(consumirRascunhoExterno(CONTATO_A)).toBeNull();
  });

  it('expira depois de 10 minutos', () => {
    vi.useFakeTimers();
    guardarRascunhoExterno(CONTATO_A, 'Segue a cobrança');
    vi.advanceTimersByTime(10 * 60 * 1000 + 1);
    expect(consumirRascunhoExterno(CONTATO_A)).toBeNull();
  });
});

describe('broadcast pendente', () => {
  beforeEach(() => limparBroadcastPendente());
  afterEach(() => limparBroadcastPendente());

  it('entrega os grupos e o texto uma única vez', () => {
    guardarBroadcastPendente(['g1', 'g2'], 'Aviso geral');
    expect(consumirBroadcastPendente()).toEqual({ grupos: ['g1', 'g2'], texto: 'Aviso geral', meta: null });
    expect(consumirBroadcastPendente()).toBeNull();
  });

  it('ler não consome: o estado inicial do componente pode ler mais de uma vez', () => {
    guardarBroadcastPendente(['g1'], 'Aviso');
    expect(lerBroadcastPendente()).toEqual({ grupos: ['g1'], texto: 'Aviso', meta: null });
    expect(lerBroadcastPendente()).toEqual({ grupos: ['g1'], texto: 'Aviso', meta: null });
    expect(consumirBroadcastPendente()).toEqual({ grupos: ['g1'], texto: 'Aviso', meta: null });
    expect(lerBroadcastPendente()).toBeNull();
  });

  it('sem grupo não guarda pedido', () => {
    guardarBroadcastPendente([], 'Aviso');
    expect(consumirBroadcastPendente()).toBeNull();
  });
});

describe('origem do link', () => {
  beforeEach(() => limparBroadcastPendente());
  afterEach(() => limparBroadcastPendente());

  // Caso que este teste protege: a origem era descartada, entao o atendente nao
  // sabia qual sistema pediu o broadcast nem qual documento o motivou.
  it('leva origem e ref do link junto do pedido de broadcast', () => {
    guardarBroadcastPendente(['g1'], 'Aviso', { origem: 'loggi', ref: 'COT-42' });
    expect(lerBroadcastPendente()?.meta).toEqual({ origem: 'loggi', ref: 'COT-42' });
    expect(consumirBroadcastPendente()?.meta).toEqual({ origem: 'loggi', ref: 'COT-42' });
  });
});
