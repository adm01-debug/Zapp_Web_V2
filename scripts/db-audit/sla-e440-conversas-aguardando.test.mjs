// E440 - painel lista as conversas que esperam a primeira resposta e conta cada conversa uma vez.
// Roda com `node --test scripts/db-audit/sla-e440-conversas-aguardando.test.mjs`
// (o db-guard.yml ja cobre `node --test scripts/db-audit/*.test.mjs`).
// PostgreSQL descartavel, sempre com o ARQUIVO REAL da migration:
//   - sla_conversas_aguardando: uma linha por conversa aguardando (ciclo em aberto mais antigo),
//     e a conversa encerrada por violacao (breached sem resposta) NAO aparece;
//   - sla_first_response_pendencias: ignora breached, que ja foi avaliado;
//   - sla_first_response_metrics_v2: cada conversa conta uma vez (a avaliada vem da primeira
//     resposta mais recente; a pendente da conversa aguardando agora), soma por agente fecha
//     com overall.pending.
// Sem docker o teste FALHA - nunca sai pulado com codigo 0.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';

import { resolverExecutavel } from '../lib/seguranca-processo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MIGRATIONS = join(ROOT, 'supabase', 'migrations');
const ARQUIVO = '20270101185000_e440_sla_conversas_aguardando.sql';
const DOCKER = resolverExecutavel('docker');
const CONTAINER = `zapp-v2-e440-sla-${process.pid}`;
const IMAGE = process.env.POSTGRES_TEST_IMAGE || 'postgres:17-alpine';

const MIGRATION = readFileSync(join(MIGRATIONS, ARQUIVO), 'utf8');

// Fila 1 / fila 2 e dois agentes para conferir o byAgent e o filtro por fila.
const Q1 = '99999999-0000-4000-8000-000000000001';
const Q2 = '99999999-0000-4000-8000-000000000002';
const AG1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const AG2 = 'bbbbbbbb-0000-4000-8000-000000000002';
const contato = (n) => `30000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const PRE_SQL = `
DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY, name text, queue_id uuid, assigned_to uuid);
CREATE TABLE public.conversation_sla (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  queue_id uuid, assigned_to uuid, first_message_at timestamptz, first_response_at timestamptz,
  first_response_breached boolean DEFAULT false, created_at timestamptz DEFAULT now());
CREATE TABLE public.conversation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid, event_type text,
  from_queue_id uuid, to_queue_id uuid, to_agent_id uuid, created_at timestamptz DEFAULT now());
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
`;

function docker(args, opts = {}) {
  return spawnSync(DOCKER, args, { encoding: 'utf8', ...opts });
}

function psql(sql, { role = 'postgres' } = {}) {
  return docker(
    ['exec', '-i', CONTAINER, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', role, '-d', 'postgres'],
    { input: sql },
  );
}

function psqlOk(sql, opts) {
  const r = psql(sql, opts);
  assert.equal(r.status, 0, `psql falhou: ${r.stderr || r.stdout}`);
  return r.stdout.trim().split('\n').pop();
}

before(() => {
  const r = docker(['run', '-d', '--rm', '--name', CONTAINER, '-e', 'POSTGRES_PASSWORD=pw', IMAGE]);
  assert.equal(r.status, 0, `docker run falhou: ${r.stderr}`);
  let pronto = false;
  for (let i = 0; i < 90 && !pronto; i += 1) {
    pronto = docker(['exec', CONTAINER, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']).status === 0;
    if (!pronto) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
  assert.ok(pronto, 'PostgreSQL descartavel nao ficou pronto');
  psqlOk(PRE_SQL);
  psqlOk(MIGRATION);
});

after(() => {
  docker(['rm', '-f', '-v', CONTAINER]);
});

// Cenario normal: A respondida no prazo (ag 1); B com 2 ciclos respondidos (o mais recente
// violado, ag 2) + 1 aberto; C com 2 ciclos abertos (conta 1, o mais antigo); D respondida
// violada (ag 1); E encerrada por violacao (breached sem resposta - NAO e pendencia).
function cenario() {
  return `
  INSERT INTO public.contacts (id, name, queue_id, assigned_to) VALUES
    ('${contato(1)}','Ana', '${Q1}','${AG1}'),
    ('${contato(2)}','Bia', '${Q1}','${AG2}'),
    ('${contato(3)}','Caca','${Q2}','${AG2}'),
    ('${contato(4)}','Duda','${Q1}','${AG1}'),
    ('${contato(5)}','Eva', '${Q1}','${AG1}');
  INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_at, first_response_breached, created_at) VALUES
    ('${contato(1)}', now() - interval '20 min', now() - interval '18 min', false, now() - interval '20 min'),
    ('${contato(2)}', now() - interval '3 h',  now() - interval '2 h 50 min', false, now() - interval '3 h'),
    ('${contato(2)}', now() - interval '1 h',  now() - interval '50 min', true,  now() - interval '1 h'),
    ('${contato(2)}', now() - interval '10 min', NULL, false, now() - interval '10 min'),
    ('${contato(3)}', now() - interval '40 min', NULL, false, now() - interval '40 min'),
    ('${contato(3)}', now() - interval '5 min',  NULL, false, now() - interval '5 min'),
    ('${contato(4)}', now() - interval '2 h',  now() - interval '1 h', true,  now() - interval '2 h'),
    ('${contato(5)}', now() - interval '2 h',  NULL, true, now() - interval '2 h');
  `;
}

test('E440: lista quem espera e conta cada conversa uma vez', async (t) => {
  psqlOk(cenario());

  await t.test('normal respondida: sai da lista (nao aparece entre quem espera)', () => {
    const nomes = psqlOk(`SELECT string_agg(contact_name, ',') FROM public.sla_conversas_aguardando(NULL, NULL);`);
    assert.ok(!nomes.split(',').includes('Ana'), `Ana (respondida) nao pode estar na lista: ${nomes}`);
    assert.ok(!nomes.split(',').includes('Duda'), `Duda (respondida violada) nao pode estar na lista: ${nomes}`);
  });

  await t.test('normal esperando e reaberta: aparecem uma vez cada (o ciclo mais antigo)', () => {
    const linhas = psqlOk(`
      SELECT string_agg(contact_name || ':' || round(waiting_seconds / 60.0), ',' ORDER BY waiting_since)
        FROM public.sla_conversas_aguardando(NULL, NULL);`);
    // Caca espera desde o ciclo mais antigo (40 min); Bia desde o ciclo aberto (10 min).
    assert.ok(linhas.includes('Caca:40'), linhas);
    assert.ok(linhas.includes('Bia:10'), linhas);
    assert.equal(linhas.split(',').filter((l) => l.startsWith('Caca:')).length, 1);
    assert.equal(linhas.split(',').filter((l) => l.startsWith('Bia:')).length, 1);
    assert.equal(psqlOk(`SELECT count(*) FROM public.sla_conversas_aguardando(NULL, NULL);`), '2');
  });

  await t.test('encerrada por violacao (breached sem resposta) nao aparece entre quem espera', () => {
    const eva = psqlOk(`SELECT count(*) FROM public.sla_conversas_aguardando(NULL, NULL) WHERE contact_name = 'Eva';`);
    assert.equal(eva, '0');
    // e tambem nao conta como pendencia no indicador
    assert.equal(psqlOk(`SELECT count(*) FROM public.sla_first_response_pendencias(NULL) p
      JOIN public.contacts c ON c.id = p.contact_id WHERE c.name = 'Eva';`), '0');
  });

  await t.test('vazio: lista vazia e contagem zero, sem erro', () => {
    assert.equal(psqlOk(`SELECT count(*) FROM public.sla_conversas_aguardando(now() + interval '1 day', NULL);`), '0');
    const r = JSON.parse(psqlOk(`SELECT public.sla_first_response_metrics_v2(now() + interval '1 day')::text;`));
    assert.deepEqual(r.overall, { totalConversations: 0, evaluated: 0, onTime: 0, breached: 0, pending: 0 });
  });

  await t.test('indicador v2: conversa respondida conta 1, pendente conta 1, byAgent fecha com overall', () => {
    const r = JSON.parse(psqlOk(`SELECT public.sla_first_response_metrics_v2(NULL)::text;`));
    // 4 contatos avaliados (Ana, Bia, Duda, Eva) + 2 pendentes (Bia, Caca)
    assert.equal(r.overall.evaluated, 4);
    assert.equal(r.overall.onTime, 1);
    assert.equal(r.overall.breached, 3);
    assert.equal(r.overall.pending, 2);
    const pend = r.byAgent.reduce((s, a) => s + a.pending, 0);
    assert.equal(pend, r.overall.pending);
    const aval = r.byAgent.reduce((s, a) => s + a.evaluated, 0);
    assert.equal(aval, r.overall.evaluated);
  });

  await t.test('limite 15/30 min: a espera e medida em segundos e o relogio e o do ciclo', () => {
    psqlOk(`INSERT INTO public.contacts (id, name, queue_id, assigned_to) VALUES ('${contato(6)}','Gil','${Q1}',NULL);`);
    psqlOk(`INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_breached, created_at)
      VALUES ('${contato(6)}', now() - interval '15 min', false, now() - interval '15 min');`);
    const seg = Number(psqlOk(`SELECT waiting_seconds FROM public.sla_conversas_aguardando(NULL, NULL) WHERE contact_name = 'Gil';`));
    assert.ok(seg >= 15 * 60 - 2 && seg <= 15 * 60 + 5, `espera em 15 min: ${seg}`);
  });

  await t.test('filtro por fila devolve so quem esta na fila', () => {
    const nomes = psqlOk(`SELECT string_agg(contact_name, ',') FROM public.sla_conversas_aguardando(NULL, '${Q2}');`);
    assert.equal(nomes, 'Caca');
  });

  await t.test('sem permissao: anon nao executa, usuario autenticado executa', () => {
    const negado = psql(`SET ROLE anon; SELECT count(*) FROM public.sla_conversas_aguardando(NULL, NULL);`);
    assert.notEqual(negado.status, 0, 'anon nao pode executar');
    assert.match(negado.stderr, /permission denied/);
    const ok = psqlOk(`SET ROLE authenticated; SELECT count(*) FROM public.sla_conversas_aguardando(NULL, NULL);`);
    assert.ok(Number(ok) >= 2, `authenticated executa: ${ok}`);
  });

  await t.test('repetido: duas chamadas devolvem o mesmo total (indicador nao duplica)', () => {
    const a = psqlOk(`SELECT public.sla_first_response_metrics_v2(NULL)::text;`);
    const b = psqlOk(`SELECT public.sla_first_response_metrics_v2(NULL)::text;`);
    assert.equal(a, b);
  });

  await t.test('muitas linhas: total correto e todas acessiveis', () => {
    psqlOk(`DO $$ BEGIN FOR i IN 1..30 LOOP
      INSERT INTO public.contacts (id, name, queue_id) VALUES (gen_random_uuid(), 'M' || i, '${Q1}');
      INSERT INTO public.conversation_sla (contact_id, first_message_at, first_response_breached)
      SELECT id, now() - (i || ' min')::interval, false FROM public.contacts WHERE name = 'M' || i;
    END LOOP; END $$;`);
    const total = Number(psqlOk(`SELECT count(*) FROM public.sla_conversas_aguardando(NULL, NULL);`));
    assert.equal(total, 33); // 2 do cenario (Bia reaberta e Caca) + 1 no limite de 15 min + 30 novas
    const pend = JSON.parse(psqlOk(`SELECT public.sla_first_response_metrics_v2(NULL)::text;`)).overall.pending;
    assert.equal(pend, total);
  });
});
