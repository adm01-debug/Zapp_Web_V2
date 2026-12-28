import { describe, it, expect } from 'vitest';
import { mapUtilidadeIa, mensagemDeFalhaDaUtilidade, JANELAS_UTILIDADE_IA } from '../useUtilidadeIa';

/** Corpo real da RPC ai_utility_health (migration 20261222030000). */
const CORPO = {
  window_hours: 24,
  since: '2026-12-21T00:00:00Z',
  suggestions: { generated: 4, offered: 8, accepted: 2, discarded: 2, pending: 0, acceptance_rate: 0.5, avg_accept_ms: 1200 },
  discard_reasons: [{ reason: 'fechou', count: 2 }, { reason: 'regerou', count: 1 }],
  sent: { total: 4, unchanged: 1, lightly_edited: 2, heavily_edited: 1, unchanged_rate: 0.25 },
  thumbs: { positive: 1, negative: 2 },
};

describe('mapUtilidadeIa', () => {
  it('rejeita corpo sem as seções de sugestões ou de envio (não finge IA saudável)', () => {
    expect(mapUtilidadeIa(null)).toBeNull();
    expect(mapUtilidadeIa({})).toBeNull();
    expect(mapUtilidadeIa({ suggestions: {} })).toBeNull();
    expect(mapUtilidadeIa({ sent: {} })).toBeNull();
    expect(mapUtilidadeIa([CORPO])).toBeNull();
  });

  it('lê as contagens, a taxa de aceitação, os motivos e o que foi enviado', () => {
    const r = mapUtilidadeIa(CORPO);
    expect(r?.sugeridas.geradas).toBe(4);
    expect(r?.sugeridas.oferecidas).toBe(8);
    expect(r?.sugeridas.aceitas).toBe(2);
    expect(r?.sugeridas.taxaAceitacao).toBe(0.5);
    expect(r?.sugeridas.tempoMedioAceiteMs).toBe(1200);
    expect(r?.motivosDeDescarte).toEqual([
      { motivo: 'fechou', quantidade: 2 },
      { motivo: 'regerou', quantidade: 1 },
    ]);
    expect(r?.enviadas.semEdicao).toBe(1);
    expect(r?.enviadas.taxaSemEdicao).toBe(0.25);
    expect(r?.joinhas).toEqual({ positivo: 1, negativo: 2 });
  });

  it('janela sem geração devolve taxas nulas, não 0%', () => {
    const r = mapUtilidadeIa({
      window_hours: 24,
      suggestions: { generated: 0, offered: 0, accepted: 0, discarded: 0, pending: 0, acceptance_rate: null, avg_accept_ms: null },
      discard_reasons: [],
      sent: { total: 0, unchanged: 0, lightly_edited: 0, heavily_edited: 0, unchanged_rate: null },
      thumbs: { positive: 0, negative: 0 },
    });
    expect(r?.sugeridas.taxaAceitacao).toBeNull();
    expect(r?.enviadas.taxaSemEdicao).toBeNull();
    expect(r?.motivosDeDescarte).toEqual([]);
  });

  it('campos ausentes viram zero e listas estranhas não quebram', () => {
    const r = mapUtilidadeIa({ suggestions: {}, sent: {}, discard_reasons: 'nada', thumbs: null });
    expect(r?.sugeridas.geradas).toBe(0);
    expect(r?.enviadas.total).toBe(0);
    expect(r?.motivosDeDescarte).toEqual([]);
    expect(r?.joinhas).toEqual({ positivo: 0, negativo: 0 });
  });

  it('as janelas pedidas são as que a RPC aceita', () => {
    expect(JANELAS_UTILIDADE_IA.map((j) => j.horas)).toEqual([24, 168, 720]);
  });
});

describe('mensagemDeFalhaDaUtilidade', () => {
  it('42501 é acesso negado, sem ecoar a mensagem crua do banco', () => {
    const texto = mensagemDeFalhaDaUtilidade({ code: '42501', message: 'permission denied for function ai_utility_health' });
    expect(texto).toContain('Acesso negado');
    expect(texto).not.toContain('ai_utility_health');
  });

  it('função ainda não aplicada no banco é dita como tal', () => {
    expect(mensagemDeFalhaDaUtilidade({ code: 'PGRST202' })).toContain('ainda não está publicada');
  });

  it('período recusado e erro genérico têm textos próprios', () => {
    expect(mensagemDeFalhaDaUtilidade({ code: '22023' })).toContain('recusou o período');
    expect(mensagemDeFalhaDaUtilidade({ code: 'XX000' })).toContain('Tente de novo');
  });
});