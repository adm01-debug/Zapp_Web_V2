// IA-118 — recorte "expediente" da consulta gerencial (managerial_shift_window).
//
// Como rodar (a partir da raiz do repo):
//   node --test scripts/db-audit/ia118-expediente-gerencial.test.mjs
//
// Sobe um Postgres descartável e prova:
//   A. conexão conectada com horário do dia -> janela do dia (abertura mais cedo,
//      fechamento mais tarde) e is_open_now coerente;
//   B. janela que vira a noite (18:00 -> 02:00) fecha no dia seguinte em vez de nunca;
//   C. sem configuração para o dia -> dia inteiro (mesma regra de is_within_business_hours);
//   D. dia marcado fechado em todas as janelas -> nenhuma linha (o front declara "não medido");
//   E. conexão desconectada não participa da régua;
//   F. chamador sem sessão (anon) é recusado; authenticated e service_role passam.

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
const CONTAINER = `zapp-v2-ia118-expediente-${process.pid}`;
const IMAGE = process.env.IA118_TEST_POSTGRES_IMAGE || process.env.POSTGRES_TEST_IMAGE || 'postgres:17-alpine';

const novas = readdirSync(MIGRATIONS_DIR).filter((f) => /_ia118_expediente_gerencial\.sql$/.test(f));
assert.equal(
  novas.length, 1,
  `esperada exatamente 1 migration *_ia118_expediente_gerencial.sql, achei: ${novas.join(', ') || 'nenhuma'}`,
);
const novaSql = readFileSync(join(MIGRATIONS_DIR, novas[0]), 'utf8');

function docker(args, opts = {}) {
  return spawnSync(DOCKER, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, ...opts });
}

function psql(sql, { comoUsuario = null, comoRole = null } = {}) {
  const cabecalho = [
    comoRole ? `SET ROLE ${comoRole};` : '',
    comoUsuario ? `SELECT set_config('request.jwt.claim.sub', '${comoUsuario}', false);` : '',
  ].join('\n');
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

function psqlErro(sql, opts) {
  const r = psql(sql, opts);
  assert.notEqual(r.status, 0, `esperava erro, veio sucesso: ${r.stdout}`);
  return String(r.stderr || '');
}

const USUARIO = '11111111-1111-4111-8111-111111111111';
const PERFIL = '9a000000-0000-4000-8000-000000000001';
const CONEXAO_A = 'bb000000-0000-4000-8000-000000000001';
const CONEXAO_B = 'bb000000-0000-4000-8000-000000000002';
const CONEXAO_FORA = 'bb000000-0000-4000-8000-000000000003';

const PRE_SQL = `
-- Roles sao do CLUSTER, nao do banco isolado do shim: quando todos rodam no mesmo step os
-- arquivos rodam em paralelo e outro teste pode ter criado o mesmo role.
DO \$\$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, name text);
CREATE TABLE public.user_roles (user_id uuid NOT NULL, role text NOT NULL);

-- mesma decisao de producao: sem JWT e contexto interno; com JWT exige perfil.
CREATE OR REPLACE FUNCTION public.secd_caller_ok(p_subject_user_id uuid, p_admin_only boolean)
  RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT CASE
             WHEN auth.uid() IS NULL THEN true
             WHEN EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('admin','supervisor')) THEN true
             WHEN p_admin_only THEN false
             WHEN p_subject_user_id IS NULL THEN EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.user_id = auth.uid())
             ELSE p_subject_user_id = auth.uid()
           END
  $$;

CREATE TABLE public.whatsapp_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'connected'
);
CREATE TABLE public.business_hours (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  whatsapp_connection_id uuid NOT NULL REFERENCES public.whatsapp_connections(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  is_open BOOLEAN DEFAULT true,
  open_time TIME DEFAULT '09:00:00',
  close_time TIME DEFAULT '18:00:00',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(whatsapp_connection_id, day_of_week)
);

INSERT INTO public.profiles (id, user_id, name) VALUES ('${PERFIL}', '${USUARIO}', 'Supervisor');
INSERT INTO public.whatsapp_connections (id, name, status) VALUES
  ('${CONEXAO_A}', 'Comercial', 'connected'),
  ('${CONEXAO_B}', 'Suporte', 'connected'),
  ('${CONEXAO_FORA}', 'Desligada', 'disconnected');
`;

const HOJE_DOW = `(EXTRACT(DOW FROM (now() AT TIME ZONE 'America/Sao_Paulo')::date)::int)`;

function limparHorarios() {
  psqlOk(`DELETE FROM public.business_hours;`);
}

function horario(conexao, dow, aberto, inicio, fim) {
  psqlOk(
    `INSERT INTO public.business_hours (whatsapp_connection_id, day_of_week, is_open, open_time, close_time)
     VALUES ('${conexao}', ${dow}, ${aberto}, '${inicio}', '${fim}');`,
  );
}

// O `rm` do docker-shim dropa os papeis criados depois do snapshot, inclusive
// anon/authenticated/service_role que este teste cria. O `rm` seguinte e um
// `CREATE DATABASE` de outro contrato: o psql chega antes do initdb terminar e
// o "SELECT 1" responde no socket temporario. O CREATE ROLE seguinte morre com
// "role anon does not exist" (visto na PR #4474). Exigir o catalogo de papeis
// respondendo duas vezes seguidas garante o servidor definitivo de pe.
function iniciarBanco() {
  let pronto = 0;
  for (let i = 0; i < 90 && pronto < 2; i += 1) {
    const r = docker(
      ['exec', '-i', CONTAINER, 'psql', '-X', '-qAt', '-U', 'postgres', '-d', 'postgres', '-c',
       'SELECT count(*) FROM pg_roles'],
    );
    if (r.status === 0 && /^\d+$/.test(String(r.stdout).trim())) pronto += 1;
    else { pronto = 0; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000); }
  }
  assert.ok(pronto >= 2, 'postgres descartavel nao ficou pronto de forma estavel');
}

before(() => {
  const r = docker(['run', '-d', '--rm', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=pw', IMAGE]);
  assert.equal(r.status, 0, `docker run falhou: ${r.stderr}`);
  iniciarBanco();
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
    if (psql('SELECT count(*) FROM pg_roles').status === 0) pronto += 1;
    else { pronto = 0; dormir(1000); }
  }
  assert.ok(pronto >= 2, 'postgres descartavel nao ficou pronto de forma estavel');
}

test('IA-118 — aplica a migration sobre a base montada', () => {
  iniciarBanco();
  const pre = psql(PRE_SQL);
  assert.equal(pre.status, 0, `preparo falhou: ${pre.stderr || pre.stdout}`);
  const mig = psql(novaSql);
  assert.equal(mig.status, 0, `migration falhou: ${mig.stderr || mig.stdout}`);
});

test('A — união das conexões conectadas: abre na mais cedo, fecha na mais tarde', () => {
  limparHorarios();
  horario(CONEXAO_A, HOJE_DOW, 'true', '09:00', '18:00');
  horario(CONEXAO_B, HOJE_DOW, 'true', '08:00', '20:00');
  const linha = psqlOk(
    `SELECT to_char(opens_at AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') || '|' ||
            to_char(closes_at AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI')
       FROM public.managerial_shift_window();`,
    { comoRole: 'authenticated', comoUsuario: USUARIO },
  );
  assert.equal(linha, '08:00|20:00', `janela da união errada: ${linha}`);
});

test('B — janela que vira a noite fecha no dia seguinte', () => {
  limparHorarios();
  horario(CONEXAO_A, HOJE_DOW, 'true', '18:00', '02:00');
  const linha = psqlOk(
    `SELECT to_char(opens_at AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') || '|' ||
            to_char(closes_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM HH24:MI') || '|' ||
            (closes_at > opens_at)::text
       FROM public.managerial_shift_window();`,
    { comoRole: 'authenticated', comoUsuario: USUARIO },
  );
  const [inicio, fim, ordem] = linha.split('|');
  assert.equal(inicio, '18:00');
  assert.equal(ordem, 'true', 'fechamento precisa ficar depois da abertura');
  assert.match(fim, /^\d{2}\/\d{2} 02:00$/, `fechamento deveria cair no dia seguinte: ${fim}`);
});

test('C — dia sem configuração em nenhuma conexão conectada = dia inteiro', () => {
  limparHorarios();
  const linha = psqlOk(
    `SELECT (closes_at - opens_at)::text || '|' || is_open_now::text FROM public.managerial_shift_window();`,
    { comoRole: 'authenticated', comoUsuario: USUARIO },
  );
  assert.equal(linha, '1 day|true', 'sem configuração o sistema considera aberto o dia todo');
});

test('D — dia marcado fechado em todas as janelas não devolve linha', () => {
  limparHorarios();
  horario(CONEXAO_A, HOJE_DOW, 'false', '09:00', '18:00');
  horario(CONEXAO_B, HOJE_DOW, 'false', '09:00', '18:00');
  const n = psqlOk(`SELECT count(*) FROM public.managerial_shift_window();`, {
    comoRole: 'authenticated', comoUsuario: USUARIO,
  });
  assert.equal(n, '0', 'sem expediente hoje o front precisa receber vazio, não um horário inventado');
});

test('E — conexão desconectada não participa da régua', () => {
  limparHorarios();
  horario(CONEXAO_A, HOJE_DOW, 'true', '09:00', '18:00');
  horario(CONEXAO_FORA, HOJE_DOW, 'true', '06:00', '23:00');
  const linha = psqlOk(
    `SELECT to_char(opens_at AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI') || '|' ||
            to_char(closes_at AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI')
       FROM public.managerial_shift_window();`,
    { comoRole: 'authenticated', comoUsuario: USUARIO },
  );
  assert.equal(linha, '09:00|18:00');
});

test('F — anon é recusado; authenticated e service_role passam', () => {
  const erro = psqlErro(`SELECT count(*) FROM public.managerial_shift_window();`, { comoRole: 'anon' });
  assert.match(erro, /managerial_shift_window|permission denied/i);
  limparHorarios();
  const auth = psqlOk(`SELECT count(*) FROM public.managerial_shift_window();`, {
    comoRole: 'authenticated', comoUsuario: USUARIO,
  });
  assert.equal(auth, '1');
  const semPerfil = psqlErro(`SELECT count(*) FROM public.managerial_shift_window();`, {
    comoRole: 'authenticated', comoUsuario: '44444444-4444-4444-8444-444444444444',
  });
  assert.match(semPerfil, /42501|sessao de usuario/, 'usuário sem perfil não mede recorte gerencial');
  const servico = psqlOk(`SELECT count(*) FROM public.managerial_shift_window();`, { comoRole: 'service_role' });
  assert.equal(servico, '1');
});