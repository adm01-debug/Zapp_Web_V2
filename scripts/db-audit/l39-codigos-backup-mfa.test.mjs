// L-39 — codigos de backup do 2FA (mfa_backup_codes + RPCs).
//
// Como rodar (a partir da raiz do repo):
//   node --test scripts/db-audit/l39-codigos-backup-mfa.test.mjs
//
// Sobe um Postgres descartavel e prova, sobre o banco de verdade:
//   A. a migration aplica sobre a base montada;
//   B. gerar grava 10 hashes bcrypt (nada em claro no banco);
//   C. consumir um codigo valido devolve true, decrementa o saldo e queima o codigo;
//   D. reusar o mesmo codigo devolve false (um codigo, uma entrada);
//   E. codigo errado devolve false e nao consome nada;
//   F. gerar um lote novo revoga o anterior (o codigo antigo deixa de entrar);
//   G. a conta B nao consegue usar o codigo da conta A;
//   H. anon (sem sessao) e recusado e authenticated nao le a tabela direto.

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
const CONTAINER = `zapp-v2-l39-backup-${process.pid}`;
const IMAGE = process.env.L39_TEST_POSTGRES_IMAGE || process.env.POSTGRES_TEST_IMAGE || 'postgres:17-alpine';

const novas = readdirSync(MIGRATIONS_DIR).filter((f) => /_l39_codigos_backup_mfa\.sql$/.test(f));
assert.equal(
  novas.length, 1,
  `esperada exatamente 1 migration *_l39_codigos_backup_mfa.sql, achei: ${novas.join(', ') || 'nenhuma'}`,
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

const USUARIO_A = '22222222-2222-4222-8222-222222222222';
const USUARIO_B = '33333333-3333-4333-8333-333333333333';

const PRE_SQL = `
-- Roles sao do CLUSTER, nao do banco isolado do shim: quando todos rodam no mesmo step os
-- arquivos rodam em paralelo e outro teste pode ter criado o mesmo role.
DO \$\$ BEGIN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
  LANGUAGE sql STABLE AS \$\$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;

CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
INSERT INTO auth.users (id, email) VALUES
  ('${USUARIO_A}', 'a@example.com'),
  ('${USUARIO_B}', 'b@example.com');
`;

const CODIGOS = Array.from({ length: 10 }, (_, i) => `TEST-${String(i).padStart(4, '0')}`);
const ARRAY_SQL = `ARRAY[${CODIGOS.map((c) => `'${c}'`).join(',')}]::text[]`;

function gerar(usuario, codigos = CODIGOS) {
  const arr = `ARRAY[${codigos.map((c) => `'${c}'`).join(',')}]::text[]`;
  return psqlOk(
    `SELECT gerados || '|' || restantes FROM public.mfa_gerar_codigos_backup(${arr});`,
    { comoRole: 'authenticated', comoUsuario: usuario },
  );
}

function consumir(usuario, codigo) {
  return psqlOk(
    `SELECT ok || '|' || restantes FROM public.mfa_consumir_codigo_backup('${codigo}');`,
    { comoRole: 'authenticated', comoUsuario: usuario },
  );
}

function restantes(usuario) {
  return psqlOk(`SELECT public.mfa_backup_restantes();`, {
    comoRole: 'authenticated',
    comoUsuario: usuario,
  });
}

before(() => {
  const r = docker(['run', '-d', '--rm', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=pw', IMAGE]);
  assert.equal(r.status, 0, `docker run falhou: ${r.stderr}`);
});

after(() => {
  docker(['rm', '-f', '-v', CONTAINER]);
  // O `remove` do docker-shim apaga o banco, mas no CI o psql do teste chegou a
  // falhar com "role \"authenticated\" does not exist" nos testes seguintes ao A
  // da PR #4002: um initdb ainda em andamento no CLUSTER compartilhado segura a
  // conclusao do `rm`. Uma consulta depois da limpeza espera o servidor terminar
  // de responder; no banco ja removido ela falha em silencio sem mascarar nada.
  psql('SELECT count(*) FROM pg_roles');
});

// O `pg_isready` responde durante o initdb, no socket temporario que o proprio
// initdb apaga logo depois; o psql que chega nesse intervalo morre com
// "connection to server on socket ... failed". Exigir duas consultas reais
// seguidas garante que o servidor definitivo esta de pe.
function dormir(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// O `docker exec` sai 0 mas o servidor ainda esta em initdb: no CI o script de
// entrada da imagem roda uma segunda instancia que fica de pe no socket Unix e
// e derrubada logo depois. "SELECT 1" responde nesse intervalo e o psql seguinte
// morre com "connection to server on socket ... failed" -- foi assim que o teste
// A falhou na PR #4002, com o log mostrando esse psql imediatamente apos o
// IA-118 passar. Ler o catalogo do usuario resolve so quando o initdb terminou
// de criar o cluster de verdade; exigir duas respostas seguidas cobre o reinicio.
function iniciarBanco() {
  let pronto = 0;
  for (let i = 0; i < 90 && pronto < 2; i += 1) {
    const r = psql('SELECT count(*) FROM pg_roles');
    if (r.status === 0 && /^\d+$/.test(r.stdout.trim())) pronto += 1;
    else { pronto = 0; dormir(1000); }
  }
  assert.ok(pronto >= 2, 'postgres descartavel nao ficou pronto de forma estavel');
}

test('A — aplica a migration sobre a base montada', () => {
  iniciarBanco();
  const pre = psql(PRE_SQL);
  assert.equal(pre.status, 0, `preparo falhou: ${pre.stderr || pre.stdout}`);
  const mig = psql(novaSql);
  assert.equal(mig.status, 0, `migration falhou: ${mig.stderr || mig.stdout}`);
});

test('B — gerar grava 10 hashes bcrypt e nenhum codigo em claro', () => {
  assert.equal(gerar(USUARIO_A), '10|10');
  const qtd = psqlOk(`SELECT count(*) FROM public.mfa_backup_codes WHERE user_id = '${USUARIO_A}';`);
  assert.equal(qtd, '10');
  const comClaro = psqlOk(
    `SELECT count(*) FROM public.mfa_backup_codes
      WHERE user_id = '${USUARIO_A}' AND (code_hash LIKE 'TEST-%' OR length(code_hash) < 50);`,
  );
  assert.equal(comClaro, '0', 'nenhum hash pode conter o codigo nem ter tamanho de texto claro');
  const distintos = psqlOk(
    `SELECT count(DISTINCT code_hash) FROM public.mfa_backup_codes WHERE user_id = '${USUARIO_A}';`,
  );
  assert.equal(distintos, '10', 'bcrypt precisa de salt (hashes distintos para o mesmo valor)');
  assert.equal(restantes(USUARIO_A), '10');
});

test('C — codigo valido entra e queima', () => {
  assert.equal(consumir(USUARIO_A, CODIGOS[3]), 'true|9');
  assert.equal(restantes(USUARIO_A), '9');
});

test('D — o mesmo codigo nao entra duas vezes', () => {
  assert.equal(consumir(USUARIO_A, CODIGOS[3]), 'false|9');
  assert.equal(restantes(USUARIO_A), '9');
});

test('E — codigo errado devolve false sem consumir saldo', () => {
  assert.equal(consumir(USUARIO_A, 'ZZZZ-ZZZZ'), 'false|9');
  assert.equal(consumir(USUARIO_A, 'TEST'), 'false|9');
  assert.equal(restantes(USUARIO_A), '9');
});

test('F — lote novo revoga o anterior', () => {
  // Lote de valores DIFERENTES: reenviar os mesmos codigos nao provaria a revogacao.
  const loteNovo = CODIGOS.map((c) => c.replace('TEST', 'NOVO'));
  assert.equal(gerar(USUARIO_A, loteNovo), '10|10');
  assert.equal(consumir(USUARIO_A, CODIGOS[4]), 'false|10', 'codigo do lote antigo nao pode mais entrar');
  assert.equal(consumir(USUARIO_A, loteNovo[4]), 'true|9', 'o codigo do lote novo entra');
  // 9, nao 10: o codigo consumido em C ja estava queimado e nao entra na revogacao.
  assert.equal(
    psqlOk(`SELECT count(*) FROM public.mfa_backup_codes WHERE user_id = '${USUARIO_A}' AND revoked_at IS NOT NULL;`),
    '9',
    'o lote antigo fica registrado como revogado (nao e apagado)',
  );
});

test('G — a conta B nao usa o codigo da conta A', () => {
  const codigosB = Array.from({ length: 5 }, (_, i) => `BBBB-${String(i).padStart(4, '0')}`);
  assert.equal(gerar(USUARIO_B, codigosB), '5|5');
  assert.equal(consumir(USUARIO_B, CODIGOS[0]), 'false|5');
  // O lote vivo agora e o NOVO (F revogou o TEST): e esse que tem de entrar.
  const codigoVivo = CODIGOS[0].replace('TEST', 'NOVO');
  const antes = Number(restantes(USUARIO_A));
  const [ok, depois] = consumir(USUARIO_A, codigoVivo).split('|');
  assert.equal(ok, 'true');
  assert.equal(Number(depois), antes - 1);
});

test('H — anon e recusado e authenticated nao le a tabela direto', () => {
  const semSessao = psqlErro(`SELECT public.mfa_backup_restantes();`, { comoRole: 'authenticated' });
  assert.match(semSessao, /not_authenticated|permission denied/i);

  const erroAnon = psqlErro(`SELECT public.mfa_gerar_codigos_backup(${ARRAY_SQL});`, { comoRole: 'anon' });
  assert.match(erroAnon, /permission denied/i);

  const erroLeitura = psqlErro(`SELECT count(*) FROM public.mfa_backup_codes;`, {
    comoRole: 'authenticated',
    comoUsuario: USUARIO_A,
  });
  assert.match(erroLeitura, /permission denied|nenhuma politica|no policy/i);
});

test('I — quantidade fora da faixa e codigo curto sao recusados', () => {
  const poucos = psqlErro(
    `SELECT public.mfa_gerar_codigos_backup(ARRAY['AAAA-0001','AAAA-0002','AAAA-0003']::text[]);`,
    { comoRole: 'authenticated', comoUsuario: USUARIO_A },
  );
  assert.match(poucos, /quantidade_invalida/);

  const curto = psqlErro(
    `SELECT public.mfa_gerar_codigos_backup(ARRAY['AB','CD','EF','GH','IJ']::text[]);`,
    { comoRole: 'authenticated', comoUsuario: USUARIO_A },
  );
  assert.match(curto, /codigo_invalido/);
});
