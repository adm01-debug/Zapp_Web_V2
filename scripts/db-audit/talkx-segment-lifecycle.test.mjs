// X101 — ciclo de vida do segmento do Talk X (rascunho -> publicado -> arquivado).
//
// Como rodar (a partir da raiz do repo):
//   node --test scripts/db-audit/talkx-segment-lifecycle.test.mjs
//
// Sobe um Postgres descartavel e prova, com SQL executado como `authenticated`:
//   A. a RPC de rascunho cria o segmento como draft e NAO altera as regras publicadas;
//   B. conflito de revisao, autorizacao e regra invalida sao recusados com codigo;
//   C. publicar promove o rascunho, sobe a revisao, conta o publico e grava a versao;
//   D. descartar rascunho remove o que nunca foi publicado e limpa o resto;
//   E. arquivar e barrado pela guarda de uso REAL (trigger talkx_segment_block_in_use)
//      quando o segmento esta em campanha scheduled/sending/paused, e restaurar volta;
//   F. anon nao executa nenhuma das RPCs.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';

import { resolverExecutavel } from '../lib/seguranca-processo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations');
const DOCKER = resolverExecutavel('docker');
const CONTAINER = `zapp-v2-talkx-segment-life-${process.pid}`;
const IMAGE = process.env.TALKX_SEGMENT_LIFECYCLE_TEST_POSTGRES_IMAGE || 'postgres:17-alpine';

const novas = readdirSync(MIGRATIONS_DIR).filter((f) => /_x101_ciclo_vida_segmento\.sql$/.test(f));
assert.equal(
  novas.length, 1,
  `esperada exatamente 1 migration *_x101_ciclo_vida_segmento.sql, achei: ${novas.join(', ') || 'nenhuma'}`,
);
const novaSql = readFileSync(join(MIGRATIONS_DIR, novas[0]), 'utf8');

// A guarda de uso e a da fatia de estrutura (20261009054459): extraio o corpo real
// para a prova valer sobre o gatilho que roda em producao, nao sobre um stub.
const LIFECYCLE = '20261009054459_talkx_segments_lifecycle.sql';
const lifecycleSql = readFileSync(join(MIGRATIONS_DIR, LIFECYCLE), 'utf8');
const inicioGuarda = lifecycleSql.indexOf('create or replace function public.talkx_segment_block_in_use()');
const fimGuarda = lifecycleSql.indexOf('$$;', inicioGuarda);
assert.ok(inicioGuarda > 0 && fimGuarda > inicioGuarda, `nao consegui extrair talkx_segment_block_in_use de ${LIFECYCLE}`);
const guardaSql = lifecycleSql.slice(inicioGuarda, fimGuarda + '$$;'.length);
const inicioTrigger = lifecycleSql.indexOf('create trigger talkx_segments_usage_guard');
const fimTrigger = lifecycleSql.indexOf(';', lifecycleSql.indexOf('execute function public.talkx_segment_block_in_use()', inicioTrigger));
assert.ok(inicioTrigger > 0 && fimTrigger > inicioTrigger, `nao consegui extrair o trigger da guarda de ${LIFECYCLE}`);
const triggerSql = lifecycleSql.slice(inicioTrigger, fimTrigger + 1);

function docker(args, opts = {}) {
  return spawnSync(DOCKER, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, ...opts });
}

function psql(sql, { comoUsuario = null } = {}) {
  const cabecalho = comoUsuario
    ? `SET ROLE authenticated;\nSELECT set_config('request.jwt.claim.sub', '${comoUsuario}', false);\n`
    : '';
  return docker(
    ['exec', '-i', CONTAINER, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
    { input: cabecalho + sql },
  );
}

function psqlOk(sql, opts) {
  const r = psql(sql, opts);
  assert.equal(r.status, 0, `psql falhou: ${r.stderr || r.stdout}`);
  const linhas = r.stdout.trim().split('\n').filter((l) => l.startsWith('{'));
  return (linhas.pop() ?? r.stdout.trim().split('\n').pop() ?? '').trim();
}

function dormir(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

const DONO = '11111111-1111-4111-8111-111111111111';       // user_id do dono
const OUTRO = '22222222-2222-4222-8222-222222222222';      // user_id de outro agente
const ADMIN = '33333333-3333-4333-8333-333333333333';      // user_id do supervisor
const PERFIL_DONO = '9a000000-0000-4000-8000-000000000001';
const PERFIL_OUTRO = '9a000000-0000-4000-8000-000000000002';
const PERFIL_ADMIN = '9a000000-0000-4000-8000-000000000003';
const SEGMENTO = 'aa000000-0000-4000-8000-000000000001';
const CAMPANHA = 'bb000000-0000-4000-8000-000000000001';
const REGRAS_VALIDAS = JSON.stringify({ groups: [{ match: 'all', rules: [] }] });
const REGRAS_RASCUNHO = JSON.stringify({ groups: [{ match: 'any', rules: [{ field: 'tag', op: 'eq', value: 'acme' }] }] });

const PRE_SQL = `
-- Roles sao do CLUSTER, nao do banco isolado do shim: quando todos rodam no mesmo step os
-- arquivos rodam em paralelo e outro teste pode ter criado o mesmo role.
DO \$\$ BEGIN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, name text);
CREATE TABLE public.test_admins (user_id uuid PRIMARY KEY);
CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(p_uid uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM public.test_admins a WHERE a.user_id = p_uid) $$;

CREATE TABLE public.talkx_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  origin text NOT NULL DEFAULT 'zapp',
  status text NOT NULL DEFAULT 'active',
  is_favorite boolean NOT NULL DEFAULT false,
  rules jsonb NOT NULL DEFAULT '{"groups":[]}'::jsonb,
  estimated_count integer NOT NULL DEFAULT 0,
  last_used_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  tags text[] NOT NULL DEFAULT '{}'::text[],
  icon text,
  color text,
  details text,
  revision integer NOT NULL DEFAULT 0,
  draft_rules jsonb,
  draft_saved_at timestamptz,
  published_at timestamptz,
  published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  archived_at timestamptz,
  CONSTRAINT talkx_segments_status_check CHECK (status IN ('draft','active','inactive'))
);
CREATE TABLE public.talkx_segment_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  segment_id uuid NOT NULL REFERENCES public.talkx_segments(id) ON DELETE CASCADE,
  version_no integer NOT NULL,
  rules jsonb NOT NULL,
  estimated_count integer NOT NULL DEFAULT 0,
  note text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT talkx_segment_versions_segment_version_key UNIQUE (segment_id, version_no),
  CONSTRAINT talkx_segment_versions_version_no_check CHECK (version_no > 0)
);
CREATE TABLE public.talkx_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  segment_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.talkx_campaign_segments (
  campaign_id uuid NOT NULL,
  segment_id uuid NOT NULL
);

-- Stubs dos motores X100: aqui o alvo e o ciclo de vida, nao a compilacao.
CREATE OR REPLACE FUNCTION public.talkx_compile_segment_rules(p_rules jsonb, p_depth int DEFAULT 0)
RETURNS text LANGUAGE plpgsql STABLE AS $$
BEGIN
  IF p_rules IS NULL THEN RETURN ''; END IF;
  IF jsonb_typeof(p_rules) <> 'object' THEN
    RAISE EXCEPTION 'invalid_talkx_segment_rules' USING ERRCODE = '22023';
  END IF;
  IF p_rules ? 'invalid' THEN
    RAISE EXCEPTION 'campo invalido: boom' USING ERRCODE = '22023';
  END IF;
  RETURN '(predicado)';
END $$;
CREATE OR REPLACE FUNCTION public.talkx_audience_query(
  p_rules jsonb, p_contact_ids uuid[] DEFAULT NULL, p_respect_suppression boolean DEFAULT true
)
RETURNS TABLE (id uuid, legacy_or_deleted boolean, invalid_phone boolean, is_suppressed boolean)
LANGUAGE sql STABLE AS $$
  SELECT gen_random_uuid(), false, false, false
    FROM generate_series(1, COALESCE((p_rules->>'fake_count')::int, 7))
$$;

INSERT INTO public.profiles (id, user_id, name) VALUES
  ('${PERFIL_DONO}', '${DONO}', 'Dono do segmento'),
  ('${PERFIL_OUTRO}', '${OUTRO}', 'Outro agente'),
  ('${PERFIL_ADMIN}', '${ADMIN}', 'Supervisor');
INSERT INTO public.test_admins (user_id) VALUES ('${ADMIN}');

-- Segmento ja publicado (revisao 2) para provar que o rascunho nao mexe no publico.
INSERT INTO public.talkx_segments (id, name, status, rules, revision, created_by, estimated_count)
VALUES ('${SEGMENTO}', 'Clientes ACME', 'active', '${REGRAS_VALIDAS}'::jsonb, 2, '${PERFIL_DONO}', 12);
`;

before(() => {
  const info = docker(['info']);
  assert.equal(info.status, 0, 'daemon docker inacessivel: a prova em Postgres descartavel nao pode rodar');
  const run = docker(['run', '--rm', '-d', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=test_only', IMAGE]);
  assert.equal(run.status, 0, `docker run falhou: ${run.stderr}`);
  let pronto = 0;
  for (let i = 0; i < 90 && pronto < 2; i += 1) {
    if (psql('SELECT 1').status === 0) pronto += 1;
    else { pronto = 0; dormir(1000); }
  }
  assert.ok(pronto >= 2, 'postgres descartavel nao ficou pronto de forma estavel');
  psqlOk(PRE_SQL);
  psqlOk(guardaSql);
  psqlOk(triggerSql);
});

after(() => {
  docker(['rm', '-f', '-v', CONTAINER]);
});

const comoDono = (sql) => psqlOk(sql, { comoUsuario: DONO });

// ── A: rascunho ──────────────────────────────────────────────────────────────

test('A1: aplica a migration X101', () => {
  psqlOk(novaSql);
});

test('A2: rascunho de segmento existente nao altera as regras publicadas', () => {
  const rulesAntes = psqlOk(`SELECT rules::text FROM public.talkx_segments WHERE id = '${SEGMENTO}';`);
  const saida = comoDono(
    `SELECT public.save_talkx_segment_draft('${SEGMENTO}', 2,
       jsonb_build_object('rules', '${REGRAS_RASCUNHO}'::jsonb, 'name', 'Clientes ACME 2026'));`,
  );
  assert.equal(JSON.parse(saida).ok, true, saida);
  assert.equal(psqlOk(`SELECT rules::text FROM public.talkx_segments WHERE id = '${SEGMENTO}';`), rulesAntes);
  assert.equal(
    psqlOk(`SELECT (draft_rules->'groups'->0->>'match') FROM public.talkx_segments WHERE id = '${SEGMENTO}';`),
    'any',
  );
  assert.equal(psqlOk(`SELECT revision FROM public.talkx_segments WHERE id = '${SEGMENTO}';`), '2');
  assert.equal(psqlOk(`SELECT name FROM public.talkx_segments WHERE id = '${SEGMENTO}';`), 'Clientes ACME 2026');
  assert.notEqual(psqlOk(`SELECT draft_saved_at FROM public.talkx_segments WHERE id = '${SEGMENTO}';`), '');
});

test('A3: segmento novo nasce como draft, nao como active', () => {
  const saida = comoDono(
    `SELECT public.save_talkx_segment_draft(null, null,
       jsonb_build_object('name', 'Segmento novo', 'rules', '${REGRAS_RASCUNHO}'::jsonb));`,
  );
  const payload = JSON.parse(saida);
  assert.equal(payload.ok, true, saida);
  assert.equal(payload.status, 'draft');
  assert.equal(payload.revision, 0);
  assert.equal(
    psqlOk(`SELECT status || '|' || revision FROM public.talkx_segments WHERE id = '${payload.id}';`),
    'draft|0',
  );
});

test('A4: rascunho sem nome em segmento novo e recusado', () => {
  const payload = JSON.parse(comoDono(
    `SELECT public.save_talkx_segment_draft(null, null, '{"rules":{"groups":[]}}'::jsonb);`,
  ));
  assert.equal(payload.ok, false);
  assert.equal(payload.error, 'invalid_name');
});

// ── B: conflito, autorizacao e regra invalida ───────────────────────────────

test('B1: revisao divergente devolve stale_segment com a revisao do servidor', () => {
  const payload = JSON.parse(comoDono(
    `SELECT public.save_talkx_segment_draft('${SEGMENTO}', 1, jsonb_build_object('rules', '${REGRAS_RASCUNHO}'::jsonb));`,
  ));
  assert.equal(payload.ok, false);
  assert.equal(payload.error, 'stale_segment');
  assert.equal(payload.revision, 2);
});

test('B2: outro agente sem papel nao grava rascunho alheio', () => {
  const payload = JSON.parse(psqlOk(
    `SELECT public.save_talkx_segment_draft('${SEGMENTO}', 2, jsonb_build_object('rules', '${REGRAS_RASCUNHO}'::jsonb));`,
    { comoUsuario: OUTRO },
  ));
  assert.equal(payload.error, 'not_authorized');
});

test('B3: supervisor pode gravar rascunho de segmento de outro', () => {
  const payload = JSON.parse(psqlOk(
    `SELECT public.save_talkx_segment_draft('${SEGMENTO}', 2, jsonb_build_object('rules', '${REGRAS_RASCUNHO}'::jsonb));`,
    { comoUsuario: ADMIN },
  ));
  assert.equal(payload.ok, true, JSON.stringify(payload));
});

test('B4: regra que o compilador recusa nao entra como rascunho', () => {
  const payload = JSON.parse(comoDono(
    `SELECT public.save_talkx_segment_draft('${SEGMENTO}', 2, '{"rules":{"invalid":true}}'::jsonb);`,
  ));
  assert.equal(payload.ok, false);
  assert.equal(payload.error, 'invalid_rules');
  assert.match(payload.detail, /campo invalido/);
});

test('B5: sem sessao (auth.uid nulo) a RPC recusa', () => {
  const payload = JSON.parse(psqlOk(
    `SELECT public.save_talkx_segment_draft('${SEGMENTO}', 2, jsonb_build_object('rules', '${REGRAS_RASCUNHO}'::jsonb));`,
  ));
  assert.equal(payload.error, 'not_authenticated');
});

// ── C: publicacao ───────────────────────────────────────────────────────────

test('C1: publicar promove o rascunho, sobe a revisao, conta o publico e grava a versao', () => {
  const payload = JSON.parse(comoDono(
    `SELECT public.publish_talkx_segment('${SEGMENTO}', 2, 'Ajuste da regra de tag');`,
  ));
  assert.equal(payload.ok, true, JSON.stringify(payload));
  assert.equal(payload.revision, 3);
  assert.equal(payload.estimated_count, 7);
  assert.equal(
    psqlOk(`SELECT (rules->'groups'->0->>'match') || '|' || revision || '|' || status
                   || '|' || (draft_rules IS NULL) || '|' || (draft_saved_at IS NULL)
                   || '|' || (published_at IS NOT NULL) || '|' || estimated_count
              FROM public.talkx_segments WHERE id = '${SEGMENTO}';`),
    'any|3|active|true|true|true|7',
  );
  assert.equal(
    psqlOk(`SELECT version_no || '|' || estimated_count || '|' || note || '|' || created_by
              FROM public.talkx_segment_versions WHERE segment_id = '${SEGMENTO}';`),
    `3|7|Ajuste da regra de tag|${PERFIL_DONO}`,
  );
});

test('C2: publicar sem rascunho devolve no_draft_to_publish', () => {
  const payload = JSON.parse(comoDono(`SELECT public.publish_talkx_segment('${SEGMENTO}', 3, null);`));
  assert.equal(payload.ok, false);
  assert.equal(payload.error, 'no_draft_to_publish');
});

test('C3: publicar com revisao divergente nao sobe a revisao', () => {
  comoDono(`SELECT public.save_talkx_segment_draft('${SEGMENTO}', 3, jsonb_build_object('rules', '${REGRAS_RASCUNHO}'::jsonb));`);
  const payload = JSON.parse(comoDono(`SELECT public.publish_talkx_segment('${SEGMENTO}', 1, null);`));
  assert.equal(payload.error, 'stale_segment');
  assert.equal(psqlOk(`SELECT revision FROM public.talkx_segments WHERE id = '${SEGMENTO}';`), '3');
});

test('C4: publicar duas vezes gera duas versoes distintas', () => {
  comoDono(`SELECT public.save_talkx_segment_draft('${SEGMENTO}', 3, jsonb_build_object('rules', '${REGRAS_RASCUNHO}'::jsonb));`);
  const primeira = JSON.parse(comoDono(`SELECT public.publish_talkx_segment('${SEGMENTO}', 3, 'v2');`));
  assert.equal(primeira.revision, 4);
  assert.equal(psqlOk(`SELECT count(*) FROM public.talkx_segment_versions WHERE segment_id = '${SEGMENTO}';`), '2');
});

// ── D: descartar ────────────────────────────────────────────────────────────

test('D1: descartar rascunho de segmento publicado so limpa o rascunho', () => {
  comoDono(`SELECT public.save_talkx_segment_draft('${SEGMENTO}', 4, jsonb_build_object('rules', '${REGRAS_RASCUNHO}'::jsonb));`);
  const payload = JSON.parse(comoDono(`SELECT public.discard_talkx_segment_draft('${SEGMENTO}');`));
  assert.equal(payload.ok, true);
  assert.equal(payload.deleted, false);
  assert.equal(psqlOk(`SELECT (draft_rules IS NULL)::text FROM public.talkx_segments WHERE id = '${SEGMENTO}';`), 'true');
});

test('D2: descartar rascunho de segmento nunca publicado remove a linha', () => {
  const criado = JSON.parse(comoDono(
    `SELECT public.save_talkx_segment_draft(null, null, '{"name":"Descartavel","rules":{"groups":[]}}'::jsonb);`,
  ));
  const payload = JSON.parse(comoDono(`SELECT public.discard_talkx_segment_draft('${criado.id}');`));
  assert.equal(payload.deleted, true);
  assert.equal(psqlOk(`SELECT count(*) FROM public.talkx_segments WHERE id = '${criado.id}';`), '0');
});

// ── E: arquivar e restaurar (com a guarda de uso real) ─────────────────────

test('E1: arquivar segmento em campanha agendada e barrado com o nome da campanha', () => {
  psqlOk(`INSERT INTO public.talkx_campaigns (id, name, status, segment_id)
          VALUES ('${CAMPANHA}', 'Black Friday', 'scheduled', '${SEGMENTO}');`);
  const payload = JSON.parse(comoDono(`SELECT public.archive_talkx_segment('${SEGMENTO}');`));
  assert.equal(payload.ok, false);
  assert.equal(payload.error, 'segment_in_use');
  assert.match(payload.detail, /Black Friday/);
  assert.equal(psqlOk(`SELECT archived_at IS NULL FROM public.talkx_segments WHERE id = '${SEGMENTO}';`), 't');
});

test('E2: sem campanha em andamento o arquivamento passa e restaurar volta ao ar', () => {
  psqlOk(`UPDATE public.talkx_campaigns SET status = 'finished' WHERE id = '${CAMPANHA}';`);
  const arquivado = JSON.parse(comoDono(`SELECT public.archive_talkx_segment('${SEGMENTO}');`));
  assert.equal(arquivado.ok, true, JSON.stringify(arquivado));
  assert.equal(
    psqlOk(`SELECT status || '|' || (archived_at IS NOT NULL) FROM public.talkx_segments WHERE id = '${SEGMENTO}';`),
    'inactive|true',
  );

  const restaurado = JSON.parse(comoDono(`SELECT public.restore_talkx_segment('${SEGMENTO}');`));
  assert.equal(restaurado.ok, true);
  assert.equal(
    psqlOk(`SELECT status || '|' || (archived_at IS NULL) FROM public.talkx_segments WHERE id = '${SEGMENTO}';`),
    'active|true',
  );
});

test('E3: restaurar segmento nunca publicado volta como draft', () => {
  const criado = JSON.parse(comoDono(
    `SELECT public.save_talkx_segment_draft(null, null, '{"name":"So rascunho","rules":{"groups":[]}}'::jsonb);`,
  ));
  psqlOk(`UPDATE public.talkx_segments SET archived_at = now(), status = 'inactive' WHERE id = '${criado.id}';`);
  const payload = JSON.parse(comoDono(`SELECT public.restore_talkx_segment('${criado.id}');`));
  assert.equal(payload.ok, true);
  assert.equal(psqlOk(`SELECT status FROM public.talkx_segments WHERE id = '${criado.id}';`), 'draft');
});

// ── F: permissoes ───────────────────────────────────────────────────────────

test('F1: anon nao executa as RPCs do ciclo de vida', () => {
  for (const assinatura of [
    'save_talkx_segment_draft(uuid, integer, jsonb)',
    'publish_talkx_segment(uuid, integer, text)',
    'discard_talkx_segment_draft(uuid)',
    'archive_talkx_segment(uuid)',
    'restore_talkx_segment(uuid)',
  ]) {
    assert.equal(
      psqlOk(`SELECT has_function_privilege('anon', 'public.${assinatura}', 'EXECUTE')::text;`),
      'false',
      `anon nao deveria executar ${assinatura}`,
    );
    assert.equal(
      psqlOk(`SELECT has_function_privilege('authenticated', 'public.${assinatura}', 'EXECUTE')::text;`),
      'true',
      `authenticated deveria executar ${assinatura}`,
    );
  }
});
