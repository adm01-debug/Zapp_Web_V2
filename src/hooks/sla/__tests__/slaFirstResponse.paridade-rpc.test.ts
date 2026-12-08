import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  classifyFirstResponse,
  tallyFirstResponse,
} from '@/hooks/sla/slaFirstResponse';

/**
 * DASH-022 — o SLA por agente/fila divergia do total geral.
 *
 * A RPC `sla_first_response_by_actor` contava a violacao so quando havia carimbo
 * de resposta (`avaliado = first_response_at is not null`). A regra unica do front
 * (`slaFirstResponse.ts:28`) diz o contrario: a violacao MANDA, com ou sem carimbo
 * — e o escritor canonico grava `first_response_breached` em linha sem carimbo.
 * Conversa estourada sem resposta caia em `pending` (fora do denominador) no
 * painel por agente e em `breached` no total.
 *
 * O teste trava os dois lados: a regra do front e a expressao que a ultima
 * migration da RPC usa para `avaliado`. Se alguem voltar a excluir a violacao
 * sem carimbo, quebra aqui em vez de divergir em producao.
 */

const MIGRATIONS = join(process.cwd(), 'supabase', 'migrations');

/** Ultima definicao de `sla_first_response_by_actor` no diretorio de migrations. */
function corpoDaRpcMaisRecente(): string {
  const arquivos = readdirSync(MIGRATIONS)
    .filter((n) => n.endsWith('.sql'))
    .sort();
  for (let i = arquivos.length - 1; i >= 0; i--) {
    const sql = readFileSync(join(MIGRATIONS, arquivos[i]), 'utf8');
    if (/function\s+public\.sla_first_response_by_actor/i.test(sql)) return sql;
  }
  throw new Error('nenhuma migration define sla_first_response_by_actor');
}

describe('DASH-022 — violacao sem carimbo e AVALIADA nos dois lados', () => {
  it('regra unica do front: violacao vence o carimbo ausente', () => {
    expect(classifyFirstResponse({ first_response_breached: true, first_response_at: null })).toBe('breached');
  });

  it('contagem do front: violada sem carimbo entra no denominador', () => {
    const tally = tallyFirstResponse([
      { first_response_breached: true, first_response_at: null },
      { first_response_breached: false, first_response_at: '2026-12-01T12:00:00Z' },
      { first_response_breached: false, first_response_at: null },
    ]);
    expect(tally).toEqual({ evaluated: 2, onTime: 1, breached: 1, pending: 1 });
  });

  it('a migration mais recente da RPC inclui a violacao no denominador', () => {
    const sql = corpoDaRpcMaisRecente();
    expect(sql).toMatch(/\(\s*b\.breached\s+or\s+b\.first_response_at\s+is\s+not\s+null\s*\)\s+as\s+avaliado/i);
    // O erro antigo nao pode voltar.
    expect(sql).not.toMatch(/\(\s*b\.first_response_at\s+is\s+not\s+null\s*\)\s+as\s+avaliado/i);
  });
});