#!/usr/bin/env node
// Guarda de vigência: a última migration que define `public.handle_inbound_message_reopen`
// tem de manter o desvio da resposta de CSAT (nota 1..5 a convite 'sent' não reabre a
// conversa) e continuar chamando o núcleo de reabertura para o resto. Quem redefinir o
// gatilho de novo precisa partir do corpo vigente, não de uma cópia velha.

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

const DEFINE = /CREATE\s+(OR\s+REPLACE\s+)?FUNCTION\s+public\.handle_inbound_message_reopen\s*\(/i;

function ultimaDefinicao() {
  const arquivos = fs
    .readdirSync(dirMigrations)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const definem = arquivos.filter((f) =>
    DEFINE.test(semComentarios(fs.readFileSync(path.join(dirMigrations, f), 'utf8'))),
  );
  assert.ok(definem.length > 0, 'nenhuma migration define handle_inbound_message_reopen');
  const arquivo = definem[definem.length - 1];
  return { arquivo, sql: semComentarios(fs.readFileSync(path.join(dirMigrations, arquivo), 'utf8')) };
}

test('a última definição do gatilho de reabertura pula a resposta de CSAT', () => {
  const { arquivo, sql } = ultimaDefinicao();
  assert.match(sql, /\^\[1-5\]\$/, `${arquivo}: perdeu o filtro de nota 1..5`);
  assert.match(sql, /csat_surveys/, `${arquivo}: perdeu a consulta ao convite`);
  assert.match(sql, /survey\.status\s*=\s*'sent'/, `${arquivo}: o convite precisa estar 'sent'`);
  assert.match(sql, /survey\.rating\s+is\s+null/i, `${arquivo}: o convite não pode ter nota`);
  assert.match(sql, /interval\s+'72 hours'/i, `${arquivo}: perdeu a janela de 72 h`);
});

test('o resto das mensagens continua reabrindo pelo núcleo', () => {
  const { arquivo, sql } = ultimaDefinicao();
  assert.match(sql, /reopen_conversation_core\(\s*new\.contact_id/i, `${arquivo}: perdeu a chamada do núcleo`);
  assert.match(sql, /'resolved',\s*'archived'/, `${arquivo}: só resolved/archived reabrem`);
  assert.match(sql, /security definer/i, `${arquivo}: perdeu security definer`);
  assert.match(sql, /set search_path = public, pg_temp/i, `${arquivo}: perdeu o search_path`);
});

test('a janela e a regra de nota seguem a de fn_capture_csat_replies', () => {
  const captura = fs.readFileSync(
    path.join(dirMigrations, '20261015210626_csat_pipeline.sql'),
    'utf8',
  );
  assert.match(captura, /\^\[1-5\]\$/);
  assert.match(captura, /interval '72 hours'/);
});
