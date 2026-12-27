import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// As frases vigiadas (contagem de workflows, politica de strict) moram em docs/agentes/github-ci.md;
// CLAUDE.md e so `@AGENTS.md`.
const CLAUDE = join(RAIZ, 'docs/agentes/github-ci.md');
const PLANO = join(RAIZ, 'docs/audits/PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01.md');
const BASELINE = join(RAIZ, 'scripts/ci/github-settings-baseline.json');
const P006 = join(RAIZ, 'docs/reconciliation/tasks/P006.json');
const README_CI = join(RAIZ, 'docs/ci/README.md');
const DIR_WF = join(RAIZ, '.github', 'workflows');
const DB_MIGRATE = join(DIR_WF, 'db-migrate.yml');
const BUN_LOCK = join(RAIZ, 'bun.lock');

const ETAPAS_TRA009 = ['E01', 'E11', 'E55', 'E56', 'E62', 'E76', 'E93', 'E95', 'E96'];

const MARCA = {
  DONE_VERIFIED: 'x', IMPLEMENTED_AWAITING_RUNTIME_EVIDENCE: '~', PARTIAL: '~', NEEDS_REVALIDATION: '~',
  SUPERSEDED: '!', NOT_IMPLEMENTED: ' ', PRODUCT_DECISION_REQUIRED: ' ', BLOCKED_TECHNICAL: ' ',
};
const OVERRIDES = { E11: 'x', E24: ' ', E38: 'x', E39: 'x', E95: 'x' };
const ESTADOS = ['CONCLUÍDA', 'AGUARDA RUNTIME', 'PARCIAL', 'PRECISA REVALIDAÇÃO',
  'REVOGADA', 'PENDENTE', 'DECISÃO PENDENTE', 'BLOQUEIO TÉCNICO'];
const NAO_CONCLUIDOS = new Set(['AGUARDA RUNTIME', 'PARCIAL', 'PRECISA REVALIDAÇÃO']);
const CONTAGEM_ANTIGA = [/dos\s+17\s+workflows/i, /17\s+no\s+total/i, /14\s+workflows/i, /14\s+arquivos/i];
const TOCA_STRICT_FALSE = /strict[ ]*[:=][ ]*`?false|`strict`[^\n]{0,40}`false`/i;
const ROTULO_HISTORICO = /revogad|REVOGAD|históric|HISTÓRIC|superad|SUPERAD|reconciliad|Reconcilia/;
const RE_ITEM = /^\s*-\s*\[([  xX~!])\]\s*\*\*(E\d{1,3})\*\*/;
const RE_RECON = /^\|\s*\*\*(E\d{1,3})\*\*[^|]*\|\s*`[\[(]([ x~!])[\])]`\s*\*{0,2}([A-ZÇÃÉÍÓÚÊÔÂÀ\- ]+)/;

const linhas = (t) => t.split('\n');
const paragrafos = (t) => t.split(/\n[ \t]*\n/);
const achata = (t) => t.replace(/\s+/g, ' ');

function violacoesContagemClaude(texto, totalYaml) {
  const out = [];
  for (const l of linhas(texto)) {
    for (const re of CONTAGEM_ANTIGA) {
      if (re.test(l)) out.push('contagem antiga');
    }
  }
  const chato = achata(texto);
  if (!new RegExp(`\\*\\*${totalYaml}\\*\\* arquivos em \`\.github/workflows/\``).test(chato)) {
    out.push(`CLAUDE.md nao declara os ${totalYaml} arquivos de .github/workflows/`);
  }
  if (!texto.includes('docs/ci/README.md')) {
    out.push('fonte canonica ausente');
  }
  return out;
}

function violacoesStrictClaude(texto) {
  const out = [];
  for (const p of paragrafos(texto)) {
    if (!TOCA_STRICT_FALSE.test(p)) continue;
    if (ROTULO_HISTORICO.test(p)) continue;
    out.push('strict=false sem rotulo');
  }
  return out;
}

function checkboxesDoPlano(plano) {
  const mapa = new Map();
  for (const l of linhas(plano)) {
    const m = RE_ITEM.exec(l);
    if (m) mapa.set(m[2], m[1].toLowerCase());
  }
  return mapa;
}

function estadoEsperado(tarefa, overrides = {}) {
  if (overrides[tarefa.id]) return overrides[tarefa.id];
  return MARCA[tarefa.status];
}

function violacoesChecklist(plano, tarefas, overrides = {}) {
  const out = [];
  const mapa = checkboxesDoPlano(plano);
  for (const t of tarefas) {
    const marca = mapa.get(t.id);
    if (marca === undefined) {
      out.push(`${t.id}: sem checkbox`);
    } else if (marca !== estadoEsperado(t, overrides)) {
      out.push(`${t.id}: checkbox divergente`);
    }
  }
  return out;
}

function reconciliacao(plano) {
  const mapa = new Map();
  for (const l of linhas(plano)) {
    const m = RE_RECON.exec(l);
    if (m) mapa.set(m[1], { marca: m[2], estado: m[3].trim(), linha: l });
  }
  return mapa;
}

function violacoesReconciliacao(plano, tarefas, overrides = {}, etapasExigidas = ETAPAS_TRA009) {
  const out = [];
  const rec = reconciliacao(plano);
  const precisa = new Set(etapasExigidas);
  for (const t of tarefas) {
    const declaradoOriginal = t.documentation.original_claim === 'CHECKED' ? 'x' : ' ';
    if (estadoEsperado(t, overrides) !== declaradoOriginal) precisa.add(t.id);
  }
  for (const id of precisa) {
    if (!rec.has(id)) out.push(`${id}: sem tabela`);
  }
  for (const [id, r] of rec) {
    if (!ESTADOS.includes(r.estado)) out.push(`${id}: estado invalido`);
    if (NAO_CONCLUIDOS.has(r.estado) && r.marca === 'x') out.push(`${id}: x invalido`);
    const t = tarefas.find((x) => x.id === id);
    if (t && r.marca !== estadoEsperado(t, overrides)) {
      out.push(`${id}: tabela divergente`);
    }
  }
  return out;
}

function blocosSuperados(plano) {
  const ls = linhas(plano);
  const blocos = new Map();
  for (let i = 0; i < ls.length; i += 1) {
    const m = RE_ITEM.exec(ls[i]);
    if (!m) continue;
    let fim = i + 1;
    while (fim < ls.length && !RE_ITEM.test(ls[fim]) && !ls[fim].startsWith('### ')) fim += 1;
    blocos.set(m[2], { marca: m[1].toLowerCase(), texto: ls.slice(i, fim).join('\n') });
  }
  return blocos;
}

function linhasDaReconciliacao(plano) {
  const ls = linhas(plano);
  const ini = ls.findIndex((l) => /^##\s+Reconciliação TRA-009/.test(l));
  if (ini === -1) return null;
  const out = [];
  for (let i = ini + 1; i < ls.length; i += 1) {
    if (/^##\s/.test(ls[i])) break;
    if (ls[i].startsWith('|')) out.push(ls[i]);
  }
  return out;
}

function violacoesCelulaTruncada(plano) {
  const tabela = linhasDaReconciliacao(plano);
  if (tabela === null) return ['plano sem a secao "## Reconciliação TRA-009"'];
  return tabela
    .filter((l) => l.includes('…'))
    .map(() => 'celula cortada');
}

function violacoesCabecalhoDuplicado(plano) {
  const out = [];
  const vistos = new Map();
  linhas(plano).forEach((l, i) => {
    const m = /^##\s+(.+?)\s*$/.exec(l);
    if (!m) return;
    if (vistos.has(m[1])) out.push('cabecalho duplicado');
    else vistos.set(m[1], i);
  });
  return out;
}

const SECAO_ABERTURA = '### Etapas superadas pela política vigente';

// Linha por linha o que foi medido em 02/10 (adendo do plano). A tabela de abertura é HISTÓRICA:
// a evidência de uma etapa não pode ser trocada pelo texto de outra (foi o defeito da E13).
const ABERTURA_ESPERADA = {
  E01: '| **E01** restaurar `strict=false` | SUPERADA | medido `strict=false`, mas a política da casa é `true`; aplicar E01 deixaria o guard da casa em conflito permanente com a configuração |',
  E13: '| **E13** criar `settings-guard.yml` | JÁ EXISTIA desde `#1436` (`4ba2e1b94`) | `.github/workflows/settings-guard.yml`, schedule de 6 h; a §1 deste plano não o listou |',
  E14: '| **E14** `github-settings-guard.mjs` + testes | JÁ EXISTIA desde `#1436` (`4ba2e1b94`) | 6 testes verdes; o script **restaura via `PATCH`** — é ele que sustenta a política `strict=true` |',
  E16: '| **E16** apagar `auto-update-pr-branch.yml` | SUPERADA | não é código morto: o cabeçalho do próprio arquivo registra reativação em 01/10 para a política `strict=true` |',
};

function tabelaDeAbertura(plano) {
  const ls = linhas(plano);
  const ini = ls.findIndex((l) => l.trim() === SECAO_ABERTURA);
  if (ini === -1) return null;
  const out = [];
  for (let i = ini + 1; i < ls.length && !ls[i].startsWith('#'); i += 1) {
    if (ls[i].startsWith('|')) out.push(ls[i]);
  }
  return out;
}

function evidenciaDa(linha) {
  return linha.split('|').slice(3, -1).join('|').trim();
}

function evidenciasDaAbertura(tabela) {
  return tabela.filter((l) => /^\|\s*\*\*E\d{1,3}\*\*/.test(l)).map(evidenciaDa);
}

function violacoesTabelaAbertura(plano, esperadas = ABERTURA_ESPERADA) {
  const tabela = tabelaDeAbertura(plano);
  if (tabela === null) return [`plano sem a secao "${SECAO_ABERTURA}"` ];
  const out = [];
  for (const [id, linha] of Object.entries(esperadas)) {
    const atual = tabela.find((l) => l.startsWith(`| **${id}**`));
    if (atual === undefined) out.push(`${id}: linha ausente na tabela de abertura`);
    else if (atual !== linha) out.push(`${id}: evidencia da abertura divergente`);
  }
  const evidencias = evidenciasDaAbertura(tabela);
  if (new Set(evidencias).size !== evidencias.length) {
    out.push('evidencia repetida entre linhas da tabela de abertura');
  }
  return out;
}

const CLAUDE_ANTES = [
  '**Plano vigente:** auditoria exaustiva dos 17 workflows + meta CI score 10/10.',
  'Auditoria dos 14 workflows + 3 dinâmicos (17 total), da branch protection.',
  'são 14 arquivos em `.github/workflows/` e mais 3 dinâmicos — 17 no total.',
  'Antes de qualquer `github_update_branch_protection`, ler o estado e repetir `strict: false`.',
].join('\n\n');

const CLAUDE_DEPOIS = [
  '**Plano vigente:** auditoria exaustiva dos **17** arquivos em `.github/workflows/` (+3 dinâmicos).',
  'A fonte canônica do inventário é o gerado `docs/ci/README.md`.',
  '**Correção de 2026-10-01 — HISTÓRICA, SUPERADA por E15(b):** repetir `strict: false` está REVOGADO.',
].join('\n\n');

const TAREFA_E76 = { id: 'E76', status: 'IMPLEMENTED_AWAITING_RUNTIME_EVIDENCE', documentation: { original_claim: 'CHECKED' } };
const TAREFA_E62 = { id: 'E62', status: 'PARTIAL', documentation: { original_claim: 'UNCHECKED' } };

const PLANO_ANTES = [
  '- [x] **E76** - `bunx playwright@1.63.0` -> `bunx playwright`.',
  '- [ ] **E62** - Destino do `db-migrate.yml`.',
].join('\n');

const PLANO_DEPOIS = [
  '- [~] **E76** - AGUARDA RUNTIME (paridade 1.63.0 entre lock e workflows).',
  '- [~] **E62** - PARCIAL (12 contratos extraidos).',
  '| **E76** | `[~]` AGUARDA RUNTIME | `bun.lock` + os 3 workflows (1.63.0) | nao ha mismatch; remover o pin e opcao da E75 |',
  '| **E62** | `[~]` PARCIAL | PR #1778 | guardas de DB preservadas |',
].join('\n');

const RECON_TRUNCADA = [
  '## Reconciliação TRA-009 — estados, evidências e limitações (2026-10-05)',
  '',
  '| Etapa | Estado reconciliado | Evidência (PR) | Limitação |',
  '|---|---|---|---|',
  '| **E03** | `[~]` AGUARDA RUNTIME | PR #1343 | DB Live Guard atual verd… |',
  '',
  '## 0. Sumário executivo — o que está quebrado agora',
].join('\n');

const RECON_COMPLETA = [
  '## Reconciliação TRA-009 — estados, evidências e limitações (2026-10-05)',
  '',
  '| Etapa | Estado reconciliado | Evidência (PR) | Limitação |',
  '|---|---|---|---|',
  '| **E03** | `[~]` AGUARDA RUNTIME | PR #1343 | DB Live Guard atual verde. |',
  '',
  '## 0. Sumário executivo — o que está quebrado agora',
].join('\n');

test('fixture: CLAUDE.md com contagem antiga e strict=false solto e rejeitado', () => {
  assert.ok(violacoesContagemClaude(CLAUDE_ANTES, 16).length > 0);
  assert.ok(violacoesStrictClaude(CLAUDE_ANTES).length > 0);
});

test('fixture: CLAUDE.md corrigido passa (16 arquivos, fonte gerada, strict=false rotulado)', () => {
  assert.deepEqual(violacoesContagemClaude(CLAUDE_DEPOIS, 17), []);
  assert.deepEqual(violacoesStrictClaude(CLAUDE_DEPOIS), []);
});

test('fixture: etapa que aguarda runtime marcada [x] e rejeitada, [~] passa', () => {
  assert.ok(violacoesChecklist(PLANO_ANTES, [TAREFA_E76]).length > 0);
  assert.deepEqual(violacoesChecklist(PLANO_DEPOIS, [TAREFA_E76]), []);
  assert.deepEqual(violacoesChecklist(PLANO_DEPOIS, [TAREFA_E62]), []);
});

test('fixture: discrepancia sem linha na tabela de reconciliacao e rejeitada', () => {
  assert.ok(
    violacoesReconciliacao('- [~] **E62** - PARCIAL.', [TAREFA_E62], {}, []).length > 0,
    'E62 divergente sem linha na tabela tinha de ser rejeitado',
  );
  assert.deepEqual(violacoesReconciliacao(PLANO_DEPOIS, [TAREFA_E62, TAREFA_E76], {}, []), []);
});

test('fixture: celula cortada em "…" e cabecalho "## " duplicado sao rejeitados', () => {
  assert.ok(violacoesCelulaTruncada(RECON_TRUNCADA).length > 0);
  assert.deepEqual(violacoesCelulaTruncada(RECON_COMPLETA), []);
  assert.deepEqual(violacoesCelulaTruncada(`${RECON_COMPLETA}\n\n## 0. Sumário executivo\n| x | outro… |`), []);
  assert.ok(violacoesCabecalhoDuplicado('## 0. Sumário executivo\n## 0. Sumário executivo').length > 0);
  assert.deepEqual(violacoesCabecalhoDuplicado(RECON_COMPLETA), []);
});

test('inventario: 26 YAML em .github/workflows e a fonte gerada em paridade', async () => {
  const arquivos = (await readdir(DIR_WF)).filter((f) => /\.ya?ml$/.test(f));
  assert.equal(arquivos.length, 26);
  const readme = await readFile(README_CI, 'utf8');
  assert.match(readme, /\*\*26 workflows\.\*\*/);
  for (const f of arquivos) assert.ok(readme.includes(f));
});

test('docs/agentes/github-ci.md: contagem atual e fonte canonica (sem 14/17)', async () => {
  assert.deepEqual(violacoesContagemClaude(await readFile(CLAUDE, 'utf8'), 26), []);
});

test('docs/agentes/github-ci.md: politica unica de strict, coerente com o baseline', async () => {
  const claude = await readFile(CLAUDE, 'utf8');
  const baseline = JSON.parse(await readFile(BASELINE, 'utf8'));
  // O documento diz o mesmo valor do baseline; `false` solto continua exigindo motivo e data de revisao.
  const { strict } = baseline.branch_protection_main;
  assert.match(claude, new RegExp(`\\|\\s*Branch protection — \`strict\`\\s*\\|\\s*\\*\\*\`${strict}\`\\*\\*`));
  if (strict) assert.deepEqual(violacoesStrictClaude(claude), []);
  else assert.match(claude, /`strict` \| \*\*`false`\*\* desde [^|]*Revisar em \d{2}\/\d{2}\/\d{4}/);
  assert.match(claude, /403 administrativo é limite de evidência/i);
});

test('plano: cada checkbox bate com o estado reconciliado do P006', async () => {
  const plano = await readFile(PLANO, 'utf8');
  const { tasks } = JSON.parse(await readFile(P006, 'utf8'));
  assert.equal(tasks.length, 100);
  assert.deepEqual(violacoesChecklist(plano, tasks, OVERRIDES), []);
});

test('plano: tabela de reconciliacao cobre as discrepancias e as etapas do TRA-009', async () => {
  const plano = await readFile(PLANO, 'utf8');
  const { tasks } = JSON.parse(await readFile(P006, 'utf8'));
  assert.deepEqual(violacoesReconciliacao(plano, tasks, OVERRIDES), []);
});

test('plano: nenhuma etapa superada pede reexecucao', async () => {
  for (const [id, b] of blocosSuperados(await readFile(PLANO, 'utf8'))) {
    if (b.marca !== '!') continue;
    assert.match(b.texto, /SUPERAD|REVOGAD/i);
  }
});

test('plano: inventario atual e 21 YAML com fonte gerada', async () => {
  const plano = await readFile(PLANO, 'utf8');
  const chato = achata(plano);
  assert.match(chato, /\*\*21\*\* arquivos YAML em `\.github\/workflows\/`/);
  assert.ok(plano.includes('docs/ci/README.md'));
  assert.ok(plano.includes('render-workflow-docs.mjs'));
  assert.match(chato, /403[^.]*limite de evidência/i);
  for (const id of ETAPAS_TRA009) assert.ok(plano.includes(id));
});

test('E62/E76: os numeros citados conferem com o repositorio', async () => {
  const plano = await readFile(PLANO, 'utf8');
  const rec = reconciliacao(plano);

  const linhasDb = (await readFile(DB_MIGRATE, 'utf8')).split('\n');
  if (linhasDb.at(-1) === '') linhasDb.pop();
  const e62 = rec.get('E62');
  assert.ok(e62);
  assert.ok(e62.linha.includes(`${linhasDb.length} linhas`));
  assert.match(e62.linha, /guardas de DB|pós-apply/i);

  const lock = await readFile(BUN_LOCK, 'utf8');
  // W39: extrair versão do bun.lock em vez de pinar literalmente (ex.: playwright@1.63.0).
  // Assim o bump do Playwright no Dependabot não exige editar este arquivo.
  const pwMatch = lock.match(/playwright@(\d+\.\d+\.\d+)/);
  assert.ok(pwMatch, 'playwright deve estar no bun.lock');
  const pwVer = pwMatch[1];
  const pwEsc = pwVer.replace(/\./g, '\\.');
  assert.ok(new RegExp(`playwright-core@${pwEsc}`).test(lock), `playwright-core@${pwVer} deve estar no bun.lock`);
  assert.ok(new RegExp(`@playwright/test@${pwEsc}`).test(lock), `@playwright/test@${pwVer} deve estar no bun.lock`);

  const tres = ['ci.yml', 'e2e-logado.yml', 'e2e-talkx.yml'];
  for (const f of ['ci.yml', 'e2e-talkx.yml']) {
    const wf = await readFile(join(DIR_WF, f), 'utf8');
    assert.ok(wf.includes(`playwright@${pwVer}`), `${f} deve usar playwright@${pwVer} (versao do bun.lock)`);
  }
  // O workflow isolado usa os browsers da imagem fixada, sem reinstalação no host.
  // A paridade com o lock continua obrigatória, agora no digest consumido pelo controller.
  const logado = await readFile(join(DIR_WF, 'e2e-logado.yml'), 'utf8');
  assert.match(logado, /bash scripts\/e2e-isolated\/run\.sh suite\b/);
  const images = JSON.parse(await readFile(join(RAIZ, 'scripts/e2e-isolated/images.lock.json'), 'utf8'));
  assert.match(images.images.driver, new RegExp(`^mcr\\.microsoft\\.com/playwright:v${pwEsc}-noble@sha256:[a-f0-9]{64}$`), 'imagem Playwright deve corresponder ao bun.lock e ter digest imutável');
  const e76 = rec.get('E76');
  assert.ok(e76);
  for (const f of tres) assert.ok(e76.linha.includes(f), `E76 deve citar ${f}`);
  // Não verificar versão literal aqui: a linha do plano menciona a versão em texto livre,
  // mas o contrato é que a paridade seja verdadeira (CLI ou imagem == bun.lock).
  assert.match(e76.linha, /não há mismatch/i);
});

test('plano: tabela de reconciliacao sem celula cortada e sem cabecalho "## " duplicado', async () => {
  const plano = await readFile(PLANO, 'utf8');
  assert.deepEqual(violacoesCelulaTruncada(plano), []);
  assert.deepEqual(violacoesCabecalhoDuplicado(plano), []);
});


test('plano: E13 na tabela de 02/10 preserva evidencia medida do #1436', async () => {
  const plano = await readFile(PLANO, 'utf8');
  const linha = linhas(plano).find((l) => l.startsWith('| **E13** criar `settings-guard.yml` |'));
  assert.ok(linha, 'linha E13 da tabela de 02/10 deve existir');
  assert.equal(
    linha,
    '| **E13** criar `settings-guard.yml` | JÁ EXISTIA desde `#1436` (`4ba2e1b94`) | `.github/workflows/settings-guard.yml`, schedule de 6 h; a §1 deste plano não o listou |',
  );
});


test('plano: E11 marcada concluida explicita reconciliacao na nota de execucao', async () => {
  const plano = await readFile(PLANO, 'utf8');
  assert.match(plano, /- \[x\] \*\*E11\*\*/);
  const inicio = plano.indexOf('Nota de execução (03/10/2026)');
  assert.notEqual(inicio, -1, 'nota de execução da E11 deve existir');
  const bloco = plano.slice(inicio, plano.indexOf('- [ ] **E12**', inicio));
  assert.match(bloco, /Reconciliado em 05\/10\/2026: concluída \(ver Reconciliação TRA-009\)\./);
});

const ABERTURA_FIXTURE = [
  SECAO_ABERTURA,
  '',
  '| Etapa | Status | Evidência medida em 02/10 |',
  '|---|---|---|',
  ABERTURA_ESPERADA.E13,
  ABERTURA_ESPERADA.E14,
  '',
].join('\n');

const ESPERADAS_FIXTURE = { E13: ABERTURA_ESPERADA.E13, E14: ABERTURA_ESPERADA.E14 };

const ABERTURA_COM_EVIDENCIA_TROCADA = ABERTURA_FIXTURE.replace(
  ABERTURA_ESPERADA.E13,
  `| **E13** criar \`settings-guard.yml\` | JÁ EXISTIA desde \`#1436\` (\`4ba2e1b94\`) | ${evidenciaDa(ABERTURA_ESPERADA.E14)} |`,
);

test('fixture: evidencia trocada entre linhas da tabela de abertura e rejeitada', () => {
  assert.deepEqual(violacoesTabelaAbertura(ABERTURA_FIXTURE, ESPERADAS_FIXTURE), []);
  const defeito = violacoesTabelaAbertura(ABERTURA_COM_EVIDENCIA_TROCADA, ESPERADAS_FIXTURE);
  assert.ok(
    defeito.includes('E13: evidencia da abertura divergente'),
    `E13 com a evidencia da E14 tinha de ser rejeitada (${defeito.join(' | ') || 'nenhuma violacao'})`,
  );
  assert.ok(
    defeito.includes('evidencia repetida entre linhas da tabela de abertura'),
    `a evidencia repetida entre linhas tinha de ser rejeitada (${defeito.join(' | ') || 'nenhuma violacao'})`,
  );
  assert.ok(violacoesTabelaAbertura('# sem a tabela', ESPERADAS_FIXTURE).length > 0);
});

test('plano: tabela de abertura (E01/E13/E14/E16) preserva as evidencias medidas em 02/10', async () => {
  const plano = await readFile(PLANO, 'utf8');
  const tabela = tabelaDeAbertura(plano);
  assert.ok(tabela, `tabela de abertura ("${SECAO_ABERTURA}") deve existir`);
  for (const id of ['E01', 'E13', 'E14', 'E16']) {
    assert.ok(tabela.some((l) => l.startsWith(`| **${id}**`)), `${id} deve estar medido na tabela de abertura`);
  }
  assert.deepEqual(violacoesTabelaAbertura(plano), []);
});

// W39: garante que nenhum teste neste arquivo pina uma versão literal de dependência
// (ex.: playwright@1.63.0) em chamadas de assert. Versão deve ser lida do bun.lock.
// Pega linhas de assert com @X.Y.Z literal, inclusive escrito como regex (@1\.64\.1);
// exclui comentarios e padroes genericos (\d+), que nao pinam versao.
function assertsComVersaoPinada(src) {
  return src.split('\n').filter(
    (l) =>
      !/^\s*\/\//.test(l) &&
      /assert\./.test(l) &&
      /@\d+(?:\.|\\\.)\d+(?:\.|\\\.)\d+/.test(l) &&
      !l.includes('\\d+'),
  );
}

test('meta: nenhum assert neste arquivo pina versao literal de dependencia (package@X.Y.Z)', async () => {
  const violacoes = assertsComVersaoPinada(await readFile(new URL(import.meta.url), 'utf8'));
  assert.deepEqual(
    violacoes,
    [],
    `assert com versao literal de dependencia encontrado:\n${violacoes.join('\n')}`,
  );
});

test('meta: fixture — pino literal e pino em regex sao pegos; padrao generico nao', () => {
  const PONTO = '.';
  const BARRA = '\\';
  const literal = `  assert.ok(wf.includes('playwright@1${PONTO}64${PONTO}1'));`;
  const emRegex = `  assert.ok(/playwright@1${BARRA}.64${BARRA}.1/.test(lock));`;
  const generico = `  assert.ok(/playwright@(${BARRA}d+${BARRA}.${BARRA}d+)/.test(lock));`;
  assert.deepEqual(assertsComVersaoPinada([literal, emRegex, generico].join('\n')), [literal, emRegex]);
});

// W95: CONTRIBUTING.md deve referenciar o stack e o fluxo atuais
const CONTRIBUTING = join(RAIZ, 'CONTRIBUTING.md');

test('W95 CONTRIBUTING.md: usa bun (nao npm)', async () => {
  const texto = await readFile(CONTRIBUTING, 'utf8');
  assert.ok(!texto.includes('npm install'), 'nao deve conter "npm install"');
  assert.ok(!texto.includes('npm run'), 'nao deve conter "npm run"');
  assert.match(texto, /bun install/);
});

test('W95 CONTRIBUTING.md: nome correto do repositorio', async () => {
  const texto = await readFile(CONTRIBUTING, 'utf8');
  assert.ok(!texto.includes('zapp-web.git'), 'nao deve conter o nome antigo do repo');
  assert.match(texto, /Zapp_Web_V2/);
});

test('W95 CONTRIBUTING.md: cita branch do lote dia/AAAA-MM-DD', async () => {
  const texto = await readFile(CONTRIBUTING, 'utf8');
  assert.match(texto, /dia\/AAAA-MM-DD/);
});

test('W95 CONTRIBUTING.md: lista os 6 required checks', async () => {
  const texto = await readFile(CONTRIBUTING, 'utf8');
  assert.match(texto, /Lint.*TypeCheck|Lint & TypeCheck/);
  assert.match(texto, /Unit Tests/);
  assert.match(texto, /Build/);
  assert.match(texto, /Security Audit/);
  assert.match(texto, /Contrato DB offline/);
  assert.match(texto, /E2E Tests/);
});

test('W95 CONTRIBUTING.md: nao referencia branch develop', async () => {
  const texto = await readFile(CONTRIBUTING, 'utf8');
  assert.ok(!texto.includes('`develop`'), 'nao deve referenciar branch develop');
});

// W32 — docs/MIGRATIONS.md deve ter a secao "Fluxo diario (lote)" com os termos obrigatorios
const MIGRATIONS_DOC = join(RAIZ, 'docs/MIGRATIONS.md');
const TERMOS_LOTE = ['apply_all_missing', 'PENDENTE DE APPLY', 'producao-ddl'];

function termosLoteAusentes(conteudo) {
  if (!/Fluxo diário \(lote\)/u.test(conteudo)) return ['secao "Fluxo diário (lote)"'];
  return TERMOS_LOTE.filter((termo) => !conteudo.includes(termo));
}

test('W32: docs/MIGRATIONS.md tem secao "Fluxo diario (lote)" com todos os termos obrigatorios', async () => {
  const conteudo = await readFile(MIGRATIONS_DOC, 'utf8');
  assert.deepEqual(termosLoteAusentes(conteudo), []);
});

test('W32: fixture — secao sem termo obrigatorio e rejeitada', () => {
  const completa = ['Fluxo diário (lote)', ...TERMOS_LOTE].join('\n');
  assert.deepEqual(termosLoteAusentes(completa), []);
  for (const termo of TERMOS_LOTE) {
    assert.deepEqual(termosLoteAusentes(completa.replace(termo, '')), [termo]);
  }
  assert.deepEqual(termosLoteAusentes(TERMOS_LOTE.join('\n')), ['secao "Fluxo diário (lote)"']);
});
