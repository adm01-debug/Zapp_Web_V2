#!/usr/bin/env node
// Guarda de vigência do DASH-022: a última migration que define cada RPC de SLA
// de 1ª resposta tem de resolver a autoria pelo evento de ATRIBUIÇÃO do momento.
//
// Histórico do problema: as RPCs filtravam event_type IN ('agent','transfer',
// 'queue_transfer','transfer_to_human'), mas o gatilho trg_log_assignment_change grava
// 'assign', 'unassign', 'transfer' e 'queue_transfer' (to_agent nulo nos dois últimos
// casos de fila/desatribuição). O 'assign' era ignorado e o crédito caía no dono atual.
// Quem redefinir a função de novo precisa partir do corpo vigente, não de uma cópia
// velha — este teste falha se a última definição perder os tipos de atribuição.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dirMigrations = path.join(raiz, 'supabase', 'migrations');

const semComentarios = (sql) =>
  sql
    .split('\n')
    .filter((linha) => !/^\s*--/.test(linha))
    .join('\n');

const FUNCOES = ['sla_first_response_by_actor', 'sla_first_response_metrics'];
const TIPOS_QUE_ATRIBUEM = ['assign', 'transfer', 'overload_reassign', 'absence_reassign', 'agent', 'transfer_to_human'];

function ultimaDefinicao(funcao) {
  const define = new RegExp(`CREATE\\s+(OR\\s+REPLACE\\s+)?FUNCTION\\s+public\\.${funcao}\\s*\\(`, 'i');
  const arquivos = fs
    .readdirSync(dirMigrations)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const definem = arquivos.filter((f) =>
    define.test(semComentarios(fs.readFileSync(path.join(dirMigrations, f), 'utf8'))),
  );
  assert.ok(definem.length > 0, `nenhuma migration define ${funcao}`);
  const arquivo = definem[definem.length - 1];
  return { arquivo, sql: semComentarios(fs.readFileSync(path.join(dirMigrations, arquivo), 'utf8')) };
}

// Subconsulta do agente do fato: a que filtra event_type incluindo 'assign'.
function subconsultaDoAgente(sql) {
  const m = sql.match(/event_type\s+in\s*\(([^)]*'assign'[^)]*)\)([\s\S]*?)limit\s+1/i);
  assert.ok(m, "subconsulta do agente (event_type IN (... 'assign' ...)) não encontrada");
  const tipos = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  return { tipos, resto: m[2] };
}

for (const funcao of FUNCOES) {
  test(`DASH-022: a última definição de ${funcao} atribui pelo evento 'assign' e afins`, () => {
    const { arquivo, sql } = ultimaDefinicao(funcao);
    const { tipos, resto } = subconsultaDoAgente(sql);
    for (const tipo of TIPOS_QUE_ATRIBUEM) {
      assert.ok(tipos.includes(tipo), `${arquivo}: o filtro de autoria perdeu o tipo '${tipo}'`);
    }
    // 'unassign' e 'queue_transfer' têm to_agent nulo: não podem zerar a autoria.
    assert.ok(!tipos.includes('unassign'), `${arquivo}: 'unassign' não pode entrar na autoria`);
    assert.ok(!tipos.includes('queue_transfer'), `${arquivo}: 'queue_transfer' não pode entrar na autoria`);
    assert.match(resto, /to_agent_id\s+is\s+not\s+null/i, `${arquivo}: a autoria precisa exigir to_agent_id IS NOT NULL`);
    assert.match(resto, /created_at\s*<=\s*coalesce\(\s*b\.first_response_at\s*,\s*now\(\)\s*\)/i, `${arquivo}: perdeu o corte no instante da 1ª resposta`);
    assert.match(sql, /coalesce\(\s*agent_no_fato\s*,\s*current_agent\s*\)|\)\s*,\s*b\.current_agent\s*\)/i, `${arquivo}: perdeu a queda para o dono atual`);
  });
}

test('DASH-022: sla_first_response_by_actor mantém segurança, search_path e a violação avaliada', () => {
  const { arquivo, sql } = ultimaDefinicao('sla_first_response_by_actor');
  assert.match(sql, /security\s+invoker/i, `${arquivo}: perdeu SECURITY INVOKER`);
  assert.match(sql, /set search_path to 'public', 'pg_temp'/i, `${arquivo}: perdeu o search_path`);
  assert.match(sql, /\(\s*b\.breached\s+or\s+b\.first_response_at\s+is\s+not\s+null\s*\)\s+as\s+avaliado/i, `${arquivo}: perdeu a violação sem carimbo como avaliada`);
});
