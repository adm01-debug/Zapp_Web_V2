// Ranking (public.dashboard_leaderboard) mostrava 0 resolvidas: contava as linhas 'resolution'
// de agent_achievements, que nada mais grava. O lote 20261229110000 passa a contar
// conversation_closures por closed_by, com a regra do dashboard_kpi / warroom_agent_today.
//
// Roda com `node --test scripts/db-audit/dashboard-leaderboard-resolvidas.test.mjs`
// (o db-guard.yml ja cobre `node --test scripts/db-audit/*.test.mjs`).
// PostgreSQL descartavel, sempre com os ARQUIVOS REAIS do repositorio:
//   ANTES  — corpo da 20261003272707 (md5 igual ao da funcao no banco oficial): 0 resolvidas
//            mesmo havendo encerramentos.
//   DEPOIS — parte RANKING do lote: contagem por periodo, paridade com warroom_agent_today, e
//            assinatura / SECURITY INVOKER / search_path / trava de papel / ACL intactos.
// Sem docker o teste FALHA — nunca sai pulado com codigo 0.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';

import { resolverExecutavel } from '../lib/seguranca-processo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MIGRATIONS = join(ROOT, 'supabase', 'migrations');
const DOCKER = resolverExecutavel('docker');
const CONTAINER = `zapp-v2-leaderboard-resolvidas-${process.pid}`;
const IMAGE = process.env.POSTGRES_TEST_IMAGE || 'postgres:17-alpine';

/** Extrai VERBATIM o `CREATE OR REPLACE FUNCTION <nome>(...) ... $function$;` de uma migration. */
function extrairFuncao(arquivo, nome) {
  const sql = readFileSync(join(MIGRATIONS, arquivo), 'utf8');
  const inicio = sql.indexOf(`CREATE OR REPLACE FUNCTION ${nome}(`);
  const fim = sql.indexOf('$function$;', inicio);
  assert.ok(inicio >= 0 && fim > inicio, `funcao ${nome} nao encontrada em ${arquivo}`);
  return `${sql.slice(inicio, fim + '$function$;'.length)}\n`;
}

const ANTERIOR = extrairFuncao('20261003272707_reconcile_local_replay_with_canonical.sql', 'public.dashboard_leaderboard');
const WARROOM = extrairFuncao('20261012225242_warroom_rpcs_agentes_filas.sql', 'public.warroom_agent_today');
/** Trecho do lote entre os marcadores da parte. */
function parteDoLote(nome) {
  const lote = readFileSync(join(MIGRATIONS, '20261229110000_lote_oito_consertos.sql'), 'utf8');
  const trecho = new RegExp(`^-- >>> PARTE ${nome} .*\\n([\\s\\S]*?)^-- <<< PARTE ${nome}$`, 'm').exec(lote);
  if (!trecho) throw new Error(`parte ${nome} nao encontrada no lote`);
  return trecho[1];
}
const NOVA = parteDoLote('RANKING');

// md5(prosrc) medido no banco oficial (tnnnlkbymytvtqngbbqh) antes desta correcao.
const MD5_PRODUCAO = 'af806f6c5b861d9255c6f202c431c85a';

const SUPERVISOR = '10000000-0000-4000-8000-000000000001';
const COMUM = '10000000-0000-4000-8000-000000000002';
const ANA = '20000000-0000-4000-8000-00000000000a';
const BIA = '20000000-0000-4000-8000-00000000000b';
const CAIO = '20000000-0000-4000-8000-00000000000c';
const contato = (n) => `30000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const PRE_SQL = `
DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE TABLE public.user_roles (user_id uuid NOT NULL, role text NOT NULL);
CREATE FUNCTION public.is_admin_or_supervisor(p_uid uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p_uid AND r.role IN ('admin','supervisor')) $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY, name text, avatar_url text, is_active boolean, max_chats int);
CREATE TABLE public.agent_stats (profile_id uuid PRIMARY KEY, level int, current_streak int, achievements_count int);
CREATE TABLE public.agent_achievements (profile_id uuid, achievement_type text, xp_earned int, earned_at timestamptz);
CREATE TABLE public.messages (agent_id uuid, sender text, created_at timestamptz);
CREATE TABLE public.contacts (id uuid PRIMARY KEY, assigned_to uuid, conversation_status text, deleted_at timestamptz);
CREATE TABLE public.conversation_sla (contact_id uuid, first_message_at timestamptz, first_response_at timestamptz);
CREATE TABLE public.csat_surveys (agent_id uuid, rating int, created_at timestamptz);
CREATE TABLE public.conversation_closures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid NOT NULL, closed_by uuid, created_at timestamptz NOT NULL);
ALTER TABLE public.conversation_closures ENABLE ROW LEVEL SECURITY;
CREATE POLICY closures_staff ON public.conversation_closures FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated, service_role;

-- meia-noite de Sao Paulo de N dias atras
CREATE FUNCTION public.dia(n int) RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - make_interval(days => n))
         AT TIME ZONE 'America/Sao_Paulo' $$;

INSERT INTO public.user_roles VALUES ('${SUPERVISOR}', 'supervisor');
INSERT INTO public.profiles VALUES ('${ANA}', 'Ana', NULL, true, 5), ('${BIA}', 'Bia', NULL, true, 5), ('${CAIO}', 'Caio', NULL, true, 5);
INSERT INTO public.agent_stats VALUES ('${ANA}', 1, 0, 0), ('${BIA}', 1, 0, 0), ('${CAIO}', 1, 0, 0);
-- Caio so tem o registro antigo de gamificacao: vale XP, nao vale resolvida.
INSERT INTO public.agent_achievements VALUES ('${CAIO}', 'resolution', 50, public.dia(0));

INSERT INTO public.conversation_closures (contact_id, closed_by, created_at) VALUES
  -- Ana, hoje: contato 1 encerrado, reaberto e encerrado de novo (conta 1) + contato 2
  ('${contato(1)}', '${ANA}', public.dia(0) + interval '1 second'),
  ('${contato(1)}', '${ANA}', public.dia(0) + interval '2 seconds'),
  ('${contato(2)}', '${ANA}', public.dia(0) + interval '3 seconds'),
  -- borda da semana (6 dias atras entra; 1 segundo antes, so no mes)
  ('${contato(3)}', '${ANA}', public.dia(6)),
  ('${contato(4)}', '${ANA}', public.dia(6) - interval '1 second'),
  -- fora do mes, so em 'all'
  ('${contato(5)}', '${ANA}', public.dia(100)),
  -- Bia: 1 hoje
  ('${contato(6)}', '${BIA}', public.dia(0) + interval '4 seconds'),
  -- rotina automatica (sem autor): nao conta para ninguem
  ('${contato(7)}', NULL, public.dia(0) + interval '5 seconds');
`;

function docker(args, opts = {}) {
  return spawnSync(DOCKER, args, { encoding: 'utf8', ...opts });
}

function psql(sql) {
  return docker(
    ['exec', '-i', CONTAINER, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
    { input: sql },
  );
}

function psqlOk(sql) {
  const r = psql(sql);
  assert.equal(r.status, 0, `psql falhou: ${r.stderr || r.stdout}`);
  return r.stdout.trim().split('\n').pop();
}

const comoUsuario = (uid) => `SET ROLE authenticated;\nSET request.jwt.claim.sub = '${uid}';\n`;

/** { Ana: n, Bia: n, Caio: n } do ranking, lido como o supervisor logado. */
function resolvidas(periodo, coluna = 'conversations_resolved') {
  return JSON.parse(psqlOk(`${comoUsuario(SUPERVISOR)}
    SELECT jsonb_object_agg(e->>'name', (e->>'${coluna}')::int)
      FROM jsonb_array_elements(public.dashboard_leaderboard('${periodo}', 10)) e;`));
}

const metadados = () => psqlOk(`
  SELECT concat_ws('|', p.oid::regprocedure, p.prosecdef, p.provolatile, p.proconfig, p.proacl, pg_get_function_arguments(p.oid))
    FROM pg_proc p WHERE p.proname = 'dashboard_leaderboard';`);

before(() => {
  const r = docker(['run', '-d', '--rm', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=pw', IMAGE]);
  assert.equal(r.status, 0, `docker run falhou: ${r.stderr}`);
  // O initdb sobe um servidor temporario so no socket: exigir TCP evita falar com ele.
  let pronto = false;
  for (let i = 0; i < 90 && !pronto; i += 1) {
    pronto = docker(['exec', CONTAINER, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']).status === 0;
    if (!pronto) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
  assert.ok(pronto, 'PostgreSQL descartavel nao ficou pronto');
  psqlOk(PRE_SQL);
});

after(() => {
  docker(['rm', '-f', '-v', CONTAINER]);
});

test('ranking conta resolvidas a partir dos encerramentos', async (t) => {
  // Estado de producao: corpo anterior + ACL das 20260926112500 / 20260926161500.
  psqlOk(`${ANTERIOR}
    REVOKE ALL ON FUNCTION public.dashboard_leaderboard(text, integer) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.dashboard_leaderboard(text, integer) TO authenticated, service_role;
    ${WARROOM}`);
  const antes = metadados();

  await t.test('antes: 0 para todos, apesar dos encerramentos', () => {
    assert.equal(
      psqlOk(`SELECT md5(prosrc) FROM pg_proc WHERE proname = 'dashboard_leaderboard';`),
      MD5_PRODUCAO,
    );
    assert.deepEqual(resolvidas('today'), { Ana: 0, Bia: 0, Caio: 1 });
    assert.deepEqual(resolvidas('month'), { Ana: 0, Bia: 0, Caio: 1 });
  });

  psqlOk(NOVA);

  await t.test('depois: conta por autor, contato distinto, dentro do periodo', () => {
    assert.deepEqual(resolvidas('today'), { Ana: 2, Bia: 1, Caio: 0 });
    assert.deepEqual(resolvidas('week'), { Ana: 3, Bia: 1, Caio: 0 });
    assert.deepEqual(resolvidas('month'), { Ana: 4, Bia: 1, Caio: 0 });
    assert.deepEqual(resolvidas('all'), { Ana: 5, Bia: 1, Caio: 0 });
  });

  await t.test('hoje bate com warroom_agent_today', () => {
    const warroom = JSON.parse(psqlOk(`${comoUsuario(SUPERVISOR)}
      SELECT jsonb_object_agg(e->>'name', (e->>'resolvedToday')::int)
        FROM jsonb_array_elements(public.warroom_agent_today()) e;`));
    assert.deepEqual(resolvidas('today'), warroom);
  });

  await t.test('XP segue vindo de agent_achievements e resolvidas desempata', () => {
    assert.deepEqual(resolvidas('today', 'xp'), { Ana: 0, Bia: 0, Caio: 50 });
    assert.deepEqual(resolvidas('today', 'rank'), { Caio: 1, Ana: 2, Bia: 3 });
  });

  await t.test('assinatura, seguranca, search_path, trava de papel e ACL nao mudam', () => {
    assert.equal(metadados(), antes);
    assert.equal(psqlOk(`${comoUsuario(COMUM)} SELECT public.dashboard_leaderboard('all', 10)::text;`), '[]');
    assert.equal(
      psqlOk(`SELECT has_function_privilege('anon', 'public.dashboard_leaderboard(text, integer)', 'EXECUTE');`),
      'f',
    );
  });
});
