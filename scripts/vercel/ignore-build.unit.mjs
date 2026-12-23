#!/usr/bin/env node
// Testes unitários para ignore-build.sh (repositório git temporário).
// Executa: node scripts/vercel/ignore-build.unit.mjs

import { execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const SCRIPT = new URL('../../scripts/vercel/ignore-build.sh', import.meta.url).pathname;

let passed = 0;
let failed = 0;

function run(env = {}, cwd = process.cwd()) {
  const fullEnv = { ...process.env, VERCEL_GIT_PREVIOUS_SHA: '', ...env };
  try {
    execSync(`sh "${SCRIPT}"`, { cwd, env: fullEnv, stdio: 'pipe' });
    return 0;
  } catch (e) {
    return e.status ?? 1;
  }
}

function test(name, exitCode, expectedExit) {
  if (exitCode === expectedExit) {
    console.log(`  ✅  ${name}`);
    passed++;
  } else {
    console.error(`  ❌  ${name} — esperado exit ${expectedExit}, obteve ${exitCode}`);
    failed++;
  }
}

function commit(repo, files, msg) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), content);
  }
  execSync(`git -C "${repo}" add . && git -C "${repo}" commit -q -m "${msg}"`, { shell: true });
  return execSync(`git -C "${repo}" rev-parse HEAD`).toString().trim();
}

const repo = mkdtempSync(join(tmpdir(), 'ignore-build-test-'));
execSync('git init -q', { cwd: repo });
execSync('git config user.email "test@test.com"', { cwd: repo });
execSync('git config user.name "Test"', { cwd: repo });
const init = commit(repo, { 'README.md': 'init' }, 'init');

console.log('\nignore-build.sh — testes unitários\n');

// T1: preview nunca builda, mesmo com mudança de front.
const comSrc = commit(repo, { 'src/index.ts': 'export {}' }, 'src change');
test('T1: preview com src/ mudado → pula', run({ VERCEL_ENV: 'preview', VERCEL_GIT_PREVIOUS_SHA: init }, repo), 0);

// T2: produção com src/ mudado → builda.
test('T2: produção com src/ mudado → builda', run({ VERCEL_ENV: 'production', VERCEL_GIT_PREVIOUS_SHA: init }, repo), 1);

// T3: produção só com documentação mudada → pula.
const comDocs = commit(repo, { 'docs/nota.md': 'x', 'CHANGELOG.md': 'y' }, 'docs change');
test('T3: produção só docs/ e .md → pula', run({ VERCEL_ENV: 'production', VERCEL_GIT_PREVIOUS_SHA: comSrc }, repo), 0);

// T4: produção só com o grafo do Graphify mudado → pula.
commit(repo, { 'graphify-out/graph.json': '{}' }, 'graphify change');
test('T4: produção só graphify-out/ → pula', run({ VERCEL_ENV: 'production', VERCEL_GIT_PREVIOUS_SHA: comDocs }, repo), 0);

// T5: .env.production contém VITE_* incorporadas pelo Vite e precisa rebuildar.
commit(repo, { '.env.production': 'VITE_FEATURE_AUDIT=true\n' }, 'env production change');
test('T5: produção com .env.production mudado → builda', run({ VERCEL_ENV: 'production', VERCEL_GIT_PREVIOUS_SHA: comDocs }, repo), 1);

// T6: SHA anterior ausente do clone → compara com o commit anterior (HEAD^ mudou .env.production).
test('T6: base inválida → compara com HEAD^ e builda', run({ VERCEL_ENV: 'production', VERCEL_GIT_PREVIOUS_SHA: 'deadbeef' }, repo), 1);

rmSync(repo, { recursive: true, force: true });

// T7: clone raso com 1 único commit: sem HEAD^ o git falha e o script builda (fail-open).
const raso = mkdtempSync(join(tmpdir(), 'ignore-build-shallow-'));
execSync('git init -q', { cwd: raso });
execSync('git config user.email "test@test.com"', { cwd: raso });
execSync('git config user.name "Test"', { cwd: raso });
commit(raso, { 'src/index.ts': 'export {}' }, 'único commit (clone raso)');
test('T7: clone raso (1 commit) em produção → fail-open (builda)', run({ VERCEL_ENV: 'production' }, raso), 1);
rmSync(raso, { recursive: true, force: true });

// T8: produção fora de um repositório git → fail-open (builda).
test('T8: produção sem git → fail-open (builda)', run({ VERCEL_ENV: 'production', HOME: '/nonexistent', PATH: '/usr/bin:/bin' }, '/tmp'), 1);

console.log(`\n${passed} passou(aram), ${failed} falhou(aram).\n`);
if (failed > 0) process.exit(1);
