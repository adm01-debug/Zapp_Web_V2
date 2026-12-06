import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeConversationTiming, type ConversationTurn } from '../../supabase/functions/_shared/ai-conversation-pipeline.ts';

const turn = (sender: string, iso: string | undefined, content = 'oi'): ConversationTurn => ({
  sender,
  content,
  ...(iso ? { created_at: iso } : {}),
});

describe('computeConversationTiming (IA-066)', () => {
  it('mede a espera do interlocutor até a primeira resposta nossa', () => {
    const t = computeConversationTiming([
      turn('contact', '2026-11-29T10:00:00.000Z'),
      turn('contact', '2026-11-29T10:02:00.000Z'),
      turn('agent', '2026-11-29T10:12:00.000Z'),   // 12 min desde a última do cliente
      turn('contact', '2026-11-29T10:30:00.000Z'), // 18 min — nosso tempo de resposta
      turn('agent', '2026-11-29T10:33:00.000Z'),   // 3 min — espera do cliente
    ]);
    expect(t).not.toBeNull();
    expect(t!.totalMinutes).toBe(33);
    expect(t!.customerWaits).toBe(2);
    // A espera conta da PRIMEIRA mensagem do interlocutor ainda sem resposta:
    // 10:00 → 10:12 = 12 min (não 10, contando só da 10:02); e 10:30 → 10:33 = 3 min.
    expect(t!.avgCustomerWaitMinutes).toBe(7.5);
    expect(t!.maxCustomerWaitMinutes).toBe(12);
    expect(t!.avgAgentResponseMinutes).toBe(18);
  });

  it('não ordena pelo array: usa o horário real das mensagens', () => {
    const t = computeConversationTiming([
      turn('agent', '2026-11-29T10:10:00.000Z'),
      turn('contact', '2026-11-29T10:00:00.000Z'),
    ]);
    expect(t!.startedAt).toBe('2026-11-29T10:00:00.000Z');
    expect(t!.totalMinutes).toBe(10);
  });

  it('devolve null com menos de duas mensagens datadas e conta as sem horário', () => {
    expect(computeConversationTiming([turn('agent', '2026-11-29T10:00:00.000Z'), turn('contact', undefined)])).toBeNull();

    const t = computeConversationTiming([
      turn('contact', '2026-11-29T10:00:00.000Z'),
      turn('agent', '2026-11-29T10:05:00.000Z'),
      turn('contact', undefined),
    ]);
    expect(t!.turnsWithoutTimestamp).toBe(1);
    expect(t!.avgCustomerWaitMinutes).toBe(5);
  });

  it('descarta horário inválido em vez de produzir NaN', () => {
    const t = computeConversationTiming([
      turn('contact', '2026-11-29T10:00:00.000Z'),
      turn('agent', 'ontem'),
      turn('agent', '2026-11-29T10:04:00.000Z'),
    ]);
    expect(t!.turnsWithoutTimestamp).toBe(1);
    expect(t!.totalMinutes).toBe(4);
    expect(Number.isNaN(t!.totalMinutes)).toBe(false);
  });

  it('sem interlocutor identificado não inventa espera: fica null', () => {
    const t = computeConversationTiming([
      turn('agent', '2026-11-29T10:00:00.000Z'),
      turn('agent', '2026-11-29T10:03:00.000Z'),
    ]);
    expect(t!.avgCustomerWaitMinutes).toBeNull();
    expect(t!.maxCustomerWaitMinutes).toBeNull();
    expect(t!.customerWaits).toBe(0);
  });
});

// O prompt da análise precisa RECEBER os números medidos; antes só pedia ao
// modelo que "considerasse o tempo de resposta", sem nenhum valor, e ele estimava.
describe('prompt da análise usa as métricas medidas (IA-066)', () => {
  const fonte = readFileSync('supabase/functions/ai-conversation-analysis/index.ts', 'utf8');

  it('calcula os tempos a partir das mensagens', () => {
    expect(fonte).toContain('computeConversationTiming(messages)');
  });

  it('injeta as métricas no contexto enviado ao modelo', () => {
    expect(fonte).toContain('Tempos medidos');
    expect(fonte).toContain('timing.avgCustomerWaitMinutes');
    expect(fonte).toContain('timing.avgAgentResponseMinutes');
  });
});
