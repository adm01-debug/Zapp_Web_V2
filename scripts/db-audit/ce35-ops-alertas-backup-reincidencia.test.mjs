// C-E35 — dois defeitos do monitor operacional (20261205200000):
//   1. `ops_health_snapshot` lia `pg_stat_archiver.archived_time` (a coluna e
//      `last_archived_time`); o handler de `undefined_column` escondia o erro e o alerta de
//      backup parado nunca disparava.
//   2. `ops_alert_check` fechava o alerta normalizado sem soltar o `dedupe_key`; o indice unico
//      descartava toda reincidencia (`on conflict do nothing`).
//
// PostgreSQL descartavel, com os ARQUIVOS REAIS de supabase/migrations/:
//   BLOCO A — so a 20261205200000: os dois defeitos existem.
//   BLOCO B — 20261227230000 aplicada: backup parado alarma, sinal reincidente avisa de novo,
//             linha presa pelo corpo antigo e liberada, ACL/SECURITY DEFINER/search_path iguais.
//
// A idade do ultimo WAL e controlada por `public.pg_stat_archiver`, criada com LIKE da view do
// proprio servidor (mesmos nomes de coluna) e que vence pg_catalog no search_path das funcoes.
//
// Roda com `node --test scripts/db-audit/ce35-ops-alertas-backup-reincidencia.test.mjs`
// (o db-guard.yml ja cobre `node --test scripts/db-audit/*.test.mjs`).
// Sem docker o teste FALHA — nunca sai pulado com codigo 0.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { resolverExecutavel } from '../lib/seguranca-processo.mjs';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const BASE = join(ROOT, 'supabase/migrations/20261205200000_ce35_alertas_operacionais_servidor.sql');
const FIX = join(ROOT, 'supabase/migrations/20261227230000_ce35_alerta_backup_wal_e_reincidencia.sql');
const CONTAINER = `zapp-v2-ce35-backup-${process.pid}`;
const DOCKER = resolverExecutavel('docker');
const PSQL = ['psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'];

const psql = (sql) =>
  execFileSync(DOCKER, ['exec', '-i', CONTAINER, ...PSQL], { input: sql, encoding: 'utf8' }).trim();

// Superficie minima que a 20261205200000 espera encontrar.
const PRE_SQL = `
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$;
do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role NOLOGIN; end if; end $guard$;
CREATE TABLE public.warroom_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_type text NOT NULL DEFAULT 'warning',
  title text NOT NULL,
  message text NOT NULL,
  source text,
  is_read boolean DEFAULT false,
  dedupe_key text,
  created_at timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX ux_warroom_alerts_dedupe_key
  ON public.warroom_alerts (dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE TABLE public.connection_health_logs (status text, checked_at timestamptz DEFAULT now());
`;

const CONTRATO_SQL = `
SELECT string_agg(concat_ws('|', proname, prosecdef, proconfig::text, proacl::text, prorettype::regtype), ';' ORDER BY proname)
  FROM pg_proc WHERE proname IN ('ops_health_snapshot', 'ops_alert_check');
`;

const stubArquivador = (minutos) => `
CREATE TABLE IF NOT EXISTS public.pg_stat_archiver (LIKE pg_catalog.pg_stat_archiver);
TRUNCATE public.pg_stat_archiver;
INSERT INTO public.pg_stat_archiver (last_archived_time) VALUES (now() - interval '${minutos} minutes');
`;

const rodada = () => JSON.parse(psql('SELECT public.ops_alert_check();'));
const limiar = (sinal, valor) =>
  psql(`UPDATE public.ops_alert_thresholds SET limiar = ${valor} WHERE sinal = '${sinal}';`);
const alertas = (sinal) =>
  psql(`SELECT count(*) FROM public.warroom_alerts WHERE title = (CASE '${sinal}'
    WHEN 'conexoes' THEN 'Conexoes do banco perto do limite'
    ELSE 'Backup do banco (WAL) parado' END);`);

test('C-E35: alerta de backup dispara e sinal reincidente volta a avisar', { timeout: 300000 }, async (t) => {
  const info = spawnSync(DOCKER, ['info'], { encoding: 'utf8' });
  assert.equal(info.status, 0, `docker indisponivel — o ensaio nao pode ser pulado: ${info.stderr ?? ''}`);

  try {
    execFileSync(DOCKER, ['run', '--rm', '-d', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=test_only', 'postgres:17-alpine']);
    let pronto = 0;
    for (let i = 0; i < 90 && pronto < 2; i += 1) {
      const r = spawnSync(DOCKER, ['exec', CONTAINER, ...PSQL, '-c', 'SELECT 1'], { encoding: 'utf8' });
      pronto = r.status === 0 ? pronto + 1 : 0;
      if (pronto < 2) await new Promise((ok) => setTimeout(ok, 1000));
    }
    assert.ok(pronto >= 2, 'PostgreSQL descartavel nao ficou pronto de forma estavel');

    psql(PRE_SQL);
    psql(readFileSync(BASE, 'utf8'));
    psql(`UPDATE public.ops_alert_thresholds SET habilitado = (sinal IN ('backup', 'conexoes'));`);
    limiar('conexoes', 1000000);
    const contratoAntes = psql(CONTRATO_SQL);

    await t.test('A: defeito — WAL parado ha 300 min nao alarma', () => {
      psql(stubArquivador(300));
      const r = rodada();
      assert.equal(r.snapshot.minutos_sem_wal, null);
      assert.deepEqual(r.criados, []);
    });

    await t.test('A: defeito — sinal que normalizou nunca mais avisa', () => {
      limiar('conexoes', 0);
      assert.deepEqual(rodada().criados, ['conexoes']);
      limiar('conexoes', 1000000);
      assert.deepEqual(rodada().resolvidos, ['conexoes']);
      limiar('conexoes', 0);
      assert.deepEqual(rodada().criados, []);
      limiar('conexoes', 1000000);
    });

    // Sem o arquivo da correcao os passos abaixo falham: e a prova de que o verde vem dele.
    if (existsSync(FIX)) psql(readFileSync(FIX, 'utf8'));

    await t.test('B: a linha presa pelo corpo antigo e liberada e o sinal reabre', () => {
      psql(stubArquivador(1));
      assert.deepEqual(rodada().resolvidos, ['conexoes']);
      limiar('conexoes', 0);
      assert.deepEqual(rodada().criados, ['conexoes']);
      assert.equal(alertas('conexoes'), '2');
    });

    await t.test('B: lido pela pessoa com o problema ativo nao duplica', () => {
      psql(`UPDATE public.warroom_alerts SET is_read = true;`);
      assert.deepEqual(rodada().criados, []);
      assert.equal(alertas('conexoes'), '2');
    });

    await t.test('B: lido e depois normalizado tambem reabre na reincidencia', () => {
      limiar('conexoes', 1000000);
      assert.deepEqual(rodada().resolvidos, ['conexoes']);
      assert.deepEqual(rodada().resolvidos, []);
      limiar('conexoes', 0);
      assert.deepEqual(rodada().criados, ['conexoes']);
      assert.equal(alertas('conexoes'), '3');
      limiar('conexoes', 1000000);
      rodada();
    });

    await t.test('B: WAL parado alarma, fecha quando volta e reabre', () => {
      psql(stubArquivador(300));
      const parado = rodada();
      assert.ok(parado.snapshot.minutos_sem_wal >= 300);
      assert.deepEqual(parado.criados, ['backup']);
      psql(stubArquivador(1));
      assert.deepEqual(rodada().resolvidos, ['backup']);
      psql(stubArquivador(300));
      assert.deepEqual(rodada().criados, ['backup']);
      assert.equal(alertas('backup'), '2');
    });

    await t.test('B: le a view real do servidor sem erro de coluna', () => {
      psql('DROP TABLE public.pg_stat_archiver;');
      const snap = JSON.parse(psql('SELECT public.ops_health_snapshot();'));
      assert.ok('minutos_sem_wal' in snap);
    });

    await t.test('B: assinatura, SECURITY DEFINER, search_path e grants iguais', () => {
      assert.equal(psql(CONTRATO_SQL), contratoAntes);
      for (const role of ['anon', 'authenticated']) {
        for (const fn of ['ops_health_snapshot', 'ops_alert_check']) {
          assert.equal(psql(`SELECT has_function_privilege('${role}', 'public.${fn}()', 'EXECUTE');`), 'f');
        }
      }
    });
  } finally {
    spawnSync(DOCKER, ['rm', '-f', '-v', CONTAINER]);
  }
});
