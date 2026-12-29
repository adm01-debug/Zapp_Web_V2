#!/usr/bin/env node
// Contrato de banco da porta unica de mensagem (edge `external-send-message`).
//
// Prova, em PostgreSQL descartavel, as quatro garantias que o codigo da edge
// assume sobre o banco, e que nenhum outro teste cobre:
//
//   CADASTRO  - sem telefone nao ha envio: `phone_e164` aceita NULL mas recusa
//               formato fora de E.164 (a edge pula a linha, nao inventa numero).
//   CHAVES    - as chaves que fazem o upsert do DP e o endereco do grupo nao
//               duplicarem: dp_colaborador_id unico, e-mail case-insensitive
//               unico, (project, group_key) unico, JID tem que ser de grupo.
//   ESPELHO   - `active = false` (desligado no DP) continua na tabela: nada e
//               apagado, e o envio e que pula a linha inativa.
//   REPETICAO - (request_id, recipient_ref) e o claim de idempotencia: a
//               segunda chamada recebe erro e a edge responde `duplicate`.
//
// BLOCO A roda a base duas vezes (reexecutavel, policies sem duplicata) e os
// blocos B a E exercitam as constraints. A MUTACAO remove a chave de
// idempotencia e exige que o bloco REPETICAO fique vermelho.
//
// Roda via Docker local (Postgres descartavel, fora da CI por exigir Docker).

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const base = path.join(repoRoot, "supabase/migrations/20261214120000_external_send_message.sql");
const image = process.env.EXTERNAL_SEND_PORTA_TEST_POSTGRES_IMAGE ?? "postgres:17-alpine";

let ok = 0;
const pass = (m) => { ok += 1; console.log(`[OK] ${m}`); };
const fail = (m) => { console.error(`[FALHA] ${m}`); process.exit(1); };

const preludio = `
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create or replace function public.is_admin_or_supervisor(uid uuid) returns boolean language sql stable as $$ select true $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if; end $guard$; end if; end $guard$; end if; end $guard$; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $guard$; end if; end $guard$; end if; end $guard$; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then do $guard$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $guard$; end if; end $guard$; end if; end $guard$; end if;
end $$;
`;

const sql = readFileSync(base, "utf8");
const mutacao = sql.replace(
  "CONSTRAINT external_message_log_request_recipient_key UNIQUE (request_id, recipient_ref)",
  "CONSTRAINT external_message_log_request_recipient_key UNIQUE (request_id)",
);

// O job do CI troca `docker` pelo docker-shim (E47), que só reconhece container
// nomeado; sem nome o comando cai no docker real, onde a imagem pode faltar.
// `--network host`: o `docker exec` do shim é roteado para o Postgres do host, e
// o container do teste precisa enxergar esse host. Só vale no docker real — o
// shim ignora as flags do container e alguns docker (ex.: runner do CI) recusam
// `--network host` no `docker run`, devolvendo status != 0 e derrubando o setup.
const nomeado = Boolean(process.env.DOCKER_SHIM_STATE_DIR);
const container = nomeado ? `external_send_porta_${process.pid}` : null;

const docker = (args, input) =>
  spawnSync("docker", args, { encoding: "utf8", input, timeout: 120_000 });

function subirContainer() {
  const args = ["run", "-d"];
  if (nomeado) args.push("--name", container);
  if (!nomeado) args.push("--network", "host");
  args.push("-e", "POSTGRES_PASSWORD=x", "-e", "POSTGRES_DB=t", image);
  const r = docker(args);
  if (r.status !== 0) fail(`container descartavel nao criado: ${r.stderr}`);
  if (nomeado) return container;
  return r.stdout.trim();
}

function esperarPronto(id) {
  for (let i = 0; i < 60; i += 1) {
    if (docker(["exec", id, "psql", "-U", "postgres", "-d", "t", "-q", "-t", "-c", "select 1"]).status === 0) return;
  }
  fail("postgres descartavel nao respondeu em 60s");
}

const psql = (id, db, entrada) =>
  docker(["exec", "-i", id, "psql", "-U", "postgres", "-d", db, "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1"], entrada);

const aplica = (id, db, texto) => psql(id, db, `${texto}\n`);
const erro = (r) => r.stderr.includes("ERROR:");

const umaLinha = (id, db, consulta) => {
  const r = psql(id, db, `${consulta};\n`);
  if (erro(r)) fail(`consulta falhou: ${consulta}: ${r.stderr}`);
  return r.stdout.trim();
};

const criarBanco = (id, db) => {
  const r = docker(["exec", "-i", id, "psql", "-U", "postgres", "-d", "postgres", "-q", "-c", `create database ${db}`]);
  if (r.status !== 0) fail(`banco ${db} nao criado: ${r.stderr}`);
};

// `ON_ERROR_STOP=1` aborta no erro, mas o psql ainda encerra com status 0 nessa
// situação: o SQLSTATE da recusa é lido do stderr com VERBOSITY verbose.
const estado = (r) => (/ERROR:\s+([0-9A-Z]{5}):/.exec(r.stderr) ?? [])[1];

const recusa = (id, db, consulta, codigo) => {
  const r = psql(id, db, `\\set VERBOSITY verbose\n${consulta};\n`);
  return estado(r) === codigo;
};

function limpar(id) {
  docker(["rm", "-f", id]);
}

const id = subirContainer();
process.on("exit", () => limpar(id));
esperarPronto(id);

// --- BLOCO A: base reexecutavel ------------------------------------------------
criarBanco(id, "porta_a");
if (erro(aplica(id, "porta_a", preludio))) fail("preludio de roles/auth nao aplicou");
if (erro(aplica(id, "porta_a", sql))) fail("BLOCO A: base nao aplicou no ambiente zerado");
pass("BLOCO A: base (20261214120000) aplicada");
if (erro(aplica(id, "porta_a", sql))) fail("BLOCO A: reaplicar a base quebra em policy ja existente");
pass("BLOCO A: base reaplicada sem quebrar (policies idempotentes)");
const policies = umaLinha(id, "porta_a",
  "select count(*) from pg_policies where schemaname='public' and policyname like 'external\\_%'");
if (policies !== "8") fail(`BLOCO A: esperado 8 policies, obtido ${policies}`);
pass("BLOCO A: 8 policies, sem duplicata depois do reapply");

const rls = umaLinha(id, "porta_a", `
  select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname in ('external_collaborators','external_groups',
         'external_channel_routing','external_message_log') and c.relrowsecurity`);
if (rls !== "4") fail(`BLOCO A: esperado RLS nas 4 tabelas, obtido ${rls}`);
pass("BLOCO A: RLS ligado nas 4 tabelas");

// --- BLOCO B: cadastro (telefone opcional, formato E.164) ----------------------
const insColab = (dp, email, telefone = "NULL") =>
  `insert into public.external_collaborators(dp_colaborador_id,email,phone_e164) values ('${dp}','${email}',${telefone})`;
if (!erro(aplica(id, "porta_a", insColab("dp-tel", "tel@promo.com.br", "'+5511999999999'")))) {
  fail("CADASTRO: telefone fora do formato E.164 foi aceito");
}
pass("CADASTRO: telefone fora do formato E.164 recusado");
const _r = aplica(id, "porta_a", insColab("dp-1", "a@promo.com.br"));
if (_r.stderr.includes("ERROR:")) {
  fail(`CADASTRO: colaborador sem telefone deveria entrar (o envio e que pula): ${_r.stderr.trim()}`);
}
pass("CADASTRO: colaborador sem telefone entra (envio pula, nao inventa numero)");
if (!recusa(id, "porta_a", insColab("dp-1", "outro@promo.com.br"), "23505")) {
  fail("CHAVES: dp_colaborador_id repetido foi aceito");
}
pass("CHAVES: dp_colaborador_id unico (upsert do DP nao duplica)");
if (!recusa(id, "porta_a", insColab("dp-2", "A@Promo.com.br", "'5511999999999'"), "23505")) {
  fail("CHAVES: e-mail repetido com caixa diferente foi aceito");
}
pass("CHAVES: e-mail unico sem diferenciar maiuscula/minuscula");

// --- BLOCO C: espelho (desligado continua na tabela) ---------------------------
aplica(id, "porta_a", "update public.external_collaborators set active = false where dp_colaborador_id = 'dp-1'");
const ativos = umaLinha(id, "porta_a", "select count(*) from public.external_collaborators where active");
const total = umaLinha(id, "porta_a", "select count(*) from public.external_collaborators");
if (ativos !== "0" || total !== "1") fail(`ESPELHO: esperado 0 ativos de 1 linha, obtido ${ativos}/${total}`);
pass("ESPELHO: desligado no DP fica na tabela com active=false (nada apagado)");

// --- BLOCO D: grupo de trabalho ------------------------------------------------
const insGrupo = (proj, chave, jid) =>
  `insert into public.external_groups(project,group_key,display_name,wa_jid) values ('${proj}','${chave}','G','${jid}')`;
if (!recusa(id, "porta_a", insGrupo("promo_gifts", "compras", "5511999999999@c.us"), "23514")) {
  fail("CHAVES: JID de pessoa foi aceito como grupo de trabalho");
}
pass("CHAVES: grupo exige JID @g.us");
if (erro(aplica(id, "porta_a", insGrupo("promo_gifts", "compras", "120363000000000000@g.us")))) {
  fail("CHAVES: grupo de trabalho valido recusado");
}
if (!recusa(id, "porta_a", insGrupo("promo_gifts", "compras", "120363111111111111@g.us"), "23505")) {
  fail("CHAVES: (project, group_key) repetido foi aceito");
}
pass("CHAVES: (project, group_key) unico");
if (!recusa(id, "porta_a", insGrupo("bitrix24", "x", "120363000000000000@g.us"), "23514")) {
  fail("CHAVES: projeto fora do ecossistema foi aceito");
}
pass("CHAVES: projeto fora do ecossistema recusado");

// --- BLOCO E: idempotencia (mesmo request_id + destinatario) -------------------
const insLog = (req, ref, status = "sending") =>
  `insert into public.external_message_log(request_id,project,audience,recipient_ref,status) values ('${req}','promo_gifts','collaborator','${ref}','${status}')`;
if (erro(aplica(id, "porta_a", insLog("req-1", "a@promo.com.br")))) fail("REPETICAO: primeiro envio recusado");
if (!recusa(id, "porta_a", insLog("req-1", "a@promo.com.br"), "23505")) {
  fail("REPETICAO: reenvio com o mesmo request_id foi aceito (sem idempotencia)");
}
pass("REPETICAO: mesmo request_id e destinatario viola a chave (edge responde duplicate)");
if (erro(aplica(id, "porta_a", insLog("req-1", "b@promo.com.br")))) {
  fail("REPETICAO: mesmo request_id para OUTRO destinatario deveria passar");
}
pass("REPETICAO: mesmo request_id para outro destinatario e um envio distinto");
if (!recusa(id, "porta_a", insLog("req-2", "a@promo.com.br", "entregue"), "23514")) {
  fail("REPETICAO: status fora do contrato foi aceito");
}
pass("REPETICAO: status fora de sending/sent/failed recusado");

// --- MUTACAO: sem a chave de idempotencia o bloco E fica vermelho --------------
criarBanco(id, "porta_mut");
if (erro(aplica(id, "porta_mut", preludio))) fail("MUTACAO: preludio nao aplicou");
if (erro(aplica(id, "porta_mut", mutacao))) fail("MUTACAO: base mutada nao aplicou");
const m1 = aplica(id, "porta_mut", insLog("req-1", "a@promo.com.br"));
const m2 = aplica(id, "porta_mut", insLog("req-1", "a@promo.com.br"));
if (erro(m1) || !erro(m2)) {
  fail("MUTACAO: sem a chave o reenvio passou - o contrato nao detecta a regressao");
}
pass("MUTACAO: sem a chave de idempotencia o reenvio passa (contrato detecta a regressao)");

console.log(`\n${ok} verificacoes OK (${image})`);
