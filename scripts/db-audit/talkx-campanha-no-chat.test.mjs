// X069 (parte 1) — o disparo da campanha tem de aparecer no Chat do contato.
//
// Como rodar (a partir da raiz do repo):
//   node --test scripts/db-audit/talkx-campanha-no-chat.test.mjs
//
// Sobe um Postgres descartavel e prova, em tres blocos:
//   BLOCO A (vermelho): com a versao ANTERIOR de `record_talkx_recipient_sent`
//     (extraida da migration 20260912110000), a entrega e contabilizada em
//     `talkx_recipients`/`talkx_campaigns` e `messages` fica VAZIA — o agente
//     abre a conversa e nao ve o que a campanha mandou.
//   BLOCO B (verde): aplica a migration X069 e prova o contrato: mensagem em
//     `messages` com contato, conexao da campanha, texto congelado, external_id
//     do provedor, `sender = 'agent'` e status 'sent'; midia vira message_type
//     da midia; claim reusado nao duplica.
//   BLOCO C (resiliencia): se `messages` recusar a linha, a entrega ja
//     confirmada NAO pode virar falha — a contabilidade precisa sobreviver.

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
const CONTAINER = `zapp-v2-talkx-chat-${process.pid}`;
const IMAGE = process.env.TALKX_CAMPANHA_CHAT_TEST_POSTGRES_IMAGE || 'postgres:17-alpine';

const novas = readdirSync(MIGRATIONS_DIR).filter((f) => /_x069_campanha_aparece_no_chat\.sql$/.test(f));
assert.equal(
  novas.length, 1,
  `esperada exatamente 1 migration *_x069_campanha_aparece_no_chat.sql, achei: ${novas.join(', ') || 'nenhuma'}`,
);
const novaSql = readFileSync(join(MIGRATIONS_DIR, novas[0]), 'utf8');

const ANTERIOR = '20260912110000_harden_talkx_delivery_receipts.sql';
const anteriorSql = readFileSync(join(MIGRATIONS_DIR, ANTERIOR), 'utf8');
const inicio = anteriorSql.indexOf('CREATE OR REPLACE FUNCTION public.record_talkx_recipient_sent(');
const fim = anteriorSql.indexOf('$function$;', inicio);
assert.ok(inicio > 0 && fim > inicio, `nao consegui extrair a versao anterior de ${ANTERIOR}`);
const funcaoAnterior = anteriorSql.slice(inicio, fim + '$function$;'.length);

function docker(args, opts = {}) {
  return spawnSync(DOCKER, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, ...opts });
}

function psql(sql) {
  return docker(
    ['exec', '-i', CONTAINER, 'psql', '-h', '127.0.0.1', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
    { input: sql },
  );
}

function psqlOk(sql) {
  const r = psql(sql);
  assert.equal(r.status, 0, `psql falhou: ${r.stderr || r.stdout}`);
  return (r.stdout.trim().split('\n').pop() ?? '').trim();
}

function dormir(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

const CAMPANHA = '11111111-1111-4111-8111-111111111111';
const CONEXAO = '22222222-2222-4222-8222-222222222222';
const CONTATO = '33333333-3333-4333-8333-333333333333';
const RECIPIENTE = '44444444-4444-4444-8444-444444444444';
const RECIPIENTE_MIDIA = '55555555-5555-4555-8555-555555555555';
const RECIPIENTE_RUIM = '66666666-6666-4666-8666-666666666666';

const PRE_SQL = `
-- Roles sao do CLUSTER, nao do banco isolado do shim: quando todos rodam no mesmo step os
-- arquivos rodam em paralelo e outro teste pode ter criado o mesmo role.
DO \$\$ BEGIN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end $guard$; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end $guard$; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
DO \$\$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.role() RETURNS text
  LANGUAGE sql STABLE AS $$ SELECT COALESCE(nullif(current_setting('request.jwt.claim.role', true), ''), 'service_role') $$;
CREATE TABLE public.contacts (id uuid PRIMARY KEY);
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid REFERENCES public.contacts(id),
  whatsapp_connection_id uuid,
  sender text NOT NULL,
  content text,
  message_type text NOT NULL DEFAULT 'text',
  media_url text,
  external_id text,
  status text,
  channel_type text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.talkx_campaigns (
  id uuid PRIMARY KEY,
  message_template text,
  whatsapp_connection_id uuid,
  sent_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.talkx_recipients (
  id uuid PRIMARY KEY,
  campaign_id uuid NOT NULL REFERENCES public.talkx_campaigns(id),
  contact_id uuid REFERENCES public.contacts(id),
  personalized_message text,
  media_url_snapshot text,
  media_type_snapshot text,
  status text NOT NULL,
  sent_at timestamptz,
  external_id text,
  error_message text,
  delivery_claim_token uuid,
  delivery_claimed_at timestamptz,
  delivery_claim_expires_at timestamptz,
  delivery_claimed_by uuid,
  delivery_last_claim_token uuid,
  provider_dispatch_started_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.contacts (id) VALUES ('${CONTATO}');
INSERT INTO public.talkx_campaigns (id, message_template, whatsapp_connection_id)
  VALUES ('${CAMPANHA}', 'Oferta de dezembro para {{nome}}', '${CONEXAO}');
INSERT INTO public.talkx_recipients
  (id, campaign_id, contact_id, personalized_message, status, delivery_claim_token, provider_dispatch_started_at)
VALUES
  ('${RECIPIENTE}', '${CAMPANHA}', '${CONTATO}', 'Oferta de dezembro para ACME', 'sending',
   '77777777-7777-4777-8777-777777777777', now()),
  ('${RECIPIENTE_MIDIA}', '${CAMPANHA}', '${CONTATO}', 'Veja o catalogo', 'sending',
   '88888888-8888-4888-8888-888888888888', now());
UPDATE public.talkx_recipients SET media_url_snapshot = 'https://exemplo/catalogo.pdf',
       media_type_snapshot = 'document' WHERE id = '${RECIPIENTE_MIDIA}';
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
});

after(() => {
  docker(['rm', '-f', '-v', CONTAINER]);
});

// ── BLOCO A: o defeito existe antes da migration ─────────────────────────────

test('A1: a versao anterior confirma a entrega mas nao grava nada no Chat', () => {
  psqlOk(funcaoAnterior);
  psqlOk(`SELECT public.record_talkx_recipient_sent(
            '${RECIPIENTE}', '77777777-7777-4777-8777-777777777777', 'PROVIDER-AAAA');`);
  assert.equal(psqlOk(`SELECT status FROM public.talkx_recipients WHERE id = '${RECIPIENTE}';`), 'sent');
  assert.equal(psqlOk(`SELECT sent_count FROM public.talkx_campaigns WHERE id = '${CAMPANHA}';`), '1');
  assert.equal(psqlOk(`SELECT count(*) FROM public.messages;`), '0');
});

// ── BLOCO B: aplica a migration e prova o contrato ──────────────────────────

test('B1: aplica a migration X069', () => {
  psqlOk(novaSql);
});

test('B2: entrega confirmada aparece no Chat com contato, texto e external_id', () => {
  psqlOk(`UPDATE public.talkx_recipients
             SET status = 'sending', delivery_claim_token = '99999999-9999-4999-8999-999999999999',
                 provider_dispatch_started_at = now()
           WHERE id = '${RECIPIENTE_MIDIA}';`);
  psqlOk(`SELECT public.record_talkx_recipient_sent(
            '${RECIPIENTE_MIDIA}', '99999999-9999-4999-8999-999999999999', 'PROVIDER-BBBB');`);
  assert.equal(
    psqlOk(`SELECT contact_id || '|' || whatsapp_connection_id || '|' || sender || '|' || content
                   || '|' || message_type || '|' || coalesce(media_url, '-') || '|' || external_id
                   || '|' || status || '|' || coalesce(channel_type, '-')
              FROM public.messages WHERE external_id = 'PROVIDER-BBBB';`),
    `${CONTATO}|${CONEXAO}|agent|Veja o catalogo|document|https://exemplo/catalogo.pdf|PROVIDER-BBBB|sent|whatsapp`,
  );
});

test('B3: sem midia o message_type e text', () => {
  psqlOk(`UPDATE public.talkx_recipients
             SET status = 'sending', delivery_claim_token = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                 provider_dispatch_started_at = now()
           WHERE id = '${RECIPIENTE}';`);
  psqlOk(`UPDATE public.talkx_recipients SET media_url_snapshot = NULL, media_type_snapshot = NULL
           WHERE id = '${RECIPIENTE}';`);
  psqlOk(`SELECT public.record_talkx_recipient_sent(
            '${RECIPIENTE}', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'PROVIDER-CCCC');`);
  assert.equal(
    psqlOk(`SELECT message_type || '|' || content FROM public.messages WHERE external_id = 'PROVIDER-CCCC';`),
    'text|Oferta de dezembro para ACME',
  );
});

test('B4: repetir a mesma claim nao duplica a mensagem', () => {
  const antes = psqlOk(`SELECT count(*) FROM public.messages;`);
  const r = psql(`SELECT public.record_talkx_recipient_sent(
            '${RECIPIENTE}', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'PROVIDER-CCCC');`);
  assert.notEqual(r.status, 0, 'a claim reusada deveria ser recusada');
  assert.equal(psqlOk(`SELECT count(*) FROM public.messages;`), antes);
});

// ── BLOCO C: a trilha do Chat nao pode derrubar a contabilidade ─────────────

test('C1: se messages recusar a linha, a entrega continua contabilizada', () => {
  psqlOk(`INSERT INTO public.talkx_recipients
            (id, campaign_id, contact_id, personalized_message, status, delivery_claim_token, provider_dispatch_started_at)
          VALUES ('${RECIPIENTE_RUIM}', '${CAMPANHA}', '${CONTATO}', 'texto proibido', 'sending',
                  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', now());`);
  psqlOk(`ALTER TABLE public.messages ADD CONSTRAINT messages_conteudo_proibido CHECK (content <> 'texto proibido');`);
  const countAntes = psqlOk(`SELECT count(*) FROM public.messages;`);
  psqlOk(`SELECT public.record_talkx_recipient_sent(
            '${RECIPIENTE_RUIM}', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'PROVIDER-DDDD');`);
  assert.equal(psqlOk(`SELECT status FROM public.talkx_recipients WHERE id = '${RECIPIENTE_RUIM}';`), 'sent');
  assert.equal(psqlOk(`SELECT count(*) FROM public.messages;`), countAntes);
  psqlOk(`ALTER TABLE public.messages DROP CONSTRAINT messages_conteudo_proibido;`);
});
