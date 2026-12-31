// X036 r2 — o despachante `talkx_run_data_jobs` nao pode carimbar job que nao executou.
//
// Como rodar (a partir da raiz do repo):
//   node --test scripts/db-audit/talkx-despachante-job-sem-fonte.test.mjs
//
// Defeito medido em producao (21/12/2026, via pg_net): `sync_contact_attributes`
// respondia sempre {processed:0,updated:0,batches:0,failed:0,skipped:"not_due"}.
// Causa: o despachante entrava no ramo do job sem chamar rotina nenhuma e ainda
// gravava last_started_at/last_finished_at; a edge compara `now() - last_finished_at`
// com interval_minutes e, vendo carimbo fresco, pulava a varredura para sempre.
//
// Sobe um Postgres descartavel com o catalogo real e prova:
//   A. a migration reaplica (CREATE OR REPLACE) e o catalogo tem as 3 rotinas;
//   B. sync_contact_attributes NAO e carimbado e aparece como "sem rotina mapeada";
//   C. job que executa continua carimbando inicio e fim e roda a rotina;
//   D. job desabilitado nao e carimbado;
//   E. anon/authenticated nao podem chamar o despachante; service_role pode.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';

import { resolverExecutavel } from '../lib/seguranca-processo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations');
const DOCKER = resolverExecutavel('docker');
const CONTAINER = `zapp-v2-x036-despachante-${process.pid}`;
const IMAGE = process.env.TALKX_DATA_JOBS_TEST_POSTGRES_IMAGE || process.env.POSTGRES_TEST_IMAGE || 'postgres:17-alpine';

const LOTE = join(MIGRATIONS_DIR, '20261227100000_lote_telas_que_voltam_a_funcionar.sql');
const extracao = spawnSync('bash', [join(ROOT, 'scripts', 'db-audit', 'parte-da-migration.sh'), LOTE, 'TALKX_DESPACHANTE'], { encoding: 'utf8' });
assert.equal(extracao.status, 0, `parte TALKX_DESPACHANTE nao encontrada em ${LOTE}: ${extracao.stderr}`);
const novaSql = extracao.stdout;

function docker(args, opts = {}) {
  return spawnSync(DOCKER, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, ...opts });
}

function psql(sql, { comoRole = null } = {}) {
  const cabecalho = comoRole ? `SET ROLE ${comoRole};` : '';
  return docker(
    ['exec', '-i', CONTAINER, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
    { input: cabecalho ? `${cabecalho}\n${sql}` : sql },
  );
}

function psqlOk(sql, opts) {
  const r = psql(sql, opts);
  assert.equal(r.status, 0, `psql falhou: ${r.stderr || r.stdout}`);
  const linhas = r.stdout.trim().split('\n');
  return (linhas.pop() ?? '').trim();
}

function json(sql) {
  return JSON.parse(psqlOk(sql));
}

const PRE_SQL = `
-- Roles sao do CLUSTER, nao do banco isolado do shim.
DO \$\$ BEGIN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;

-- Catalogo real (20261205160000_x036 + 20261201120000_x038): job da edge habilitado
-- com 360 min e last_finished_at recente; RFM habilitado e vencido; atribuicao vencida;
-- um job desligado para provar que desabilitado nao carimba.
CREATE TABLE public.talkx_data_jobs (
  job text PRIMARY KEY,
  interval_minutes integer NOT NULL DEFAULT 1440,
  enabled boolean NOT NULL DEFAULT true,
  last_started_at timestamptz,
  last_finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.talkx_data_jobs (job, interval_minutes, enabled, last_started_at, last_finished_at) VALUES
  ('sync_contact_attributes', 360, true, now() - interval '10 minutes', now() - interval '10 minutes'),
  ('recompute_purchase_metrics', 1440, true, NULL, NULL),
  ('attribute_purchases', 360, true, NULL, NULL),
  ('desligado', 60, false, NULL, NULL);

-- Rotinas chamadas pelo despachante, com o mesmo nome e assinatura de producao.
CREATE TABLE public.rotinas_executadas (rotina text, at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION public.talkx_recompute_purchase_metrics(p_limit integer)
  RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS \$\$
  BEGIN
    INSERT INTO public.rotinas_executadas (rotina) VALUES ('recompute_purchase_metrics');
    RETURN jsonb_build_object('ok', p_limit);
  END \$\$;
CREATE FUNCTION public.talkx_attribute_purchases()
  RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS \$\$
  BEGIN
    INSERT INTO public.rotinas_executadas (rotina) VALUES ('attribute_purchases');
    RETURN jsonb_build_object('ok', true);
  END \$\$;
`;

before(() => {
  const r = docker(['run', '-d', '--rm', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=pw', IMAGE]);
  assert.equal(r.status, 0, `docker run falhou: ${r.stderr}`);
});

after(() => {
  docker(['rm', '-f', '-v', CONTAINER]);
});

function dormir(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// O `pg_isready` responde durante o initdb; duas consultas reais seguidas provam o servidor definitivo.
function iniciarBanco() {
  let pronto = 0;
  for (let i = 0; i < 90 && pronto < 2; i += 1) {
    if (psql('SELECT 1').status === 0) pronto += 1;
    else { pronto = 0; dormir(1000); }
  }
  assert.ok(pronto >= 2, 'postgres descartavel nao ficou pronto de forma estavel');
}

test('X036 r2 — monta a base e aplica a migration', () => {
  iniciarBanco();
  const pre = psql(PRE_SQL);
  assert.equal(pre.status, 0, `preparo falhou: ${pre.stderr || pre.stdout}`);
  const mig = psql(novaSql);
  assert.equal(mig.status, 0, `migration falhou: ${mig.stderr || mig.stdout}`);
  // Reaplicar tem de ser inofensivo (CREATE OR REPLACE + REVOKE/GRANT idempotentes).
  const denovo = psql(novaSql);
  assert.equal(denovo.status, 0, `migration nao e reaplicavel: ${denovo.stderr || denovo.stdout}`);
});

test('X036 r2 — job da edge nao e carimbado e sai como "sem rotina mapeada"', () => {
  json('SELECT public.talkx_run_data_jobs(false)');
  const carimbo = psqlOk(
    `SELECT (now() - last_finished_at) < interval '5 minutes' FROM public.talkx_data_jobs WHERE job = 'sync_contact_attributes'`,
  );
  assert.equal(carimbo, 'f', 'sync_contact_attributes foi carimbado por um job que nao executa');

  const resumo = json('SELECT public.talkx_run_data_jobs(false)');
  const sync = resumo.jobs.find((j) => j.job === 'sync_contact_attributes');
  assert.equal(sync.executou, false, `sync_contact_attributes executou: ${JSON.stringify(sync)}`);
  assert.match(String(sync.motivo), /sem rotina mapeada/, `motivo inesperado: ${sync.motivo}`);
});

test('X036 r2 — job que executa continua carimbando e roda a rotina uma vez', () => {
  // O teste anterior ja drenou os jobs vencidos: vence-os de novo para provar o ciclo seguinte.
  psqlOk(`UPDATE public.talkx_data_jobs SET last_started_at = NULL WHERE job IN ('recompute_purchase_metrics', 'attribute_purchases')`);
  psqlOk('TRUNCATE public.rotinas_executadas');
  const resumo = json('SELECT public.talkx_run_data_jobs(false)');
  const rfm = resumo.jobs.find((j) => j.job === 'recompute_purchase_metrics');
  const atrib = resumo.jobs.find((j) => j.job === 'attribute_purchases');
  assert.equal(rfm.executou, true, `RFM nao executou: ${JSON.stringify(rfm)}`);
  assert.equal(atrib.executou, true, `attribute_purchases nao executou: ${JSON.stringify(atrib)}`);
  assert.equal(
    psqlOk(`SELECT count(*) FROM public.rotinas_executadas WHERE rotina = 'recompute_purchase_metrics'`),
    '1',
  );
  assert.equal(
    psqlOk(`SELECT count(*) FROM public.rotinas_executadas WHERE rotina = 'attribute_purchases'`),
    '1',
  );
  assert.equal(
    psqlOk(`SELECT last_finished_at IS NOT NULL FROM public.talkx_data_jobs WHERE job = 'recompute_purchase_metrics'`),
    't',
    'job executado precisa registrar o fim',
  );

  // Intervalo respeitado: segunda chamada no mesmo ciclo nao reexecuta.
  const segundo = json('SELECT public.talkx_run_data_jobs(false)');
  assert.equal(segundo.jobs.find((j) => j.job === 'recompute_purchase_metrics').executou, false);
});

test('X036 r2 — job desabilitado nao e carimbado', () => {
  psqlOk(`UPDATE public.talkx_data_jobs SET last_started_at = NULL, last_finished_at = NULL WHERE job = 'desligado'`);
  json('SELECT public.talkx_run_data_jobs(true)');
  assert.equal(
    psqlOk(`SELECT last_started_at IS NULL AND last_finished_at IS NULL FROM public.talkx_data_jobs WHERE job = 'desligado'`),
    't',
    'job desabilitado recebeu carimbo',
  );
});

test('X036 r2 — anon/authenticated nao chamam o despachante; service_role pode', () => {
  for (const papel of ['anon', 'authenticated']) {
    const r = psql('SELECT public.talkx_run_data_jobs(false)', { comoRole: papel });
    assert.notEqual(r.status, 0, `${papel} conseguiu executar o despachante`);
    assert.match(String(r.stderr), /permission denied/i, `erro inesperado para ${papel}: ${r.stderr}`);
  }
  const ok = psql('SELECT public.talkx_run_data_jobs(false)', { comoRole: 'service_role' });
  assert.equal(ok.status, 0, `service_role deveria executar: ${ok.stderr}`);
});
