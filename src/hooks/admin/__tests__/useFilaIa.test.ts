import { describe, it, expect } from 'vitest';
import { mapSaudeFilaIa, mensagemDeFalha } from '../useFilaIa';

/** Corpo real da RPC ai_jobs_health (migration 20261204210000). */
const CORPO = {
  window_hours: 168,
  since: '2026-11-30T00:00:00Z',
  totals: { queued: 0, running: 1, partial: 0, succeeded: 1978, failed: 6306, cancelled: 0, outcome_unknown: 4, total: 8289 },
  failures: [
    { error_code: 'BUDGET_EXCEEDED', function_name: 'copilot-live', kind: 'copilot.tick', count: 3328, last_at: '2026-12-05T18:39:03Z' },
  ],
  queue: { queued: 2, available_now: 1, running: 1, lease_expired: 1, expired: 0, oldest_queued_at: '2026-12-07T01:00:00Z' },
  recent_failures: [
    { id: 'a1', kind: 'copilot.tick', function_name: 'copilot-live', status: 'failed', error_code: 'CIRCUIT_OPEN', attempt_count: 3, max_attempts: 3, created_at: '2026-12-04T19:51:39Z', finished_at: '2026-12-04T19:51:40Z' },
  ],
};

describe('mapSaudeFilaIa', () => {
  it('rejeita corpo sem totals ou sem queue (não finge fila saudável)', () => {
    expect(mapSaudeFilaIa(null)).toBeNull();
    expect(mapSaudeFilaIa({})).toBeNull();
    expect(mapSaudeFilaIa({ totals: {} })).toBeNull();
    expect(mapSaudeFilaIa({ queue: {} })).toBeNull();
    expect(mapSaudeFilaIa([CORPO])).toBeNull();
  });

  it('lê os totais, as falhas e o estado da fila', () => {
    const r = mapSaudeFilaIa(CORPO);
    expect(r?.totais.total).toBe(8289);
    expect(r?.totais.falhas).toBe(6306);
    expect(r?.falhasPorCodigo[0]).toEqual({
      codigo: 'BUDGET_EXCEEDED', funcao: 'copilot-live', tipo: 'copilot.tick', quantidade: 3328, ultima: '2026-12-05T18:39:03Z',
    });
    expect(r?.fila.travadas).toBe(1);
    expect(r?.falhasRecentes[0].codigo).toBe('CIRCUIT_OPEN');
  });

  it('a taxa de falha soma falhas e sem-desfecho e é null quando não houve execução', () => {
    const r = mapSaudeFilaIa(CORPO);
    expect(r?.taxaFalha).toBeCloseTo((6306 + 4) / 8289, 6);
    const vazio = mapSaudeFilaIa({ totals: { total: 0 }, queue: {} });
    expect(vazio?.taxaFalha).toBeNull();
  });

  it('listas ausentes viram vazias, não quebram', () => {
    const r = mapSaudeFilaIa({ totals: { total: 1, succeeded: 1 }, queue: {} });
    expect(r?.falhasPorCodigo).toEqual([]);
    expect(r?.falhasRecentes).toEqual([]);
    expect(r?.fila.naFila).toBe(0);
  });
});

describe('mensagemDeFalha', () => {
  it('42501 é acesso negado, sem ecoar a mensagem crua do banco', () => {
    const texto = mensagemDeFalha({ code: '42501', message: 'permission denied for table ai_jobs' });
    expect(texto).toContain('Acesso negado');
    expect(texto).not.toContain('ai_jobs');
  });

  it('função ainda não aplicada no banco é dita como tal, não como erro genérico', () => {
    expect(mensagemDeFalha({ code: 'PGRST202' })).toContain('ainda não está publicada');
  });

  it('período recusado e erro genérico têm textos próprios', () => {
    expect(mensagemDeFalha({ code: '22023' })).toContain('recusou o período');
    expect(mensagemDeFalha({ code: 'XX000' })).toContain('Tente de novo');
  });
});
