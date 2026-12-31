// db-migrate: o alvo pode ser aplicado quando e' a AUSENTE MAIS ANTIGA; as
// ausentes mais novas ficam para depois e sao listadas. O preflight do workflow
// e' bash real: estes testes o executam com listas simuladas de 0, 1 e 3
// ausentes, e o parser do dry-run e' exercitado com a forma de lista do CLI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, cpSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { avaliarPlanoDoDryRun } from '../db-audit/dry-run-plan.mjs';

const workflow = await readFile(new URL('../../.github/workflows/db-migrate.yml', import.meta.url), 'utf8');
const repo = fileURLToPath(new URL('../..', import.meta.url));

function blocoDoPreflight() {
  const inicio = workflow.indexOf('- name: Exigir alvo unico ou bundle atomico conhecido');
  const bloco = workflow.slice(inicio).match(/^        run: ([>|][-+]?)\n/m);
  assert.ok(bloco, "preflight sem run");
  const marca = `        run: ${bloco[1]}\n`;
  const corpoInicio = workflow.indexOf(marca, inicio) + marca.length;
  const quebra = /\n( +)(- name:|if:|env:|run:|uses:)/g;
  quebra.lastIndex = corpoInicio;
  let m = null;
  let fim = workflow.length;
  while ((m = quebra.exec(workflow))) {
    if (m[1].length <= 8) { fim = m.index; break; }
  }
  const corpo = workflow.slice(corpoInicio, fim).split('\n').map((l) => (l.startsWith('          ') ? l.slice(10) : l)).join('\n');
  // run: >- do YAML dobra as linhas num comando so'.
  return bloco[1].startsWith('>') ? corpo.replace(/\n(?!$)/g, ' ').trim() + '\n' : corpo;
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
    if (!existsSync(join(dir, 'scripts/db-audit'))) cpSync(join(repo, 'scripts/db-audit'), join(dir, 'scripts/db-audit'), { recursive: true });
    writeFileSync(join(dir, 'scripts/db-audit/migration-evidence.json'), JSON.stringify({ schema_version: 2, exceptions: [] }));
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

function stepDoWorkflow(nome) {
  const inicio = workflow.indexOf(`      - name: ${nome}`);
  assert.ok(inicio >= 0, `passo ausente no workflow: ${nome}`);
  const bloco = workflow.slice(inicio).match(/^        run: ([>|][-+]?)\n/m);
  assert.ok(bloco, `passo sem run: ${nome}`);
  const marca = `        run: ${bloco[1]}\n`;
  const corpoInicio = workflow.indexOf(marca, inicio) + marca.length;
  // Fim do bloco: primeira chave YAML de passo (8 espacos). Linhas de bash
  // com 10 espacos (ex.: "          ;;") nao sao chave e ficam no corpo.
  let fim = workflow.length;
  let pos = corpoInicio;
  for (const ln of workflow.slice(corpoInicio).split('\n')) {
    // chave YAML de passo tem 8 espacos e nao e' linha de bash (case/fi/done/echo...).
    if (/^ {8}(- name: |if: |env: |run: |uses:)/.test(ln)) { break; }
    if (/^ {6}- /.test(ln) || /^ {0,4}[a-z_-]+:/.test(ln)) { break; }
    if (/^ {0,6}\S/.test(ln)) { break; }
    pos += ln.length + 1;
  }
  fim = pos;
  const corpo = workflow.slice(corpoInicio, fim).split('\n').map((l) => (l.startsWith('          ') ? l.slice(10) : l)).join('\n');
  return corpo;
}

// Simula o execucao completa do job num checkout descartavel: preflight real,
// isolamento real, e um `supabase` falso no PATH que registra o que o push
// enxerga (os .sql de supabase/migrations que ainda faltam no ledger).
// Troca so' a leitura do ledger (psql-safe) por um arquivo de teste que devolve
// as versions do ledger entre as versions locais, na forma do ledger real.
function montarPreflight() {
  const leitura = [/node scripts\/db-audit\/psql-safe\.mjs[\s\S]*?> \/tmp\/remote-versions/, 'cat "$DIR_TESTE/ledger-remoto.txt" > /tmp/remote-versions; if [ -f "$DIR_TESTE/aplicadas.txt" ]; then cat "$DIR_TESTE/aplicadas.txt" >> /tmp/remote-versions; fi'];
  return blocoDoPreflight().replace(leitura[0], () => leitura[1]);
}

function executarIsolamento({ target, local, remoto }) {
  const dir = mkdtempSync(join(tmpdir(), 'isolar-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: dir });
    execFileSync('git', ['config', 'user.email', 'teste@exemplo.invalid'], { cwd: dir });
    execFileSync('git', ['config', 'user.name', 'teste'], { cwd: dir });
    mkdirSync(join(dir, 'supabase/migrations'), { recursive: true });
    for (const v of local) writeFileSync(join(dir, `supabase/migrations/${v}_teste.sql`), `-- ${v}\nSELECT 1;\n`);
    execFileSync('git', ['add', '-A'], { cwd: dir });
    execFileSync('git', ['commit', '-q', '-m', 'inicial'], { cwd: dir });
    writeFileSync(join(dir, 'ledger-remoto.txt'), remoto.map((v) => `${v}\n`).join(''));
    const script = montarPreflight();
    assert.match(script, /cat "\$DIR_TESTE\/ledger-remoto\.txt" > \/tmp\/remote-versions/);
    if (!existsSync(join(dir, 'scripts/db-audit'))) cpSync(join(repo, 'scripts/db-audit'), join(dir, 'scripts/db-audit'), { recursive: true, filter: (f) => !f.endsWith('node_modules') });
    // O drift confere as migrations tambem contra o manifesto de evidencias;
    // o fixture usa o manifesto vazio (so' as migrations do teste existem).
    writeFileSync(join(dir, 'scripts/db-audit/migration-evidence.json'), JSON.stringify({ schema_version: 2, exceptions: [] }));
    writeFileSync(join(dir, '.gitignore'), 'bin/\n!bin/psql-fake\n!bin/supabase\nledger-remoto.txt\n*.txt\n*.sh\n*.out\n');
    writeFileSync(join(dir, 'preflight.sh'), script);
    writeFileSync(join(dir, 'isolar.sh'), stepDoWorkflow('Isolar o alvo no checkout (tirar as versions posteriores de supabase/migrations)'));
    writeFileSync(join(dir, 'dryrun.sh'), stepDoWorkflow('Dry-run oficial do Supabase CLI'));
    writeFileSync(join(dir, 'paridade.sh'), stepDoWorkflow('Provar paridade integral apos aplicacao'));
    writeFileSync(join(dir, 'apply.sh'), stepDoWorkflow('Aplicar alvo unico ou bundle ordenado autorizado'));
    const bin = join(dir, 'bin'); mkdirSync(bin, { recursive: true });
    const psqlFake = join(dir, 'psql-fake');
    // O drift le o ledger em JSON (um objeto por linha). As versions sem registro
// no ledger real nao tem linha aqui e o psql falso so as omite.
writeFileSync(psqlFake, `#!/bin/sh\nfor v in $(cat "$DIR_TESTE/ledger-remoto.txt" "$DIR_TESTE/aplicadas.txt" 2>/dev/null); do printf '{"version":"%s","name":"%s_teste","statements":null}\\n' "$v" "$v"; done\nexit 0\n`, { mode: 0o755 });
    // supabase falso: registra a pasta que o passo de dry-run/apply enxerga. As
    // versions ja registradas (ledger inicial + as do apply) saem da lista.
    const supabase = join(bin, 'supabase');
    writeFileSync(supabase, `#!/bin/sh
# O CLI roda na raiz do checkout; no teste a raiz e' a pasta de teste, entao
# supabase/migrations e' o que o isolamento (git mv) deixou.
ls supabase/migrations/*.sql | xargs -n1 basename | sort > "$DIR_TESTE/arquivos.txt"
cat "$DIR_TESTE/ledger-remoto.txt" > "$DIR_TESTE/ja.txt"
[ -f "$DIR_TESTE/aplicadas.txt" ] && cat "$DIR_TESTE/aplicadas.txt" >> "$DIR_TESTE/ja.txt"
sort -o "$DIR_TESTE/ja.txt" "$DIR_TESTE/ja.txt"
: > "$DIR_TESTE/pendentes.txt"
while IFS= read -r f; do
  v=$(printf '%s' "$f" | cut -c1-14)
  grep -Fxq "$v" "$DIR_TESTE/ja.txt" || printf '%s\n' "$f" >> "$DIR_TESTE/pendentes.txt"
done < "$DIR_TESTE/arquivos.txt"
case "$*" in
  *--dry-run*)
    cp "$DIR_TESTE/pendentes.txt" "$DIR_TESTE/dry-vistos.txt"
    printf 'DRY RUN: migrations will *not* be pushed to the database.\\n'
    printf 'Would push these migrations:\\n'
    sed 's/^/ \\xe2\\x80\\xa2 /' "$DIR_TESTE/dry-vistos.txt"
    ;;
  *)
    cp "$DIR_TESTE/pendentes.txt" "$DIR_TESTE/push-enxergou.txt"
    echo "PUSH $*" >> "$DIR_TESTE/push-chamadas.txt"
    cut -c1-14 "$DIR_TESTE/push-enxergou.txt" >> "$DIR_TESTE/aplicadas.txt"
    ;;
esac
exit 0
`, { mode: 0o755 });
    const output = join(dir, 'github-output');
    writeFileSync(output, '');
    const env = {
      ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_OUTPUT: output,
      TARGET_VERSION: String(target), APPLY: 'false',
      SUPABASE_DB_URL: process.env.SUPABASE_DB_URL_FAKE || 'postgres://fake@fake/fake',
      DIR_TESTE: dir,
    };
    const rodar = (arq, extra = {}) => {
      try {
        const stdout = execFileSync('bash', ['-c', `set -euo pipefail; cd ${JSON.stringify(dir)}; bash ${arq}`], { encoding: 'utf8', env: { ...env, ...extra } });
        return { codigo: 0, stdout };
      } catch (e) { return { codigo: e.status, stdout: String(e.stdout) + String(e.stderr) }; }
    };
    const r1 = rodar('preflight.sh');
    const saida = readFileSync(output, 'utf8');
    const later = (/^later_versions=(.*)$/m.exec(saida) || [])[1] || '';
    if (r1.codigo !== 0) return { codigo: r1.codigo, stdout: r1.stdout, saida, later, visto: null, pushArgs: null, dryViu: null, paridade: null };
    const r2 = rodar('isolar.sh', { ALVO_VERSION: String(target), LATER_VERSIONS: later });
      let visto = null;
    let pushArgs = null;
    let dryViu = null;
    let paridade = null;
    if (r2.codigo === 0) {
      const r3 = rodar('dryrun.sh', { TARGET_VERSION: String(target), APPLY_BUNDLE: 'false' });
      if (r3.codigo === 0) {
        dryViu = readFileSync(join(dir, 'dry-vistos.txt'), 'utf8').trim().split('\n').filter(Boolean).map((f) => f.slice(0, 14));
        // passo de apply: roda o mesmo CLI falso que o dry-run chamou; nesse
        // modo ele registra o que enxergou e marca as versions como aplicadas.
        const rA2 = rodar('apply.sh', {
          TARGET_VERSION: String(target), APPLY_BUNDLE: 'false', APPLY: 'true',
          SUPABASE_DB_URL: 'postgres://fake@fake/fake', DIR_TESTE: dir,
        });
        visto = readFileSync(join(dir, 'push-enxergou.txt'), 'utf8').trim().split('\n').filter(Boolean).map((f) => f.slice(0, 14));
        pushArgs = readFileSync(join(dir, 'push-chamadas.txt'), 'utf8').trim();
        // paridade: psql falso devolve o ledger inicial + as versions aplicadas;
        // o drift compara a copia das migrations (sem as de later_versions).
        const r4 = rodar('paridade.sh', {
          ALVO_VERSION: String(target), LATER_VERSIONS: later, APPLY: 'true',
          DESTINO_URL: 'postgres://fake@fake/fake', PSQL_BIN: psqlFake, LEDGER_RETRY_DELAYS_MS: '',
        });
        let copiaTem = '';
        try {
          copiaTem = execFileSync('bash', ['-c', 'ls /tmp/paridade-migrations/supabase/migrations/*.sql | xargs -n1 basename | sort'], { encoding: 'utf8' });
        } catch { copiaTem = ''; }
        paridade = { codigo: r4.codigo, stdout: r4.stdout, copiaTem };
      }
    }
    return { codigo: r2.codigo, stdout: r2.stdout, saida, later, visto, pushArgs, dryViu, paridade };
  } finally {
    for (const f of ['/tmp/versions-posteriores-movidas', '/tmp/missing-apos-isolar']) rmSync(f, { force: true });
    rmSync(dir, { recursive: true, force: true });
  }
}


const local3 = ['20261229000000', '20261229113000', '20261229130000', '20261231120000'];
const remoto = ['20261229000000'];

test('principal: 3 ausentes e alvo e a mais antiga -> o push enxerga so 1 arquivo, o alvo', () => {
  const r = executarIsolamento({ target: '20261229113000', local: local3, remoto });
  assert.equal(r.codigo, 0, r.stdout);
  assert.equal(r.later, '20261229130000,20261231120000');
  assert.deepEqual(r.dryViu, ['20261229113000']);
  assert.deepEqual(r.visto, ['20261229113000']);
  assert.match(r.pushArgs, /--include-all/);
  assert.match(r.stdout, /so o alvo 20261229113000 fica ausente para o CLI/);
});

test('paridade: aceita como ausentes so as versions de later_versions', () => {
  const r = executarIsolamento({ target: '20261229113000', local: local3, remoto });
  assert.equal(r.codigo, 0, r.stdout);
  assert.equal(r.paridade?.codigo, 0, `${r.paridade?.stdout}`);
  const saida = r.paridade?.stdout || '';
  assert.doesNotMatch(saida, /20261229130000 \| /);
  assert.doesNotMatch(saida, /20261231120000 \| /);
  assert.match(r.paridade?.copiaTem || '', /20261229113000_teste\.sql/);
  assert.doesNotMatch(r.paridade?.copiaTem || '', /20261229130000_teste\.sql|20261231120000_teste\.sql/);
});

test('paridade: ausente fora de later_versions continua sendo drift', () => {
  // O passo de paridade e' a ultima barreira: se um arquivo fora de
  // later_versions estiver no checkout e nao no ledger, a copia o mantem e o
  // drift acusa. Exercita o passo isolado com um psql falso que devolve o
  // ledger remoto (sem 20261230000000).
  const dir = mkdtempSync(join(tmpdir(), 'paridade-drift-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: dir });
    mkdirSync(join(dir, 'supabase/migrations'), { recursive: true });
    for (const v of ['20261229000000', '20261229113000', '20261229130000', '20261230000000']) {
      writeFileSync(join(dir, `supabase/migrations/${v}_teste.sql`), `-- ${v}\nSELECT 1;\n`);
    }
    cpSync(join(repo, 'scripts/db-audit'), join(dir, 'scripts/db-audit'), { recursive: true, filter: (f) => !f.endsWith('node_modules') });
    writeFileSync(join(dir, 'scripts/db-audit/migration-evidence.json'), JSON.stringify({ schema_version: 2, exceptions: [] }));
    writeFileSync(join(dir, 'paridade.sh'), stepDoWorkflow('Provar paridade integral apos aplicacao'));
    const psqlFake = join(dir, 'psql-fake');
    writeFileSync(psqlFake, `#!/bin/sh\nfor v in 20261229000000 20261229113000 20261229130000; do printf '{"version":"%s","name":"%s_teste","statements":null}\\n' "$v" "$v"; done\nexit 0\n`, { mode: 0o755 });
    let r;
    try {
      const stdout = execFileSync('bash', ['-c', 'set -euo pipefail; bash paridade.sh'], {
        cwd: dir, encoding: 'utf8',
        env: { ...process.env, ALVO_VERSION: '20261229113000', LATER_VERSIONS: '20261229130000', DESTINO_URL: 'postgres://fake@fake/fake', PSQL_BIN: psqlFake, LEDGER_RETRY_DELAYS_MS: '' },
      });
      r = { codigo: 0, stdout };
    } catch (e) { r = { codigo: e.status, stdout: String(e.stdout) + String(e.stderr) }; }
    const copia = execFileSync('bash', ['-c', 'ls /tmp/paridade-migrations/supabase/migrations/*.sql | xargs -n1 basename | sort'], { encoding: 'utf8' });
    assert.match(copia, /20261230000000_teste\.sql/);
    assert.doesNotMatch(copia, /20261229130000_teste\.sql/);
    assert.notEqual(r.codigo, 0, `drift deveria falhar: ${r.stdout}`);
    assert.match(r.stdout, /20261230000000 \| /);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('1 ausente e o alvo -> nada a mover e push ve so o alvo', () => {
  const r = executarIsolamento({ target: '20261229113000', local: ['20261229000000', '20261229113000'], remoto: ['20261229000000'] });
  assert.equal(r.codigo, 0, r.stdout);
  assert.equal(r.later, '');
  assert.deepEqual(r.dryViu, ['20261229113000']);
  assert.deepEqual(r.visto, ['20261229113000']);
});

test('0 ausentes e alvo registrado -> preflight dispensa isolamento', () => {
  const r = executarIsolamento({ target: '20261229000000', local: ['20261229000000'], remoto: ['20261229000000'] });
  assert.equal(r.codigo, 0, r.stdout);
  assert.match(r.saida, /^needs_apply=false$/m);
  // com needs_apply=false o passo de isolamento nao roda (if do workflow),
  // entao nada e' movido e nenhum push e' simulado.
  assert.doesNotMatch(r.stdout, /^PUSH /m);
  assert.equal(r.visto, null);
});

test('alvo que nao e a mais antiga -> recusado no preflight, nada movido', () => {
  const r = executarIsolamento({ target: '20261229130000', local: local3, remoto });
  assert.notEqual(r.codigo, 0);
  assert.match(r.stdout, /nao corresponde exatamente/);
  assert.equal(r.visto, null);
});

test('dry-run de sempre: sem --mais-antiga no workflow, e o parser de sempre', () => {
  assert.doesNotMatch(workflow, /--mais-antiga/);
  assert.match(stepDoWorkflow('Dry-run oficial do Supabase CLI'), /dry-run-plan\.mjs --arquivo dry-run\.out --esperado "\$TARGET_VERSION"\n/);
  const uma = avaliarPlanoDoDryRun({ texto: plan(['20261229113000']), esperado: '20261229113000' });
  assert.equal(uma.ok, true);
  const duas = avaliarPlanoDoDryRun({ texto: plan(['20261229113000', '20261229130000']), esperado: '20261229113000' });
  assert.equal(duas.ok, false);
});

test('workflow: isolamento usa git mv so para later_versions e paridade roda o drift na copia', () => {
  const iso = stepDoWorkflow('Isolar o alvo no checkout (tirar as versions posteriores de supabase/migrations)');
  assert.match(iso, /git mv "supabase\/migrations\/\$\{ARQS\[0\]\}" "\$ROOT\/\$\{ARQS\[0\]\}"/);
  assert.match(iso, /comm -23 <\(find supabase\/migrations[^\n]*\/tmp\/remote-versions/);
  assert.match(iso, /so o alvo \$TARGET_VERSION fica ausente para o CLI/);
  assert.match(iso, /\[ "\$\(\(10#\$V\)\)" -gt "\$\(\(10#\$TARGET_VERSION\)\)" \]/);
  const cabIso = workflow.slice(workflow.indexOf('      - name: Isolar o alvo no checkout'), workflow.indexOf('        run: |', workflow.indexOf('      - name: Isolar o alvo no checkout')));
  assert.match(cabIso, /if: steps\.preflight\.outputs\.needs_apply == 'true' && steps\.preflight\.outputs\.apply_bundle == 'false'/);
  const par = stepDoWorkflow('Provar paridade integral apos aplicacao');
  assert.match(par, /MIGRATIONS_DIR="\$root\/supabase\/migrations" node scripts\/db-audit\/check-migration-drift\.mjs/);
  assert.match(par, /later_versions so aceita versions posteriores ao alvo/);
  const inicioPar = workflow.indexOf('      - name: Provar paridade integral apos aplicacao');
  const envPar = workflow.slice(inicioPar, workflow.indexOf('        run: |', inicioPar));
  assert.match(envPar, /LATER_VERSIONS: \$\{\{ steps\.preflight\.outputs\.later_versions \}\}/);
});
