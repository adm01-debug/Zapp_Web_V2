import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mapConversasAguardando } from '@/hooks/sla/useSLAConversasAguardando';

/**
 * E440 — contrato estático da migration que o painel chama:
 *  - a lista de quem espera (`sla_conversas_aguardando`) é por CONVERSA (um ciclo em aberto
 *    mais antigo por contato, first_response_at IS NULL), com espera em segundos e RLS do
 *    chamador preservada (SECURITY INVOKER + grant só a authenticated/service_role);
 *  - os indicadores (`sla_first_response_metrics_v2`) contam cada conversa uma vez: a avaliada
 *    sai da primeira resposta mais recente do contato e a pendente de sla_first_response_pendencias;
 *  - sessão sem permissão não executa (EXECUTE revogado de PUBLIC e anon).
 * A prova em banco descartável fica em scripts/db-audit/sla-e440-conversas-aguardando.test.mjs.
 */

const MIGRATIONS = join(process.cwd(), 'supabase', 'migrations');
const ARQUIVO = '20270101185000_e440_sla_conversas_aguardando.sql';

function sqlDaMigration(): string {
  const arquivos = readdirSync(MIGRATIONS).filter((n) => n.endsWith('.sql')).sort();
  const comAsFuncoes = arquivos.filter((n) => /function\s+public\.sla_conversas_aguardando/i.test(readFileSync(join(MIGRATIONS, n), 'utf8')));
  expect(comAsFuncoes).toContain(ARQUIVO);
  return readFileSync(join(MIGRATIONS, comAsFuncoes[comAsFuncoes.length - 1]), 'utf8');
}

function bloco(sql: string, nome: string): string {
  const inicio = sql.search(new RegExp(`create or replace function public\\.${nome}\\b`, 'i'));
  expect(inicio).toBeGreaterThanOrEqual(0);
  const resto = sql.slice(inicio);
  const tag = resto.match(/\$function\$/);
  expect(tag).not.toBeNull();
  return resto.slice(0, resto.indexOf('$function$', (tag?.index ?? 0) + 1) + '$function$'.length);
}

describe('E440 — lista de conversas aguardando primeira resposta', () => {
  const sql = sqlDaMigration();

  it('é por conversa: um ciclo em aberto (first_response_at nulo) e o mais antigo do contato', () => {
    const lista = bloco(sql, 'sla_conversas_aguardando');
    expect(lista).toMatch(/distinct on \(s\.contact_id\)/i);
    expect(lista).toMatch(/s\.first_response_at is null/i);
    expect(lista).toMatch(/order by s\.contact_id,\s*s\.first_message_at asc/i);
    expect(lista).toMatch(/waiting_seconds/i);
    expect(lista).toMatch(/security invoker/i);
    expect(lista).toMatch(/set search_path to 'public', 'pg_temp'/i);
  });

  it('não abre sessão sem permissão: EXECUTE revogado de PUBLIC e anon', () => {
    expect(sql).toMatch(/revoke all on function public\.sla_conversas_aguardando\(timestamptz, uuid\) from public, anon/i);
    expect(sql).toMatch(/grant execute on function public\.sla_conversas_aguardando\(timestamptz, uuid\) to authenticated, service_role/i);
    expect(sql).toMatch(/revoke all on function public\.sla_first_response_metrics_v2\(timestamptz\) from public, anon/i);
    expect(sql).toMatch(/revoke all on function public\.sla_first_response_pendencias\(timestamptz\) from public, anon/i);
  });

  it('indicador v2 conta cada conversa uma vez e a pendência vem da mesma lista de quem espera', () => {
    const v2 = bloco(sql, 'sla_first_response_metrics_v2');
    expect(v2).toMatch(/distinct on \(b\.contact_id\)/i);
    expect(v2).toMatch(/where b\.avaliada/i);
    expect(v2).toMatch(/order by b\.contact_id,\s*b\.first_response_at desc nulls last,\s*b\.id desc/i);
    expect(v2).toMatch(/from public\.sla_first_response_pendencias\(p_since\) p/i);
    expect(v2).toMatch(/union all/i);
    expect(v2).toMatch(/'pending', count\(\*\) filter \(where not avaliada\)/i);
    const pend = bloco(sql, 'sla_first_response_pendencias');
    expect(pend).toMatch(/distinct on \(s\.contact_id\)/i);
    expect(pend).toMatch(/s\.first_response_at is null/i);
  });
});

describe('E440 — resposta da RPC vira lista segura para a tela', () => {
  it('aceita bigint como texto, descarta linha sem id essencial e nunca devolve NaN', () => {
    const lista = mapConversasAguardando([
      { sla_id: 's1', contact_id: 'c1', contact_name: 'Ana', queue_id: 'q1', assigned_to: null, waiting_since: '2027-01-01T10:00:00Z', waiting_seconds: '185' },
      { sla_id: null, contact_id: 'c2', waiting_seconds: 10 },
      { sla_id: 's3', contact_id: 'c3', contact_name: null, queue_id: null, assigned_to: 'a1', waiting_since: null, waiting_seconds: 'abc' },
    ]);
    expect(lista).toHaveLength(2);
    expect(lista[0]).toMatchObject({ slaId: 's1', contactId: 'c1', contactName: 'Ana', queueId: 'q1', waitingSeconds: 185 });
    expect(lista[1]).toMatchObject({ slaId: 's3', contactName: null, waitingSeconds: 0 });
    expect(mapConversasAguardando(null)).toEqual([]);
  });
});