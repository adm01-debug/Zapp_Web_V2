// db-migrate: o alvo pode ser aplicado quando e' a AUSENTE MAIS ANTIGA; as
// ausentes mais novas ficam para depois e sao listadas. O preflight do workflow
// e' bash real: estes testes o executam com listas simuladas de 0, 1 e 3
// ausentes, e o parser do dry-run e' exercitado com a forma de lista do CLI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { avaliarPlanoDoDryRun } from '../db-audit/dry-run-plan.mjs';

const workflow = await readFile(new URL('../../.github/workflows/db-migrate.yml', import.meta.url), 'utf8');

function blocoDoPreflight() {
  const inicio = workflow.indexOf('- name: Exigir alvo unico ou bundle atomico conhecido');
  const marca = '        run: |\n';
  const corpoInicio = workflow.indexOf(marca, inicio) + marca.length;
  const fim = workflow.indexOf('\n      - name: ', corpoInicio);
  return workflow.slice(corpoInicio, fim).split('\n').map((l) => (l.startsWith('          ') ? l.slice(10) : l)).join('\n');
}

function executarPreflight({ target, local, remoto }) {
  const dir = mkdtempSync(join(tmpdir(), 'preflight-'));
  try {
    // O bloco le supabase/migrations e o ledger remoto. Troca apenas a leitura
    // do ledger (psql-safe) por um arquivo de teste; todo o resto e' bash real.
    for (const v of local) {
      mkdirSync(join(dir, 'supabase/migrations'), { recursive: true });
      writeFileSync(join(dir, `supabase/migrations/${v}_alvo.sql`), '-- teste\n');
    }
    const script = blocoDoPreflight().replace(
      /node scripts\/db-audit\/psql-safe\.mjs[\s\S]*?> \/tmp\/remote-versions/,
      'cat /tmp/remote-teste > /tmp/remote-versions',
    );
    assert.match(script, /cat \/tmp\/remote-teste > \/tmp\/remote-versions/);
    writeFileSync(join(dir, 'preflight.sh'), script);
    const saida = join(dir, 'github-output');
    writeFileSync(saida, '');
    writeFileSync('/tmp/remote-teste', remoto.map((v) => `${v}\n`).join(''));
    writeFileSync('/tmp/github-output-teste', '');
    let stdout = '';
    let codigo = 0;
    try {
      stdout = execFileSync('bash', ['-c', `set -euo pipefail; export GITHUB_OUTPUT=/tmp/github-output-teste TARGET_VERSION=${target} APPLY=false; cd ${dir}; bash preflight.sh`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { codigo = e.status; stdout = String(e.stdout) + String(e.stderr); }
    const output = readFileSync('/tmp/github-output-teste', 'utf8');
    rmSync('/tmp/github-output-teste', { force: true });
    return { codigo, stdout, output };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('preflight: 0 ausentes e alvo ja registrado -> needs_apply=false', () => {
  const r = executarPreflight({ target: '20261229000000', local: ['20261229000000'], remoto: ['20261229000000'] });
  assert.equal(r.codigo, 0, r.stdout);
  assert.match(r.output, /^needs_apply=false$/m);
  assert.match(r.output, /^later_versions=$/m);
});

test('preflight: 1 ausente e o alvo -> needs_apply=true, later vazio', () => {
  const r = executarPreflight({ target: '20261229113000', local: ['20261229000000', '20261229113000'], remoto: ['20261229000000'] });
  assert.equal(r.codigo, 0, r.stdout);
  assert.match(r.output, /^needs_apply=true$/m);
  assert.match(r.output, /^apply_bundle=false$/m);
  assert.match(r.output, /^later_versions=$/m);
});

test('preflight: 3 ausentes e alvo e a mais antiga -> aceita e lista as que ficam para depois', () => {
  const local = ['20261229000000', '20261229113000', '20261229130000', '20261231120000'];
  const r = executarPreflight({ target: '20261229113000', local, remoto: ['20261229000000'] });
  assert.equal(r.codigo, 0, r.stdout);
  assert.match(r.output, /^needs_apply=true$/m);
  assert.match(r.output, /^later_versions=20261229130000,20261231120000$/m);
  assert.match(r.stdout, /ficam para depois \(2\)/);
  assert.match(r.stdout, /- 20261229130000/);
  assert.match(r.stdout, /- 20261231120000/);
});

test('preflight: 3 ausentes e alvo NAO e a mais antiga -> recusa', () => {
  for (const alvo of ['20261229130000', '20261231120000']) {
    const local = ['20261229000000', '20261229113000', '20261229130000', '20261231120000'];
    const r = executarPreflight({ target: alvo, local, remoto: ['20261229000000'] });
    assert.notEqual(r.codigo, 0, `alvo ${alvo} nao pode passar`);
    assert.match(r.stdout, /nao corresponde exatamente/);
  }
});

const CABECALHO = 'DRY RUN: migrations will *not* be pushed to the database.';
const plan = (versions) => [CABECALHO, 'Would push these migrations:', ...versions.map((v) => ` • ${v}_x.sql`)].join('\n');

test('dry-run --mais-antiga: alvo na primeira posicao passa e as seguintes ficam listadas no plano', () => {
  const r = avaliarPlanoDoDryRun({ texto: plan(['20261229113000', '20261229130000', '20261231120000']), esperado: '20261229113000', permitirAteMaisAntiga: true });
  assert.equal(r.ok, true);
  assert.deepEqual(r.migracoes.map((m) => m.version), ['20261229113000', '20261229130000', '20261231120000']);
});

test('dry-run --mais-antiga: alvo que nao e a mais antiga recusa e diz o que vem antes', () => {
  const r = avaliarPlanoDoDryRun({ texto: plan(['20261229113000', '20261229130000']), esperado: '20261229130000', permitirAteMaisAntiga: true });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /nao e' a ausente mais antiga/);
});

test('dry-run --mais-antiga: 1 migration igual ao alvo passa', () => {
  const r = avaliarPlanoDoDryRun({ texto: plan(['20261229113000']), esperado: '20261229113000', permitirAteMaisAntiga: true });
  assert.equal(r.ok, true);
});

test('workflow: o dry-run confere a saida no modo mais-antiga, e o apply segue igual', () => {
  assert.match(workflow, /--esperado "\$TARGET_VERSION" --mais-antiga/);
  assert.match(workflow, /echo "later_versions=/);
});
