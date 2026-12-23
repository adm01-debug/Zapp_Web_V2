// LGPD-1 (continuacao) — o gatilho de conteudo das mensagens recusava o proprio expurgo.
//
// Medido no banco oficial (tnnnlkbymytvtqngbbqh) em 06/12/2026, ja com a 20261204160000
// aplicada: chamando `public.lgpd_purge_por_prazo` como chamador privilegiado, num ensaio com
// rollback forcado, a etapa 1 (esvaziar o texto da mensagem vencida) e recusada com 42501
// `message_content_edit_requires_rpc`, enquanto as etapas 3 (contatos) e 4 (notas) passam.
// Como a etapa 1 estoura, a funcao inteira aborta: os tres jobs de retencao trocariam
// `service_role_required` por `message_content_edit_requires_rpc` e seguiriam com zero sucesso.
//
// Causa: `lgpd_purge_por_prazo` e SECURITY DEFINER com dono `postgres`, entao `current_user`
// dentro dela e 'postgres'; o bloco de conteudo de `guard_message_immutable_columns`
// (20261011151650) so libera o tombstone do soft delete ou `postgres` COM a marca de sessao
// `app.edit_message_rpc = 'on'` — o expurgo nao e nenhum dos dois.
//
// Roteiro no MESMO PostgreSQL descartavel, sempre com os ARQUIVOS REAIS do repositorio:
//   BLOCO A — gatilho da 20261011151650 ativo: a chamada do pg_cron estoura 42501
//             `message_content_edit_requires_rpc` e NADA e expurgado (nem contato, nem
//             mensagem), provando que uma etapa recusada derruba a funcao inteira.
//   BLOCO B — 20261204200000 aplicada: a MESMA chamada passa, esvazia a mensagem vencida,
//             preserva a recente e anonimiza o contato vencido; e as protecoes que o gatilho
//             existe para dar continuam todas de pe (authenticated nao reescreve texto, nao
//             desfaz is_deleted, nao muda coluna de identidade; reescrever mensagem JA
//             expurgada segue proibido; tombstone com outro texto segue proibido; a RPC
//             edit_message continua sendo o unico caminho de edicao de verdade).
//   BLOCO C — corpo da 20261011151650 reaplicado (rollback): o expurgo volta a ser recusado,
//             provando que o verde do BLOCO B vem da correcao e nao do ambiente.
//
// Roda com `node --test scripts/db-audit/lgpd-purge-gatilho-mensagens.test.mjs`.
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
const MIGRATION_EXPURGO = join(ROOT, 'supabase/migrations/20261128190000_lgpd1_expurgo_por_prazo.sql');
const MIGRATION_GUARDA_CRON = join(ROOT, 'supabase/migrations/20261204160000_lgpd1_guarda_aceita_cron.sql');
const MIGRATION_GATILHO = join(ROOT, 'supabase/migrations/20261011151650_edit_message_rpc.sql');
const MIGRATION_FIX = join(ROOT, 'supabase/migrations/20261204200000_lgpd1_gatilho_aceita_expurgo.sql');
const CONTAINER = `zapp-v2-lgpd-gatilho-${process.pid}`;
const IMAGE = process.env.ZAPP_DB_AUDIT_POSTGRES_IMAGE || 'postgres:17-alpine';
const DOCKER = resolverExecutavel('docker');
const PSQL = ['exec', CONTAINER, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'];

const CONTATO_VELHO = 'aaaaaaaa-0000-0000-0000-000000000001';
const CONTATO_NOVO = 'aaaaaaaa-0000-0000-0000-000000000002';
const MSG_VENCIDA = 'bbbbbbbb-0000-0000-0000-000000000001';
const MSG_RECENTE = 'bbbbbbbb-0000-0000-0000-000000000002';
const TOMBSTONE_LGPD = '[mensagem expurgada por prazo de retencao]';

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

/** Extrai VERBATIM um bloco `CREATE OR REPLACE FUNCTION <nome>...$...$;` de uma migration real. */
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

/**
 * Superficie minima e fiel. A tabela `messages` traz as colunas que o gatilho le
 * (content, sender, created_at, external_id, contact_id, agent_id, is_deleted); `anonymized_at`
 * NAO entra aqui porque quem a cria e a 20261128190000.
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
  agent_id uuid,
  sender text NOT NULL DEFAULT 'contact',
  content text NOT NULL DEFAULT '',
  caption text,
  media_url text,
  external_id text,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.messages TO authenticated, service_role;

CREATE TABLE public.contact_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.contacts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.talkx_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text
);

-- Contato vencido (3 anos) com UMA mensagem vencida: o expurgo tem de esvaziar a mensagem
-- (etapa 1) e, com isso liberado, anonimizar o contato (etapa 3). Um segundo contato recente
-- com mensagem de ontem prova que o expurgo nao passa do prazo.
INSERT INTO public.contacts (id, name, phone, email, created_at)
VALUES ('${CONTATO_VELHO}', 'Cliente Antigo', '5511999990000', 'antigo@exemplo.com', now() - interval '1200 days'),
       ('${CONTATO_NOVO}', 'Cliente Novo', '5511888880000', 'novo@exemplo.com', now() - interval '10 days');

INSERT INTO public.messages (id, contact_id, content, created_at)
VALUES ('${MSG_VENCIDA}', '${CONTATO_VELHO}', 'dado pessoal de 3 anos atras', now() - interval '1100 days'),
       ('${MSG_RECENTE}', '${CONTATO_NOVO}', 'mensagem de ontem', now() - interval '1 day');
`;

/** Volta a base ao estado de entrada do expurgo, para cada bloco medir o mesmo trabalho. */
const RESET_ESTADO = `
SET session_replication_role = replica;
UPDATE public.messages SET content='dado pessoal de 3 anos atras', media_url=NULL, anonymized_at=NULL, is_deleted=false WHERE id='${MSG_VENCIDA}';
UPDATE public.messages SET content='mensagem de ontem', media_url=NULL, anonymized_at=NULL, is_deleted=false WHERE id='${MSG_RECENTE}';
UPDATE public.contacts SET name='Cliente Antigo', phone='5511999990000', email='antigo@exemplo.com', anonymized_at=NULL WHERE id='${CONTATO_VELHO}';
UPDATE public.contacts SET name='Cliente Novo', phone='5511888880000', email='novo@exemplo.com', anonymized_at=NULL WHERE id='${CONTATO_NOVO}';
SET session_replication_role = origin;
`;

test('LGPD-1: o gatilho de conteudo deixa o expurgo por prazo rodar (Postgres descartavel)', { timeout: 300000 }, async () => {
  const info = spawnSync(DOCKER, ['info'], { encoding: 'utf8' });
  assert.equal(info.status, 0, `docker indisponivel — o ensaio nao pode ser pulado: ${info.stderr ?? ''}`);

  const tmp = mkdtempSync(join(tmpdir(), 'lgpd-gatilho-'));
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

    psqlSql(extrairFuncao(MIGRATION_HELPER, 'public.is_privileged_contact_caller()'));
    psqlFile(MIGRATION_EXPURGO);
    psqlFile(MIGRATION_GUARDA_CRON);
    pass('expurgo + guarda do cron aplicados (20261128190000 + 20261204160000)');

    // Sem o gatilho, o expurgo do cron funciona — e o ponto de partida honesto do ensaio.
    expectValue(
      'base: sem o gatilho de conteudo, a chamada do cron ja expurgava',
      TOMBSTONE_LGPD,
      `${CHAMADA_DO_CRON}; SELECT content FROM public.messages WHERE id='${MSG_VENCIDA}'`,
    );
    psqlSql(RESET_ESTADO);

    // ─── BLOCO A: o gatilho real recusa o expurgo ───────────────────────────
    console.log('── BLOCO A: gatilho da 20261011151650 ativo ──');
    const gatilhoOriginal = extrairFuncao(MIGRATION_GATILHO, 'public.guard_message_immutable_columns()');
    const textoGatilho = readFileSync(MIGRATION_GATILHO, 'utf8');
    assert.ok(
      textoGatilho.includes('BEFORE UPDATE OF content, sender, created_at, external_id, contact_id, agent_id, is_deleted'),
      'o evento do gatilho mudou na 20261011151650 — revise este ensaio',
    );
    psqlSql(`${gatilhoOriginal}
CREATE TRIGGER trg_guard_message_immutable_columns
BEFORE UPDATE OF content, sender, created_at, external_id, contact_id, agent_id, is_deleted
ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.guard_message_immutable_columns();`);
    pass('gatilho real montado a partir do arquivo da 20261011151650');

    expectError(
      'A: DEFEITO — a chamada do pg_cron estoura message_content_edit_requires_rpc',
      'message_content_edit_requires_rpc',
      CHAMADA_DO_CRON,
    );
    expectError('A: DEFEITO — e o SQLSTATE e 42501', '42501', CHAMADA_DO_CRON);
    expectValue(
      'A: a mensagem vencida segue com o dado pessoal (nada foi expurgado)',
      'dado pessoal de 3 anos atras',
      `SELECT content FROM public.messages WHERE id='${MSG_VENCIDA}'`,
    );
    expectValue(
      'A: e o contato vencido tambem NAO foi anonimizado (a funcao inteira aborta)',
      'Cliente Antigo',
      `SELECT name FROM public.contacts WHERE id='${CONTATO_VELHO}'`,
    );

    // ─── BLOCO B: a correcao ────────────────────────────────────────────────
    console.log('── BLOCO B: 20261204200000 (excecao do expurgo no gatilho) ──');
    psqlFile(MIGRATION_FIX);
    pass('20261204200000 aplicada');

    expectValue(
      'B: a chamada do pg_cron passa e devolve o relatorio',
      '730',
      `${CHAMADA_DO_CRON} ->> 'retention_days_messages'`,
    );
    expectValue(
      'B: a mensagem vencida foi esvaziada com o tombstone de retencao',
      TOMBSTONE_LGPD,
      `SELECT content FROM public.messages WHERE id='${MSG_VENCIDA}'`,
    );
    expectValue(
      'B: e o carimbo de anonimizacao foi gravado na mesma linha',
      't',
      `SELECT anonymized_at IS NOT NULL FROM public.messages WHERE id='${MSG_VENCIDA}'`,
    );
    expectValue(
      'B: a mensagem recente ficou intacta',
      'mensagem de ontem',
      `SELECT content FROM public.messages WHERE id='${MSG_RECENTE}'`,
    );
    expectValue(
      'B: o contato vencido foi anonimizado (etapa 3 passou a ser alcancada)',
      'Contato anonimizado',
      `SELECT name FROM public.contacts WHERE id='${CONTATO_VELHO}'`,
    );
    expectValue(
      'B: o contato recente ficou intacto',
      'Cliente Novo',
      `SELECT name FROM public.contacts WHERE id='${CONTATO_NOVO}'`,
    );

    // ─── As protecoes que o gatilho existe para dar continuam de pe ─────────
    expectError(
      'B: controle — reescrever mensagem JA expurgada segue proibido (OLD.anonymized_at nao nulo)',
      'message_content_edit_requires_rpc',
      `RESET ALL; UPDATE public.messages SET content='outro texto', anonymized_at=now() WHERE id='${MSG_VENCIDA}'`,
    );
    expectError(
      'B: controle — texto arbitrario com carimbo de anonimizacao segue proibido',
      'message_content_edit_requires_rpc',
      `RESET ALL; UPDATE public.messages SET content='texto escolhido pelo atacante', anonymized_at=now() WHERE id='${MSG_RECENTE}'`,
    );
    expectError(
      'B: controle — o tombstone da LGPD sem o carimbo segue proibido',
      'message_content_edit_requires_rpc',
      `RESET ALL; UPDATE public.messages SET content='${TOMBSTONE_LGPD}' WHERE id='${MSG_RECENTE}'`,
    );
    expectError(
      'B: controle — authenticated nao reescreve texto, nem com o tombstone da LGPD',
      'message_content_edit_requires_rpc',
      `SET ROLE authenticated; UPDATE public.messages SET content='${TOMBSTONE_LGPD}', anonymized_at=now() WHERE id='${MSG_RECENTE}'`,
    );
    expectError(
      'B: controle — authenticated nao muda coluna de identidade',
      'message_immutable_columns_forbidden',
      `SET ROLE authenticated; UPDATE public.messages SET sender='agent' WHERE id='${MSG_RECENTE}'`,
    );
    psql(`SET session_replication_role = replica; UPDATE public.messages SET is_deleted=true WHERE id='${MSG_RECENTE}'`);
    expectError(
      'B: controle — authenticated nao desfaz is_deleted',
      'message_undelete_forbidden',
      `SET ROLE authenticated; UPDATE public.messages SET is_deleted=false WHERE id='${MSG_RECENTE}'`,
    );
    psql(`SET session_replication_role = replica; UPDATE public.messages SET is_deleted=false WHERE id='${MSG_RECENTE}'`);
    expectValue(
      'B: controle — o soft delete com o tombstone padrao continua liberado',
      '[Mensagem apagada]',
      `SET ROLE authenticated; UPDATE public.messages SET is_deleted=true, content='[Mensagem apagada]' WHERE id='${MSG_RECENTE}'; RESET ROLE; SELECT content FROM public.messages WHERE id='${MSG_RECENTE}'`,
    );
    expectValue(
      'B: controle — a marca da RPC edit_message continua liberando o dono',
      'texto editado pela rpc',
      `RESET ALL; SET LOCAL app.edit_message_rpc = 'on'; UPDATE public.messages SET content='texto editado pela rpc' WHERE id='${MSG_RECENTE}'; SELECT content FROM public.messages WHERE id='${MSG_RECENTE}'`,
    );
    expectValue(
      'B: service_role segue saindo na primeira linha do gatilho',
      'texto do service_role',
      `SET request.jwt.claims = '{"role":"service_role"}'; SET ROLE service_role; UPDATE public.messages SET content='texto do service_role' WHERE id='${MSG_RECENTE}'; RESET ROLE; SELECT content FROM public.messages WHERE id='${MSG_RECENTE}'`,
    );

    // ─── BLOCO C: rollback devolve o defeito ────────────────────────────────
    console.log('── BLOCO C: rollback (corpo da 20261011151650 reaplicado) ──');
    psqlSql(RESET_ESTADO);
    psqlSql(gatilhoOriginal);
    expectError(
      'C: com o gatilho antigo de volta, o expurgo e recusado outra vez',
      'message_content_edit_requires_rpc',
      CHAMADA_DO_CRON,
    );
    expectValue(
      'C: e a mensagem vencida volta a ficar com o dado pessoal',
      'dado pessoal de 3 anos atras',
      `SELECT content FROM public.messages WHERE id='${MSG_VENCIDA}'`,
    );
  } finally {
    spawnSync(DOCKER, ['rm', '-f', '-v', CONTAINER], { encoding: 'utf8' });
    rmSync(tmp, { recursive: true, force: true });
  }
});
