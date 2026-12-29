// X103 — histórico diário do tamanho do público de um segmento.
//
// Como rodar (a partir da raiz do repo):
//   node --test scripts/db-audit/talkx-segment-count-history.test.mjs
//
// Sobe um Postgres descartável e prova:
//   A. a rotina grava um ponto por segmento ATIVO e não arquivado, com a contagem
//      elegível igual à da campanha (fora deletado/legado, telefone inválido e suprimido);
//   B. é idempotente por (segmento, dia) e atualiza o número quando a base muda;
//   C. sem admin/supervisor não inventa ponto nenhum;
//   D. segmento arquivado/inativo não entra na série;
//   E. a série lê com janela, first/last/delta e exige admin/supervisor;
//   F. a RLS deixa o dono ler e barra quem não é dono nem admin;
//   G. o job do pg_cron nasce e a migration tolera banco sem pg_cron.
//
// A função de contagem usada é a REAL (`talkx_audience_query`), extraída do arquivo
// que a mantém viva — o teste mede a mesma conta que a campanha faz hoje.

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
const CONTAINER = `zapp-v2-talkx-segment-count-${process.pid}`;
const IMAGE = process.env.TALKX_SEGMENT_COUNT_TEST_POSTGRES_IMAGE || process.env.POSTGRES_TEST_IMAGE || 'postgres:17-alpine';

const novas = readdirSync(MIGRATIONS_DIR).filter((f) => /_x103_historico_contagem_segmento\.sql$/.test(f));
assert.equal(
  novas.length, 1,
  `esperada exatamente 1 migration *_x103_historico_contagem_segmento.sql, achei: ${novas.join(', ') || 'nenhuma'}`,
);
const novaSql = readFileSync(join(MIGRATIONS_DIR, novas[0]), 'utf8');

// A contagem é a função real de produção, não um stub: extraio o corpo dela do
// arquivo que a mantém viva (o mesmo padrão do teste da X101 com o trigger).
const QUERY_FILE = '20261003232707_talkx_lgpd_consentimento_expurgo.sql';
const querySql = readFileSync(join(MIGRATIONS_DIR, QUERY_FILE), 'utf8');
const inicioQuery = querySql.indexOf('CREATE OR REPLACE FUNCTION public.talkx_audience_query(');
const fimQuery = querySql.indexOf('$function$;', inicioQuery);
assert.ok(inicioQuery > 0 && fimQuery > inicioQuery, `nao consegui extrair talkx_audience_query de ${QUERY_FILE}`);
const audienciaSql = querySql.slice(inicioQuery, fimQuery + '$function$;'.length);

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
  const linhas = r.stdout.trim().split('\n');
  return (linhas.pop() ?? '').trim();
}

function psqlErro(sql, opts) {
  const r = psql(sql, opts);
  assert.notEqual(r.status, 0, `esperava erro, veio sucesso: ${r.stdout}`);
  return `${r.stderr || ''}`;
}

const DONO = '11111111-1111-4111-8111-111111111111';
const OUTRO = '22222222-2222-4222-8222-222222222222';
const ADMIN = '33333333-3333-4333-8333-333333333333';
const PERFIL_DONO = '9a000000-0000-4000-8000-000000000001';
const PERFIL_ADMIN = '9a000000-0000-4000-8000-000000000003';
const SEG_ATIVO = 'aa000000-0000-4000-8000-000000000001';
const SEG_ARQUIVADO = 'aa000000-0000-4000-8000-000000000002';
const SEG_INATIVO = 'aa000000-0000-4000-8000-000000000003';
const SEG_OUTRO_DONO = 'aa000000-0000-4000-8000-000000000004';
const REGRA_TODOS = JSON.stringify({ groups: [{ id: 'g1', match: 'and', rules: [] }] });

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
CREATE TABLE public.user_roles (user_id uuid NOT NULL, role text NOT NULL);
CREATE OR REPLACE FUNCTION public.is_admin_or_supervisor(p_uid uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p_uid AND r.role IN ('admin','supervisor'))
  $$;
CREATE OR REPLACE FUNCTION public.get_visible_agent_ids(p_uid uuid) RETURNS uuid[]
  LANGUAGE sql STABLE AS $$ SELECT ARRAY[p_uid] $$;
CREATE OR REPLACE FUNCTION public.get_profile_id_for_user(p_uid uuid) RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT p.id FROM public.profiles p WHERE p.user_id = p_uid LIMIT 1 $$;
CREATE TABLE public.queue_members (queue_id uuid, profile_id uuid, is_active boolean NOT NULL DEFAULT true);

CREATE TABLE public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text, nickname text, phone text, avatar_url text,
  company text, city text, state text, email text, channel_type text, lead_origin text,
  group_category text, contact_type text, conversation_status text, consent_status text,
  lead_score numeric, risk_score numeric, ai_priority text, ai_sentiment text,
  tags text[], assigned_to uuid, queue_id uuid,
  is_lid_legacy boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.talkx_blacklist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid, phone text, reason text,
  removed_at timestamptz, expires_at timestamptz
);
CREATE TABLE public.talkx_settings (key text PRIMARY KEY, value jsonb NOT NULL DEFAULT 'null'::jsonb);

CREATE TABLE public.talkx_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  origin text NOT NULL DEFAULT 'zapp',
  status text NOT NULL DEFAULT 'active',
  rules jsonb NOT NULL DEFAULT '{"groups":[]}'::jsonb,
  estimated_count integer NOT NULL DEFAULT 0,
  revision integer NOT NULL DEFAULT 0,
  archived_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid)
  RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT _user_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.contacts c
         WHERE c.id = _contact_id
           AND (public.is_admin_or_supervisor(_user_id)
                OR c.assigned_to = ANY(public.get_visible_agent_ids(_user_id)))
      )
  $$;

GRANT SELECT ON public.profiles, public.talkx_segments, public.user_roles TO authenticated;

-- perfis e papéis
INSERT INTO public.profiles (id, user_id, name) VALUES
  ('${PERFIL_DONO}', '${DONO}', 'Dono'),
  ('${PERFIL_ADMIN}', '${ADMIN}', 'Supervisor');
INSERT INTO public.user_roles (user_id, role) VALUES ('${ADMIN}', 'supervisor');

-- base de contatos: 6 elegíveis, 1 deletado, 1 telefone inválido, 1 suprimido, 1 legado
INSERT INTO public.contacts (id, name, phone, consent_status) VALUES
  ('cc000000-0000-4000-8000-000000000001', 'A', '11999990001', 'unknown'),
  ('cc000000-0000-4000-8000-000000000002', 'B', '11999990002', 'unknown'),
  ('cc000000-0000-4000-8000-000000000003', 'C', '11999990003', 'unknown'),
  ('cc000000-0000-4000-8000-000000000004', 'D', '11999990004', 'unknown'),
  ('cc000000-0000-4000-8000-000000000005', 'E', '11999990005', 'unknown'),
  ('cc000000-0000-4000-8000-000000000006', 'F', '11999990006', 'unknown'),
  ('cc000000-0000-4000-8000-000000000007', 'deletado', '11999990007', 'unknown'),
  ('cc000000-0000-4000-8000-000000000008', 'telefone curto', '123', 'unknown'),
  ('cc000000-0000-4000-8000-000000000009', 'suprimido', '11999990009', 'unknown'),
  ('cc000000-0000-4000-8000-00000000000a', 'legado', '11999990010', 'unknown');

UPDATE public.contacts SET deleted_at = now() WHERE id = 'cc000000-0000-4000-8000-000000000007';
UPDATE public.contacts SET is_lid_legacy = true WHERE id = 'cc000000-0000-4000-8000-00000000000a';

INSERT INTO public.talkx_blacklist (contact_id, phone, reason, removed_at, expires_at)
VALUES ('cc000000-0000-4000-8000-000000000009', NULL, 'pedido', NULL, NULL);

INSERT INTO public.talkx_segments (id, name, rules, created_by) VALUES
  ('${SEG_ATIVO}', 'Ativo', '${REGRA_TODOS}'::jsonb, '${PERFIL_DONO}'),
  ('${SEG_ARQUIVADO}', 'Arquivado', '${REGRA_TODOS}'::jsonb, '${PERFIL_DONO}'),
  ('${SEG_INATIVO}', 'Inativo', '${REGRA_TODOS}'::jsonb, '${PERFIL_DONO}'),
  ('${SEG_OUTRO_DONO}', 'De outro', '${REGRA_TODOS}'::jsonb, '${PERFIL_ADMIN}');
UPDATE public.talkx_segments SET archived_at = now() WHERE id = '${SEG_ARQUIVADO}';
UPDATE public.talkx_segments SET status = 'inactive' WHERE id = '${SEG_INATIVO}';

${audienciaSql}
`;

before(() => {
  const r = docker(['run', '-d', '--rm', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=pw', IMAGE]);
  assert.equal(r.status, 0, `docker run falhou: ${r.stderr}`);
});

after(() => {
  docker(['rm', '-f', '-v', CONTAINER]);
});

// O `pg_isready` responde durante o initdb, no socket temporario que o proprio
// initdb apaga logo depois; o psql que chega nesse intervalo morre com
// "connection to server on socket ... failed". Exigir duas consultas reais
// seguidas garante que o servidor definitivo esta de pe.
function dormir(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function iniciarBanco() {
  let pronto = 0;
  for (let i = 0; i < 90 && pronto < 2; i += 1) {
    if (psql('SELECT 1').status === 0) pronto += 1;
    else { pronto = 0; dormir(1000); }
  }
  assert.ok(pronto >= 2, 'postgres descartavel nao ficou pronto de forma estavel');
}

test('X103 — aplica a migration sobre a base montada', () => {
  iniciarBanco();
  const pre = docker(
    ['exec', '-i', CONTAINER, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
    { input: PRE_SQL },
  );
  assert.equal(pre.status, 0, `preparo falhou: ${pre.stderr || pre.stdout}`);

  const mig = docker(
    ['exec', '-i', CONTAINER, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
    { input: novaSql },
  );
  assert.equal(mig.status, 0, `migration falhou: ${mig.stderr || mig.stdout}`);
});

test('A — a migration já mediu o dia de hoje para os segmentos ativos', () => {
  const linhas = psqlOk(`SELECT count(*) FROM public.talkx_segment_count_history;`);
  assert.equal(linhas, '2', `só os 2 segmentos ativos (e não arquivados) deveriam entrar — veio ${linhas}`);

  const contagem = psqlOk(
    `SELECT contact_count FROM public.talkx_segment_count_history WHERE segment_id = '${SEG_ATIVO}';`,
  );
  assert.equal(contagem, '6', 'elegíveis = 6 (deletado, telefone inválido, suprimido e legado fora)');
});

test('A — segmento arquivado e inativo não recebem ponto', () => {
  for (const id of [SEG_ARQUIVADO, SEG_INATIVO]) {
    const n = psqlOk(`SELECT count(*) FROM public.talkx_segment_count_history WHERE segment_id = '${id}';`);
    assert.equal(n, '0', `segmento ${id} não deveria ter série`);
  }
});

test('B — a rotina é idempotente por (segmento, dia) e atualiza a contagem', () => {
  psqlOk(`SELECT public.talkx_snapshot_segment_counts(1);`);
  const antes = psqlOk(`SELECT count(*) FROM public.talkx_segment_count_history WHERE segment_id = '${SEG_ATIVO}';`);
  assert.equal(antes, '1', `rodar de novo no mesmo dia não pode duplicar o ponto — veio ${antes}`);

  psqlOk(`DELETE FROM public.contacts WHERE id = 'cc000000-0000-4000-8000-000000000001';`);
  psqlOk(`SELECT public.talkx_snapshot_segment_counts(1);`);
  const depois = psqlOk(
    `SELECT contact_count FROM public.talkx_segment_count_history WHERE segment_id = '${SEG_ATIVO}';`,
  );
  assert.equal(depois, '5', 'o número do dia acompanha a base');
});

test('C — sem admin/supervisor a rotina não grava ponto', () => {
  psqlOk(`DELETE FROM public.user_roles;`);
  psqlOk(`DELETE FROM public.talkx_segment_count_history;`);
  const medidos = psqlOk(`SELECT public.talkx_snapshot_segment_counts(1);`);
  assert.equal(medidos, '0');
  const total = psqlOk(`SELECT count(*) FROM public.talkx_segment_count_history;`);
  assert.equal(total, '0', 'sem quem medir, a série fica vazia em vez de zerada');
  psqlOk(`INSERT INTO public.user_roles (user_id, role) VALUES ('${ADMIN}', 'supervisor');`);
  psqlOk(`SELECT public.talkx_snapshot_segment_counts(1);`);
});

test('E — a série devolve pontos, primeira/última e a variação', () => {
  psqlOk(`
    INSERT INTO public.talkx_segment_count_history (segment_id, counted_on, contact_count, revision) VALUES
      ('${SEG_ATIVO}', (now() at time zone 'America/Sao_Paulo')::date - 10, 100, 1),
      ('${SEG_ATIVO}', (now() at time zone 'America/Sao_Paulo')::date - 3,  80, 1)
    ON CONFLICT (segment_id, counted_on) DO UPDATE SET contact_count = excluded.contact_count;
  `);
  const serie = psqlOk(
    `SELECT public.talkx_segment_count_history('${SEG_ATIVO}'::uuid, 30)::text;`,
    { comoUsuario: ADMIN },
  );
  const json = JSON.parse(serie.trim());
  assert.equal(json.points.length, 3, `os 3 pontos da janela — veio ${JSON.stringify(json.points)}`);
  assert.equal(json.first, 100);
  assert.equal(json.last, 5);
  assert.equal(json.delta, -95);
  assert.equal(json.window_days, 30);
  assert.equal(json.points[0].counted_on < json.points[1].counted_on, true, 'ordem crescente por dia');
});

test('E — a janela corta ponto antigo e o padrão de dias é 90', () => {
  psqlOk(`
    INSERT INTO public.talkx_segment_count_history (segment_id, counted_on, contact_count)
    VALUES ('${SEG_ATIVO}', (now() at time zone 'America/Sao_Paulo')::date - 200, 5000)
    ON CONFLICT DO NOTHING;
  `);
  const serie = JSON.parse(
    psqlOk(`SELECT public.talkx_segment_count_history('${SEG_ATIVO}'::uuid, 30)::text;`, { comoUsuario: ADMIN }).trim(),
  );
  assert.equal(serie.points.some((p) => p.contact_count === 5000), false, '200 dias atrás fica fora de 30');
  const padrao = JSON.parse(
    psqlOk(`SELECT public.talkx_segment_count_history('${SEG_ATIVO}'::uuid)::text;`, { comoUsuario: ADMIN }).trim(),
  );
  assert.equal(padrao.window_days, 90);
});

test('E — a série exige admin/supervisor e id válido', () => {
  const dono = psqlErro(`SELECT public.talkx_segment_count_history('${SEG_ATIVO}'::uuid, 30);`, { comoUsuario: DONO });
  assert.match(dono, /talkx_segment_role_required/);
  const semUid = psqlErro(`SELECT public.talkx_segment_count_history('${SEG_ATIVO}'::uuid, 30);`);
  assert.match(semUid, /talkx_segment_role_required/);
  const semId = psqlErro(`SELECT public.talkx_segment_count_history(NULL::uuid, 30);`, { comoUsuario: ADMIN });
  assert.match(semId, /invalid_talkx_segment_id/);
});

test('F — a RLS deixa o dono ler a série e barra quem não é dono nem admin', () => {
  const dono = psqlOk(
    `SELECT count(*) FROM public.talkx_segment_count_history WHERE segment_id = '${SEG_ATIVO}';`,
    { comoUsuario: DONO },
  );
  assert.equal(dono, '4');
  const outro = psqlOk(
    `SELECT count(*) FROM public.talkx_segment_count_history WHERE segment_id = '${SEG_ATIVO}';`,
    { comoUsuario: OUTRO },
  );
  assert.equal(outro, '0');
  const admin = psqlOk(
    `SELECT count(*) FROM public.talkx_segment_count_history WHERE segment_id = '${SEG_OUTRO_DONO}';`,
    { comoUsuario: ADMIN },
  );
  assert.equal(admin, '1', 'admin vê a série de segmento de outro dono');
});

test('G — a rotina e a tabela são exclusivas do serviço; anon não lê nem mede', () => {
  const negado = psqlErro(`SET ROLE anon; SELECT count(*) FROM public.talkx_segment_count_history;`);
  assert.match(negado, /permission denied/i);
  const rotina = psqlErro(`SET ROLE authenticated; SELECT public.talkx_snapshot_segment_counts(1);`);
  assert.match(rotina, /permission denied/i);
});
