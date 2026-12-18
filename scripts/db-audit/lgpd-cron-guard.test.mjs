// LGPD-1 — a guarda de public.lgpd_purge_por_prazo recusava o proprio pg_cron.
//
// Medido no banco oficial (tnnnlkbymytvtqngbbqh) em 06/12/2026: os tres jobs de retencao
// criados pela 20261128190000 tinham 1 execucao cada em cron.job_run_details e ZERO sucesso,
// todas com `ERROR: service_role_required` levantado na linha 12 da propria funcao. Causa:
// `auth.role()` le o claim do JWT da requisicao HTTP; o pg_cron abre conexao local como
// `postgres`, sem JWT, entao `COALESCE(auth.role(), '')` virava '' e a funcao recusava o unico
// chamador que a migration configurou para ela.
//
// Roteiro no MESMO PostgreSQL descartavel, sempre com os ARQUIVOS REAIS do repositorio:
//   BLOCO A — 20261128190000 aplicada: os tres jobs do pg_cron ficam registrados chamando
//             `SELECT public.lgpd_purge_por_prazo(n)` e essa chamada, feita como o cron faz
//             (conexao local, session_user postgres, sem JWT), estoura 42501
//             `service_role_required`. O caminho service_role funciona — ou seja, o corpo
//             estava certo e so a guarda estava errada.
//   BLOCO B — 20261204160000 aplicada: a MESMA chamada do cron passa, expurga a mensagem
//             vencida, preserva a recente, o caminho service_role continua valendo e a ACL
//             nao se mexe (anon/authenticated seguem sem EXECUTE; assinatura, SECURITY
//             DEFINER e search_path identicos).
//   BLOCO C — corpo da 20261128190000 reaplicado (rollback): a guarda volta a recusar o cron,
//             provando que o verde do BLOCO B vem da correcao e nao do ambiente.
//   BLOCO D — 20261204190000 aplicada (decisao do dono 06/12: historico para sempre): os 3
//             jobs saem do pg_cron, outro job `lgpd-*` fica, prazos vao a 36500 e a funcao
//             (preservada) nao expurga mais nada.
//
// Roda com `node --test scripts/db-audit/lgpd-cron-guard.test.mjs`
// (o db-guard.yml ja cobre `node --test scripts/db-audit/*.test.mjs`).
// Sem docker o teste FALHA com mensagem clara — nunca sai pulado com codigo 0.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { resolverExecutavel } from '../lib/seguranca-processo.mjs';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const MIGRATION_HELPER = join(ROOT, 'supabase/migrations/20260930090000_harden_status_and_wa_tag_rpc_authorization.sql');
const MIGRATION_DEFEITO = join(ROOT, 'supabase/migrations/20261128190000_lgpd1_expurgo_por_prazo.sql');
const MIGRATION_FIX = join(ROOT, 'supabase/migrations/20261204160000_lgpd1_guarda_aceita_cron.sql');
const MIGRATION_DESLIGA = join(ROOT, 'supabase/migrations/20261204190000_lgpd1_desliga_expurgo_730.sql');
const CONTAINER = `zapp-v2-lgpd-cron-guard-${process.pid}`;
const IMAGE = process.env.ZAPP_DB_AUDIT_POSTGRES_IMAGE || 'postgres:17-alpine';
const DOCKER = resolverExecutavel('docker');
const PSQL = ['exec', CONTAINER, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'];

const CONTATO_VELHO = 'aaaaaaaa-0000-0000-0000-000000000001';
const MSG_VENCIDA = 'bbbbbbbb-0000-0000-0000-000000000001';
const MSG_RECENTE = 'bbbbbbbb-0000-0000-0000-000000000002';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function docker(args, opts = {}) {
  return execFileSync(DOCKER, args, { encoding: 'utf8', ...opts });
}

function psql(sql) {
  return docker([...PSQL, '-c', sql]);
}

function psqlSql(sql) {
  return execFileSync(DOCKER, [...PSQL.slice(0, 1), '-i', ...PSQL.slice(1)], { input: sql, encoding: 'utf8' });
}

function psqlFile(file) {
  return psqlSql(readFileSync(file, 'utf8'));
}

function psqlLast(sql) {
  const out = psql(sql).trim().split('\n');
  return out[out.length - 1];
}

function pass(label) {
  console.log(`[PASS] ${label}`);
}

function fail(label, detalhe = '') {
  console.error(`[FAIL] ${label}${detalhe ? ` — ${detalhe}` : ''}`);
  assert.fail(`${label}${detalhe ? ` — ${detalhe}` : ''}`);
}

function expectValue(label, expected, sql) {
  const actual = psqlLast(sql);
  if (actual !== expected) fail(label, `esperado '${expected}', obtido '${actual}'`);
  pass(label);
}

function expectError(label, needle, sql) {
  const r = spawnSync(DOCKER, [...PSQL, '-c', '\\set VERBOSITY verbose', '-c', sql], { encoding: 'utf8' });
  const saida = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (r.status === 0) fail(label, `deveria falhar, mas passou: ${saida}`);
  if (!saida.includes(needle)) fail(label, `esperava '${needle}' no erro: ${saida}`);
  pass(label);
}

/**
 * Extrai VERBATIM um bloco `CREATE OR REPLACE FUNCTION <nome>...$...$;` de uma migration real.
 * Usado para montar o helper de autorizacao sem arrastar o resto daquela migration, e para o
 * rollback do BLOCO C (reaplicar o corpo com a guarda antiga, do arquivo original).
 */
function extrairFuncao(file, nome) {
  const texto = readFileSync(file, 'utf8');
  const inicio = texto.indexOf(`CREATE OR REPLACE FUNCTION ${nome}`);
  assert.notEqual(inicio, -1, `funcao ${nome} nao encontrada em ${file}`);
  const corpo = texto.slice(inicio);
  const delim = corpo.match(/AS (\$[A-Za-z_]*\$)/);
  assert.ok(delim, `delimitador de corpo nao encontrado para ${nome} em ${file}`);
  const abre = corpo.indexOf(delim[1]) + delim[1].length;
  const fecha = corpo.indexOf(delim[1], abre);
  assert.notEqual(fecha, -1, `fechamento do corpo nao encontrado para ${nome} em ${file}`);
  const fim = corpo.indexOf(';', fecha + delim[1].length);
  return `${corpo.slice(0, fim + 1)}\n`;
}

/** Chamada exatamente como o pg_cron faz: conexao local, session_user postgres, SEM JWT. */
const CHAMADA_DO_CRON = `RESET ALL; SELECT public.lgpd_purge_por_prazo(500)`;

/** Chamada pela API com service_role (o caminho que a 20261128190000 previa). */
const CHAMADA_SERVICE_ROLE = `SET request.jwt.claims = '{"role":"service_role"}'; SELECT public.lgpd_purge_por_prazo(500)`;

/**
 * Superficie minima e fiel: papeis da API, `auth.role()`/`auth.uid()` com a mesma leitura de
 * GUC do Supabase, stub de pg_cron (para a 20261128190000 registrar os jobs e o teste poder
 * afirmar QUAL comando ficou agendado) e as tabelas que o corpo da funcao toca. As colunas
 * `anonymized_at` NAO entram aqui: quem as cria e a propria migration sob teste.
 */
const PRE_SQL = `
-- Idempotente: o pre.sql roda no cluster compartilhado do docker-shim, onde
-- um contrato anterior ja pode ter criado as roles.
DO $pre$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $pre$;
DO $pre$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $pre$;
DO $pre$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $pre$;

CREATE SCHEMA auth;

CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $fn$
  SELECT coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
  )::text;
$fn$;

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $fn$
  SELECT nullif(
    coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
    ), ''
  )::uuid;
$fn$;

-- Stub de pg_cron: so o suficiente para a migration registrar os jobs e o teste conferir o
-- comando agendado (a extensao real nao existe num Postgres descartavel).
CREATE SCHEMA cron;
CREATE TABLE cron.job (
  jobid bigserial PRIMARY KEY,
  jobname text UNIQUE,
  schedule text NOT NULL,
  command text NOT NULL,
  username text NOT NULL DEFAULT current_user
);
CREATE FUNCTION cron.schedule(p_name text, p_schedule text, p_command text) RETURNS bigint
LANGUAGE sql AS $fn$
  INSERT INTO cron.job (jobname, schedule, command) VALUES (p_name, p_schedule, p_command)
  RETURNING jobid;
$fn$;
CREATE FUNCTION cron.unschedule(p_jobid bigint) RETURNS boolean LANGUAGE sql AS $fn$
  DELETE FROM cron.job WHERE jobid = p_jobid RETURNING true;
$fn$;

CREATE TABLE public.contacts (
  id uuid PRIMARY KEY,
  name text,
  phone text,
  email text,
  avatar_url text,
  notes text,
  tags text[] NOT NULL DEFAULT '{}',
  lead_origin text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.messages (
  id uuid PRIMARY KEY,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '',
  media_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.contact_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.talkx_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Contato antigo com uma mensagem vencida (3 anos) e uma recente: o expurgo tem de pegar a
-- primeira e nao tocar na segunda.
INSERT INTO public.contacts (id, name, phone, email, created_at)
VALUES ('${CONTATO_VELHO}', 'Cliente Antigo', '5511999990000', 'antigo@exemplo.com', now() - interval '1200 days');

INSERT INTO public.messages (id, contact_id, content, created_at)
VALUES ('${MSG_VENCIDA}', '${CONTATO_VELHO}', 'dado pessoal de 3 anos atras', now() - interval '1100 days'),
       ('${MSG_RECENTE}', '${CONTATO_VELHO}', 'mensagem de ontem', now() - interval '1 day');
`;

test('LGPD-1: a guarda do expurgo por prazo aceita o pg_cron (Postgres descartavel)', { timeout: 300000 }, async () => {
  // Sem docker o ensaio FALHA — prova ausente nao pode sair como sucesso.
  const info = spawnSync(DOCKER, ['info'], { encoding: 'utf8' });
  assert.equal(info.status, 0, `docker indisponivel — o ensaio nao pode ser pulado: ${info.stderr ?? ''}`);

  const tmp = mkdtempSync(join(tmpdir(), 'lgpd-cron-guard-'));
  try {
    docker(['run', '--rm', '-d', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=test_only', IMAGE]);
    let pronto = 0;
    for (let i = 0; i < 90 && pronto < 2; i += 1) {
      const r = spawnSync(DOCKER, [...PSQL, '-c', 'SELECT 1'], { encoding: 'utf8' });
      pronto = r.status === 0 ? pronto + 1 : 0;
      if (pronto < 2) await sleep(1000);
    }
    assert.ok(pronto >= 2, 'PostgreSQL descartavel nao ficou pronto de forma estavel');

    const pre = join(tmp, 'pre.sql');
    writeFileSync(pre, PRE_SQL);
    psqlFile(pre);

    // Helper de autorizacao VERBATIM da migration que o definiu.
    psqlSql(extrairFuncao(MIGRATION_HELPER, 'public.is_privileged_contact_caller()'));
    expectValue(
      'helper real montado: conexao local do cron e privilegiada',
      't',
      'RESET ALL; SELECT public.is_privileged_contact_caller()',
    );

    // ─── BLOCO A: o defeito existe no arquivo real ──────────────────────────
    console.log('── BLOCO A: 20261128190000 (guarda COALESCE(auth.role(), "")) ──');
    psqlFile(MIGRATION_DEFEITO);
    pass('20261128190000 aplicada (funcao + colunas + settings + 3 jobs)');

    expectValue(
      'A: a migration agenda 3 jobs chamando a propria funcao',
      '3',
      `SELECT count(*) FROM cron.job WHERE command LIKE '%public.lgpd_purge_por_prazo(%'`,
    );
    expectValue(
      'A: os 3 jobs rodam como conexao local (username postgres)',
      '3',
      `SELECT count(*) FROM cron.job WHERE username = 'postgres' AND command LIKE '%lgpd_purge_por_prazo%'`,
    );
    expectValue('A: prazo padrao gravado em settings', '730', `SELECT value #>> '{}' FROM public.talkx_settings WHERE key='retention_days_contacts'`);

    // O defeito: a chamada do cron e recusada pela propria funcao.
    expectError('A: DEFEITO — a chamada do pg_cron estoura service_role_required', 'service_role_required', CHAMADA_DO_CRON);
    expectError('A: DEFEITO — e o SQLSTATE e 42501', '42501', CHAMADA_DO_CRON);

    // ...e o corpo estava certo: pela API com service_role a funcao roda.
    expectValue(
      'A: controle — pelo caminho service_role a funcao responde',
      '730',
      `${CHAMADA_SERVICE_ROLE} ->> 'retention_days_contacts'`,
    );
    expectValue(
      'A: controle — e o expurgo pegou a mensagem vencida',
      '1',
      `SELECT count(*) FROM public.messages WHERE id='${MSG_VENCIDA}' AND anonymized_at IS NOT NULL`,
    );

    // Volta ao estado de entrada para o BLOCO B medir o mesmo expurgo.
    psql(`UPDATE public.messages SET content='dado pessoal de 3 anos atras', media_url=NULL, anonymized_at=NULL WHERE id='${MSG_VENCIDA}'`);

    // ─── BLOCO B: a correcao ────────────────────────────────────────────────
    console.log('── BLOCO B: 20261204160000 (guarda is_privileged_contact_caller) ──');
    psqlFile(MIGRATION_FIX);
    pass('20261204160000 aplicada');

    expectValue(
      'B: a chamada do pg_cron passa e devolve o relatorio',
      '730',
      `${CHAMADA_DO_CRON} ->> 'retention_days_messages'`,
    );
    expectValue(
      'B: o expurgo do cron esvaziou a mensagem vencida',
      '[mensagem expurgada por prazo de retencao]',
      `SELECT content FROM public.messages WHERE id='${MSG_VENCIDA}'`,
    );
    expectValue(
      'B: a mensagem recente ficou intacta',
      'mensagem de ontem',
      `SELECT content FROM public.messages WHERE id='${MSG_RECENTE}'`,
    );
    expectValue(
      'B: o caminho service_role continua valendo',
      '730',
      `${CHAMADA_SERVICE_ROLE} ->> 'retention_days_contacts'`,
    );
    expectError(
      'B: limite fora de 1..50000 continua estourando',
      'invalid_lgpd_purge_limit',
      'RESET ALL; SELECT public.lgpd_purge_por_prazo(0)',
    );

    // ACL e contrato nao se mexeram.
    expectValue(
      'B: anon segue sem EXECUTE',
      'f',
      `SELECT has_function_privilege('anon', 'public.lgpd_purge_por_prazo(integer)', 'EXECUTE')`,
    );
    expectValue(
      'B: authenticated segue sem EXECUTE',
      'f',
      `SELECT has_function_privilege('authenticated', 'public.lgpd_purge_por_prazo(integer)', 'EXECUTE')`,
    );
    expectValue(
      'B: service_role mantem EXECUTE',
      't',
      `SELECT has_function_privilege('service_role', 'public.lgpd_purge_por_prazo(integer)', 'EXECUTE')`,
    );
    expectValue(
      'B: assinatura, SECURITY DEFINER e search_path intactos',
      'p_limit integer|jsonb|true|{"search_path=public, pg_temp"}',
      `SELECT pg_get_function_identity_arguments(p.oid) || '|' || pg_get_function_result(p.oid) || '|' || p.prosecdef || '|' || coalesce(p.proconfig::text,'') FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='lgpd_purge_por_prazo'`,
    );
    expectValue(
      'B: o comentario deixou de dizer "So service_role"',
      'f',
      `SELECT obj_description(p.oid,'pg_proc') LIKE '%So service_role%' FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='lgpd_purge_por_prazo'`,
    );

    // ─── BLOCO C: rollback devolve o defeito ────────────────────────────────
    console.log('── BLOCO C: rollback (corpo da 20261128190000 reaplicado) ──');
    psqlSql(extrairFuncao(MIGRATION_DEFEITO, 'public.lgpd_purge_por_prazo(p_limit integer DEFAULT 500)'));
    expectError('C: com a guarda antiga de volta, o cron e recusado outra vez', 'service_role_required', CHAMADA_DO_CRON);
    expectValue(
      'C: e o caminho service_role continua intacto apos o rollback',
      '730',
      `${CHAMADA_SERVICE_ROLE} ->> 'retention_days_contacts'`,
    );

    // ─── BLOCO D: decisao do dono 06/12 — expurgo desligado ─────────────────
    console.log('── BLOCO D: 20261204190000 (expurgo de 730 dias desligado) ──');
    psql(`UPDATE public.messages SET content='dado pessoal de 3 anos atras', media_url=NULL, anonymized_at=NULL WHERE id='${MSG_VENCIDA}'`);
    psql(`SELECT cron.schedule('lgpd-purge-talkx-dados', '17 3 * * *', 'SELECT 1')`);
    psqlFile(MIGRATION_DESLIGA);
    psqlFile(MIGRATION_DESLIGA);
    pass('20261204190000 aplicada duas vezes (idempotente)');
    expectValue(
      'D: os 3 jobs do expurgo sairam do pg_cron',
      '0',
      `SELECT count(*) FROM cron.job WHERE jobname IN ('lgpd-purge-mensagens','lgpd-anonimiza-contatos','lgpd-purge-logs-90d')`,
    );
    expectValue('D: outro job lgpd-* nao foi tocado', '1', `SELECT count(*) FROM cron.job WHERE jobname='lgpd-purge-talkx-dados'`);
    expectValue(
      'D: prazos em 36500 (para sempre)',
      '36500|36500',
      `SELECT string_agg(value #>> '{}', '|' ORDER BY key) FROM public.talkx_settings WHERE key IN ('retention_days_contacts','retention_days_messages')`,
    );
    expectValue('D: chamada manual fica inerte', '0', `${CHAMADA_SERVICE_ROLE} ->> 'messages_anonymized'`);
    expectValue(
      'D: a mensagem de 3 anos ficou intacta',
      'dado pessoal de 3 anos atras',
      `SELECT content FROM public.messages WHERE id='${MSG_VENCIDA}'`,
    );
    expectValue(
      'D: a funcao foi preservada (nao houve DROP)',
      '1',
      `SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='lgpd_purge_por_prazo'`,
    );
  } finally {
    spawnSync(DOCKER, ['rm', '-f', '-v', CONTAINER], { encoding: 'utf8' });
    rmSync(tmp, { recursive: true, force: true });
  }
});
