#!/usr/bin/env node
// Guarda de vigência do DASH-025: a última migration que define
// `public.dashboard_contact_counts` tem de manter `myActive` = só conversa aberta.
//
// Histórico do problema: 20261206235500 (DASH-013 x DASH-051) refez a função de uma
// base anterior ao DASH-025 e voltou `myActive` para `NOT IN ('resolved','archived')`.
// Quem redefinir a função de novo precisa partir do corpo vigente, não de uma cópia
// velha — este teste falha se o `myActive` da última definição não for `= 'open'`.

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

const DEFINE = /CREATE\s+(OR\s+REPLACE\s+)?FUNCTION\s+public\.dashboard_contact_counts\s*\(/i;

function ultimaDefinicao() {
  const arquivos = fs
    .readdirSync(dirMigrations)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const definem = arquivos.filter((f) =>
    DEFINE.test(semComentarios(fs.readFileSync(path.join(dirMigrations, f), 'utf8'))),
  );
  assert.ok(definem.length > 0, 'nenhuma migration define dashboard_contact_counts');
  const arquivo = definem[definem.length - 1];
  return { arquivo, sql: semComentarios(fs.readFileSync(path.join(dirMigrations, arquivo), 'utf8')) };
}

function trechoMyActive(sql) {
  const m = sql.match(/'myActive'\s*,\s*\(([\s\S]*?)\)\s*,\s*'queues'/);
  assert.ok(m, "bloco 'myActive' não encontrado no corpo da função");
  return m[1];
}

test('DASH-025: a última migration de dashboard_contact_counts mantém myActive = open', () => {
  const { arquivo, sql } = ultimaDefinicao();
  const trecho = trechoMyActive(sql);
  assert.match(trecho, /conversation_status\s*=\s*'open'/, `${arquivo}: myActive deve exigir conversation_status = 'open'`);
  assert.doesNotMatch(trecho, /NOT\s+IN/i, `${arquivo}: myActive não pode voltar a usar NOT IN`);
});

test('DASH-013/DASH-051 seguem preservados na última definição', () => {
  const { arquivo, sql } = ultimaDefinicao();
  assert.match(sql, /fila AS MATERIALIZED/, `${arquivo}: perdeu a CTE fila (DASH-013)`);
  assert.match(sql, /'pending',\s*\(SELECT count\(\*\) FROM fila\)/, `${arquivo}: pending deve sair da CTE fila`);
  assert.match(sql, /first_response_breached IS TRUE/, `${arquivo}: perdeu o denominador do slaRate (DASH-051)`);
  assert.match(sql, /SET search_path TO 'public'/, `${arquivo}: perdeu o search_path`);
});
