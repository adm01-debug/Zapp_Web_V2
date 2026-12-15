// Porta external-send-message: cadastro de sistemas, chaves, espelho do DP e repeticao.
//
// Como rodar (a partir da raiz do repo):
//   node --test scripts/db-audit/external-send-porta.test.mjs
//
// Sobe um Postgres descartavel com o esquema que esta em producao (20261214120000,
// mais dados parecidos com os de la) e aplica DUAS vezes a migration nova. Prova:
//   A. nenhuma linha some e as linhas antigas continuam validas;
//   B. sistema novo entra por INSERT; sistema fora do cadastro e recusado;
//   C. ninguem apaga sistema, chave, colaborador, grupo ou registro pela API;
//   D. chave: so hash, uma por sistema, apagar o sistema e recusado;
//   E. espelho do DP grava por dp_colaborador_id ao lado da linha antiga;
//   F. request_id igual em dois sistemas nao se confunde;
//   G. duas retentativas simultaneas: so uma reabre a tentativa.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';

import { resolverExecutavel } from '../lib/seguranca-processo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations');
const DOCKER = resolverExecutavel('docker');
const CONTAINER = `zapp-v2-external-send-${process.pid}`;
const IMAGE = process.env.POSTGRES_TEST_IMAGE || 'postgres:17-alpine';
const ADMIN = '22222222-2222-4222-8222-222222222222';
const COMUM = '33333333-3333-4333-8333-333333333333';

const migration = (nome) => readFileSync(join(MIGRATIONS_DIR, nome), 'utf8');
const BASE_SQL = migration('20261214120000_external_send_message.sql');
const NOVA_SQL = migration('20261214121000_external_send_cadastro_e_chaves.sql');

function docker(args, opts = {}) {
  return spawnSync(DOCKER, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, ...opts });
}

const PSQL = ['exec', '-i', CONTAINER, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'];

function sessao(sql, { role = null, usuario = null } = {}) {
  return [
    usuario ? `SELECT set_config('request.jwt.claim.sub', '${usuario}', false) \\g /dev/null` : '',
    role ? `SET ROLE ${role};` : '',
    sql,
  ].join('\n');
}

function ok(sql, opts) {
  const r = docker(PSQL, { input: sessao(sql, opts) });
  assert.equal(r.status, 0, `psql falhou: ${r.stderr || r.stdout}`);
  return r.stdout.trim();
}

function erro(sql, opts) {
  const r = docker(PSQL, { input: sessao(sql, opts) });
  assert.notEqual(r.status, 0, `esperava erro, veio sucesso: ${r.stdout}`);
  return String(r.stderr);
}

function emParalelo(sql) {
  return new Promise((resolve, reject) => {
    const p = spawn(DOCKER, PSQL);
    let saida = '';
    let falha = '';
    p.stdout.on('data', (d) => { saida += d; });
    p.stderr.on('data', (d) => { falha += d; });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(saida.trim()) : reject(new Error(falha))));
    p.stdin.end(sql);
  });
}

const hash = (letra) => letra.repeat(64);

// Privilegio padrao igual ao de producao: tabela nova nasce com arwd para authenticated.
const PRE_SQL = `
DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
CREATE SCHEMA IF NOT EXISTS auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT _user_id = '${ADMIN}'::uuid $$;
`;

// Mesmo formato do que existe la: e-mail repetido entre sistemas e sem id do DP.
const DADOS_SQL = `
INSERT INTO public.external_collaborators (project, email, full_name) VALUES
  ('promo_gifts', 'a@example.com', 'A'),
  ('promo_champions', 'a@example.com', 'A'),
  ('promo_champions', 'b@example.com', 'B');
INSERT INTO public.external_groups (project, group_key, display_name, wa_jid)
  VALUES ('promo_supply', 'TESTE', 'Grupo de teste', '1@g.us');
INSERT INTO public.external_message_log (request_id, project, audience, recipient_ref, status) VALUES
  ('r1', 'promo_supply', 'collaborator', 'a@example.com', 'sent'),
  ('r2', 'promo_gifts', 'collaborator', 'a@example.com', 'failed');
`;

const CONTAGEM = `SELECT
  (SELECT count(*) FROM public.external_collaborators) || '|' ||
  (SELECT count(*) FROM public.external_groups) || '|' ||
  (SELECT count(*) FROM public.external_message_log);`;

before(async () => {
  const r = docker(['run', '-d', '--rm', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=pw', IMAGE]);
  assert.equal(r.status, 0, `docker run falhou: ${r.stderr}`);
  let pronto = false;
  for (let i = 0; i < 60 && !pronto; i += 1) {
    // -h 127.0.0.1: so o servidor definitivo escuta TCP, o do initdb nao.
    pronto = docker(['exec', CONTAINER, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']).status === 0;
    if (!pronto) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(pronto, 'postgres descartavel nao ficou pronto');
  ok(PRE_SQL);
  ok(BASE_SQL);
  ok(DADOS_SQL);
  ok(NOVA_SQL);
});

after(() => {
  docker(['rm', '-f', '-v', CONTAINER]);
});

test('A. a migration reaplica sem perder linha nem desfazer ajuste do cadastro', () => {
  ok("UPDATE public.external_projects SET ativo = false, nome = 'ajustado' WHERE slug = 'fator_x';");
  ok(NOVA_SQL);
  assert.equal(ok(CONTAGEM), '3|1|2');
  assert.equal(ok("SELECT ativo || '|' || nome FROM public.external_projects WHERE slug = 'fator_x';"), 'false|ajustado');
  assert.equal(
    ok("SELECT count(*) FROM public.external_collaborators WHERE source = 'cadastro_manual' AND synced_at IS NULL;"),
    '3',
  );
});

test('B. sistema novo entra por INSERT e sistema fora do cadastro e recusado', () => {
  const grupo = (slug) => `INSERT INTO public.external_groups (project, group_key, display_name, wa_jid)
    VALUES ('${slug}', 'g', 'G', '2@g.us');`;
  assert.match(erro(grupo('sistema_novo')), /external_groups_project_fk/);
  ok("INSERT INTO public.external_projects (slug, nome) VALUES ('sistema_novo', 'Novo');", { role: 'service_role' });
  ok(grupo('sistema_novo'), { role: 'service_role' });
  ok(grupo('task_gifts'), { role: 'service_role' });
});

test('C. usuario comum nao ve nada; admin le, so altera grupo e rota, e nao apaga', () => {
  const tabelas = ['external_projects', 'external_collaborators', 'external_groups', 'external_message_log'];
  for (const t of tabelas) {
    assert.equal(ok(`SELECT count(*) FROM public.${t};`, { role: 'authenticated', usuario: COMUM }), '0', t);
    assert.notEqual(ok(`SELECT count(*) FROM public.${t};`, { role: 'authenticated', usuario: ADMIN }), '0', t);
  }
  for (const t of [...tabelas, 'external_project_keys', 'external_channel_routing']) {
    assert.match(erro(`DELETE FROM public.${t};`, { role: 'authenticated', usuario: ADMIN }), /permission denied/, t);
    assert.match(erro(`SELECT count(*) FROM public.${t};`, { role: 'anon' }), /permission denied/, t);
  }
  ok("UPDATE public.external_groups SET active = false WHERE group_key = 'TESTE';", { role: 'authenticated', usuario: ADMIN });
  assert.equal(ok("SELECT active FROM public.external_groups WHERE group_key = 'TESTE';"), 'f');
  for (const sql of [
    "UPDATE public.external_projects SET ativo = true;",
    "UPDATE public.external_collaborators SET full_name = 'x';",
    "UPDATE public.external_message_log SET status = 'sent';",
    `INSERT INTO public.external_project_keys (project, api_key_hash) VALUES ('singu', '${hash('a')}');`,
  ]) assert.match(erro(sql, { role: 'authenticated', usuario: ADMIN }), /permission denied/, sql);
});

test('D. chave guarda so hash, e desligada sem apagar, e prende o sistema', () => {
  const srv = { role: 'service_role' };
  assert.match(
    erro("INSERT INTO public.external_project_keys (project, api_key_hash) VALUES ('singu', 'chave-em-claro');", srv),
    /api_key_hash_check/,
  );
  ok(`INSERT INTO public.external_project_keys (project, api_key_hash) VALUES ('singu', '${hash('a')}');`, srv);
  assert.match(
    erro(`INSERT INTO public.external_project_keys (project, api_key_hash) VALUES ('loggi_flow', '${hash('a')}');`, srv),
    /external_project_keys_hash_key/,
  );
  ok("UPDATE public.external_project_keys SET active = false WHERE project = 'singu';", srv);
  assert.equal(ok("SELECT project || '|' || active FROM public.external_project_keys;", { role: 'authenticated', usuario: ADMIN }), 'singu|false');
  assert.match(erro('SELECT api_key_hash FROM public.external_project_keys;', { role: 'authenticated', usuario: ADMIN }), /permission denied/);
  assert.match(erro("DELETE FROM public.external_project_keys;", srv), /permission denied/);
  // Nem o dono do banco apaga um sistema que tem chave ou historico.
  assert.match(erro("DELETE FROM public.external_projects WHERE slug = 'singu';"), /external_project_keys_project_fkey/);
  assert.match(erro("DELETE FROM public.external_projects WHERE slug = 'promo_gifts';"), /_project_fk/);
});

test('E. o espelho do DP entra por id, atualiza a mesma linha e convive com a antiga', () => {
  const espelho = (email, ativo) => `INSERT INTO public.external_collaborators
      (dp_colaborador_id, email, active, source, synced_at)
    VALUES ('dp-1', '${email}', ${ativo}, 'departamento_pessoal', now())
    ON CONFLICT (dp_colaborador_id) DO UPDATE
      SET email = excluded.email, active = excluded.active, synced_at = excluded.synced_at;`;
  ok(espelho('a@example.com', true), { role: 'service_role' });
  ok(espelho('a2@example.com', false), { role: 'service_role' });
  assert.equal(ok("SELECT email || '|' || active FROM public.external_collaborators WHERE dp_colaborador_id = 'dp-1';"), 'a2@example.com|false');
  assert.equal(ok("SELECT count(*) FROM public.external_collaborators WHERE email = 'a@example.com';"), '2');
  assert.match(erro("INSERT INTO public.external_collaborators (email) VALUES ('c@example.com');"), /external_collaborators_origem_chk/);
  // Contrato que a funcao publicada hoje usa: upsert por (project, email).
  ok(`INSERT INTO public.external_collaborators (project, email) VALUES ('promo_gifts', 'a@example.com')
      ON CONFLICT (project, email) DO UPDATE SET updated_at = now();`, { role: 'service_role' });
});

test('F. o mesmo request_id em dois sistemas nao se confunde; no mesmo sistema repete', () => {
  const tentativa = (projeto) => `INSERT INTO public.external_message_log
      (request_id, project, audience, recipient_ref, status)
    VALUES ('igual', '${projeto}', 'collaborator', 'a@example.com', 'sending');`;
  ok(tentativa('promo_gifts'), { role: 'service_role' });
  ok(tentativa('promo_supply'), { role: 'service_role' });
  assert.match(erro(tentativa('promo_gifts'), { role: 'service_role' }), /external_message_log_project_request_recipient_key/);
});

test('G. retentativas simultaneas: so uma reabre, com falha e com tentativa presa', async () => {
  for (const status of ['failed', 'sending']) {
    const req = `corrida-${status}`;
    ok(`INSERT INTO public.external_message_log
          (request_id, project, audience, recipient_ref, status, claimed_at)
        VALUES ('${req}', 'promo_gifts', 'collaborator', 'a@example.com', '${status}', '2026-12-15T10:00:00.123456Z');`);
    // Mesmo UPDATE condicional da funcao; o pg_sleep segura o lock para as oito se cruzarem.
    const reabrir = `BEGIN; SET ROLE service_role;
      WITH r AS (
        UPDATE public.external_message_log SET status = 'sending', claimed_at = clock_timestamp()
        WHERE request_id = '${req}' AND status = '${status}' AND claimed_at = '2026-12-15T10:00:00.123456+00:00'
        RETURNING id
      ) SELECT count(*) FROM r;
      SELECT pg_sleep(0.3) \\g /dev/null
      COMMIT;`;
    const ganhadores = await Promise.all(Array.from({ length: 8 }, () => emParalelo(reabrir)));
    assert.deepEqual(ganhadores.toSorted(), ['0', '0', '0', '0', '0', '0', '0', '1'], status);
  }
});
