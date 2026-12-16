#!/usr/bin/env node
/**
 * check-migrations — o repositorio continua sendo a verdade do banco.
 *
 * Reprova (saida 1) quando:
 *   - existe arquivo em `migrations/` que ninguem registrou no ledger
 *     (`migration_fora_do_ledger <arquivo>`) — a lista do ledger e fechada;
 *   - o nome do arquivo nao comeca por data valida, ou a data e posterior a do
 *     commit (`data_invalida <arquivo> <motivo>`);
 *   - o corpo e vazio, so comentario, ou so `select 1` (`migration_vazia`);
 *   - o `confirm_project_ref` do ledger nao bate com o `project_id` do
 *     `config.toml` do proprio repo (`project_ref_divergente`) — assim o lote
 *     nao e aplicado no projeto errado;
 *   - uma migration que o ledger marca como aplicada mudou de conteudo
 *     (`migration_imutavel <arquivo> sha esperado=<x> obtido=<y>`).
 *
 * Uso:
 *   node scripts/check-migrations.mjs --ledger supabase/migrations/ledger.json
 *   node scripts/check-migrations.mjs --ledger <p> --registrar   # grava o sha256
 *                                                                 das migrations
 *                                                                 ainda nao aplicadas
 *
 * O ledger (JSON):
 *   {
 *     "confirm_project_ref": "<project_id do config.toml>",
 *     "migrations_dir": ".",          // opcional, relativo ao ledger
 *     "config_toml": "../config.toml",// opcional, relativo ao ledger
 *     "migrations": [
 *       { "arquivo": "20261214130000_x.sql", "aplicada_em": "2026-12-14T13:00:00Z",
 *         "sha256": "<64 hex>" }
 *     ]
 *   }
<<<<<<< HEAD
=======
 *
 * STATUS (15/12/2026): guard pronto, ainda NAO ligado ao CI. Falta gerar
 * `supabase/migrations/ledger.json` a partir de `supabase_migrations` e decidir
 * o passo no workflow — as duas coisas sao regra 8 e vao em PR propria.
 * Enquanto nao houver ledger ele sai com `ledger_ausente` (nao e silencioso).
>>>>>>> origin/main
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const NOME_MIGRATION = /^(\d{14})_[A-Za-z0-9._-]+\.sql$/;

function argumento(nome, padrao = null) {
  const i = process.argv.indexOf(`--${nome}`);
  return i === -1 ? padrao : process.argv[i + 1] ?? padrao;
}

/** Devolve a data do commit em ISO, ou `null` quando nao ha git por perto. */
function dataDoCommit(raiz) {
  const explicita = argumento('data-commit');
  if (explicita) return explicita;
  try {
    return execFileSync('git', ['-C', raiz, 'log', '-1', '--format=%cI'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim() || null;
  } catch {
    return null;
  }
}

/** `20261214130000` -> Date em UTC, ou null quando a data nao existe no calendario. */
function dataDoNome(carimbo) {
  const [ano, mes, dia, hora, minuto, segundo] = [
    carimbo.slice(0, 4), carimbo.slice(4, 6), carimbo.slice(6, 8),
    carimbo.slice(8, 10), carimbo.slice(10, 12), carimbo.slice(12, 14),
  ].map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia, hora, minuto, segundo));
  const mesmo = d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1
    && d.getUTCDate() === dia && d.getUTCHours() === hora
    && d.getUTCMinutes() === minuto && d.getUTCSeconds() === segundo;
  return mesmo ? d : null;
}

/** Tira comentarios e espaco: o que sobra e o SQL que a migration realmente faz. */
function corpoUtil(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/;+$/, '')
    .trim();
}

function sha256(texto) {
  return crypto.createHash('sha256').update(texto).digest('hex');
}

/** Le o `project_id` do config.toml sem depender de parser de TOML. */
function projectIdDoConfig(caminho) {
  const linha = fs.readFileSync(caminho, 'utf8')
    .split('\n')
    .find((l) => /^\s*project_id\s*=/.test(l));
  if (!linha) return null;
  return (linha.split('=')[1] ?? '').trim().replace(/^["']|["']$/g, '') || null;
}

const caminhoLedger = argumento('ledger', 'supabase/migrations/ledger.json');
if (!fs.existsSync(caminhoLedger)) {
  console.error(`ERRO ledger_ausente ${caminhoLedger}`);
  process.exit(1);
}
const ledger = JSON.parse(fs.readFileSync(caminhoLedger, 'utf8'));
const dirLedger = path.dirname(path.resolve(caminhoLedger));
const dirMigrations = argumento('migrations')
  ? path.resolve(argumento('migrations'))
  : path.resolve(dirLedger, ledger.migrations_dir ?? '.');
const caminhoConfig = argumento('config')
  ? path.resolve(argumento('config'))
  : path.resolve(dirLedger, ledger.config_toml ?? '../config.toml');

const erros = [];
const registradas = new Map(
  (ledger.migrations ?? []).map((m) => [m.arquivo, m]),
);

// (d) alvo: o ledger tem de apontar para o projeto deste repo.
if (!fs.existsSync(caminhoConfig)) {
  erros.push(`config_ausente ${path.relative(process.cwd(), caminhoConfig)}`);
} else {
  const esperado = projectIdDoConfig(caminhoConfig);
  if (esperado !== (ledger.confirm_project_ref ?? null)) {
    erros.push(`project_ref_divergente esperado=${esperado} obtido=${ledger.confirm_project_ref ?? 'ausente'}`);
  }
}

const noDisco = fs.existsSync(dirMigrations)
  ? fs.readdirSync(dirMigrations).filter((f) => f.endsWith('.sql')).sort()
  : [];
const limite = dataDoCommit(path.resolve(dirLedger, '..', '..'));

for (const arquivo of noDisco) {
  // (a) lista fechada.
  if (!registradas.has(arquivo)) {
    erros.push(`migration_fora_do_ledger ${arquivo}`);
  }
  // (b) data do nome.
  const nome = NOME_MIGRATION.exec(arquivo);
  if (!nome) {
    erros.push(`data_invalida ${arquivo} nome_sem_carimbo`);
  } else {
    const quando = dataDoNome(nome[1]);
    if (!quando) erros.push(`data_invalida ${arquivo} data_inexistente`);
    else if (limite && quando.getTime() > new Date(limite).getTime()) {
      erros.push(`data_invalida ${arquivo} futura_em_relacao_ao_commit`);
    }
  }
  // (c) corpo.
  const sql = fs.readFileSync(path.join(dirMigrations, arquivo), 'utf8');
  const util = corpoUtil(sql);
  if (util === '' || /^select\s+1$/i.test(util)) {
    erros.push(`migration_vazia ${arquivo}`);
  }
}

// (e) imutabilidade do que o ledger diz que já está no banco.
for (const m of ledger.migrations ?? []) {
  if (!m.aplicada_em) continue;
  const caminho = path.join(dirMigrations, m.arquivo);
  const obtido = fs.existsSync(caminho)
    ? sha256(fs.readFileSync(caminho, 'utf8'))
    : 'ausente';
  if (m.sha256 !== obtido) {
    erros.push(`migration_imutavel ${m.arquivo} sha esperado=${m.sha256 ?? 'ausente'} obtido=${obtido}`);
  }
}

if (process.argv.includes('--registrar')) {
  // Grava o sha256 das que ainda nao foram aplicadas e inclui as novas.
  // Nunca reescreve o sha de uma migration que o ledger marca como aplicada.
  const atualizadas = [];
  for (const arquivo of noDisco) {
    const anterior = registradas.get(arquivo);
    if (anterior?.aplicada_em) { atualizadas.push(anterior); continue; }
    atualizadas.push({
      arquivo,
      aplicada_em: anterior?.aplicada_em ?? null,
      sha256: sha256(fs.readFileSync(path.join(dirMigrations, arquivo), 'utf8')),
    });
  }
  ledger.migrations = atualizadas;
  fs.writeFileSync(caminhoLedger, `${JSON.stringify(ledger, null, 2)}\n`);
  const sobrou = erros.filter((e) => !e.startsWith('migration_fora_do_ledger'));
  for (const e of sobrou) console.error(`ERRO ${e}`);
  console.log(`check-migrations: ledger regravado com ${atualizadas.length} migration(s)`);
  process.exit(sobrou.length ? 1 : 0);
}

for (const e of erros) console.error(`ERRO ${e}`);
if (erros.length) {
  console.error(`check-migrations: ${erros.length} problema(s)`);
  process.exit(1);
}
console.log(`check-migrations: ${noDisco.length} migration(s) conferida(s), nenhum problema`);
