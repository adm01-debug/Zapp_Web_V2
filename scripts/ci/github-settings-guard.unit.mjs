import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assinaturaDe } from './github-settings-guard.mjs';

// Contratos do settings-guard. O guard é executado de VERDADE (child process) com
// um `fetch` stubbed — um teste que reimplementa a lógica no próprio arquivo
// passa a valer sobre a cópia, não sobre o guard, e foi assim que a versão
// anterior deste arquivo ficou verde enquanto o guard falhava em produção.

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'github-settings-guard.mjs');
const TITULO = '[settings-guard] perimeter regression detected';

const CONTEXTS_OK =
  "['✅ CI Gate (required check)','🏗️ Build','🔎 TypeCheck','Replay local das migrations']";
const PROT_OK = `send({ required_status_checks: { strict: true, contexts: ${CONTEXTS_OK} }, enforce_admins: { enabled: true }, required_linear_history: { enabled: true }, allow_force_pushes: { enabled: false } })`;
const PROT_REGRESSAO = `send({ required_status_checks: { strict: false, contexts: ${CONTEXTS_OK} }, enforce_admins: { enabled: true }, required_linear_history: { enabled: true }, allow_force_pushes: { enabled: false } })`;
const REPO_OK =
  "send({ allow_auto_merge: true, allow_squash_merge: true, allow_merge_commit: false, allow_rebase_merge: false, delete_branch_on_merge: true, squash_merge_commit_message: 'PR_BODY', squash_merge_commit_title: 'PR_TITLE', security_and_analysis: { secret_scanning: { status: 'enabled' }, secret_scanning_push_protection: { status: 'enabled' } } })";
const ACTIONS_OK = "send({ enabled: true, allowed_actions: 'selected', sha_pinning_required: true })";
const WORKFLOW_PERMS_OK = "send({ default_workflow_permissions: 'write', can_approve_pull_request_reviews: true })";
const SELECTED_PATTERNS = "['oven-sh/setup-bun','denoland/setup-deno','supabase/setup-cli','peter-evans/create-pull-request','gitleaks/gitleaks-action','actions/cache','actions/checkout','actions/github-script','actions/setup-go','actions/setup-node','actions/upload-artifact','github/codeql-action/init','github/codeql-action/analyze','actions/dependency-review-action','ossf/scorecard-action']";
// Formato real da API: sufixo @* (wildcard total), sub-ações separadas, verified_allowed e github_owned_allowed.
// Refs mais restritos (@v1, @sha) não são stripped — o guard os detecta como divergência.
const SELECTED_OK = "send({ patterns_allowed: ['oven-sh/setup-bun@*','denoland/setup-deno@*','supabase/setup-cli@*','peter-evans/create-pull-request@*','gitleaks/gitleaks-action@*','actions/cache@*','actions/checkout@*','actions/github-script@*','actions/setup-go@*','actions/setup-node@*','actions/upload-artifact@*','github/codeql-action/init@*','github/codeql-action/analyze@*','actions/dependency-review-action@*','ossf/scorecard-action@*'], verified_allowed: false, github_owned_allowed: true })";
const SELECTED_API = SELECTED_OK;
const BASELINE = JSON.parse(readFileSync(new URL('./github-settings-baseline.json', import.meta.url), 'utf8'));
/** Ultimo minuto (Sao Paulo) da dispensa do `strict`; sem dispensa no baseline, o relogio e o real. */
const DISPENSA_ATE = BASELINE.branch_protection_main.strict_dispensado_ate ?? null;
const FIM_DA_DISPENSA = DISPENSA_ATE && Date.parse(`${DISPENSA_ATE}T23:59:00-03:00`);
/** As regras de protecao no formato da API, iguais ao baseline. */
const REGRAS_OK = BASELINE.rulesets.map((r, i) => ({
  id: i + 1,
  name: r.nome,
  enforcement: r.situacao,
  target: 'branch',
  bypass_actors: [],
  conditions: { ref_name: { include: r.ramos, exclude: [] } },
  rules: [{ type: 'required_status_checks', parameters: { required_status_checks: r.verificacoes.map((context) => ({ context })) } }],
}));
const SEM_ESCOPO = "send({ message: 'Resource not accessible by integration' }, 403)";

/**
 * Stub de `fetch` no mesmo formato do baseline real. `modo` escolhe a resposta:
 *   ok         — tudo conforme o baseline
 *   regressao  — strict=false (a regressão que o guard existe para pegar)
 *   semChecks  — `required_status_checks: null` (os 6 checks obrigatorios apagados;
 *                e assim que a API DESLIGA os checks — achado do Codex na PR #1920)
 *   semEscopo  — a branch protection responde 403
 *   tokenReal  — o que o GITHUB_TOKEN devolve HOJE (medido no run 38615982485):
 *                403 em branch protection e actions, e `GET /repos` 200 SEM os
 *                campos de merge (o defeito W04: isso virava "7 divergencias")
 *   parcial    — `GET /repos` 200 com PARTE dos campos de merge (cegueira parcial)
 *   injecao    — valores com \\n vindos da API (jssecurity:S5145)
 * Opcoes:
 *   issue          — simula a issue [settings-guard] ja aberta
 *   ultimoMarcador — marcador do ultimo comentario da issue (W05: dedupe por causa)
 *   idadeMs        — idade desse comentario
 *   comentarioDepois — um comentario alheio (humano/outro bot) DEPOIS do marcador
 *   autorMarcador  — quem escreveu o comentario com o marcador (default: o proprio guard)
 *   patchStatus    — status HTTP devolvido a qualquer PATCH (403 = restauracao falha)
 *   selected       — resposta de /actions/permissions/selected-actions (default: SELECTED_OK)
 *   regras         — regras de protecao existentes (default: as do baseline)
 *   agora          — relogio do guard, em ms (default: um dia depois da dispensa do `strict`)
 */
const GUARD = 'github-actions[bot]';
function stub(
  modo,
  {
    issue = false,
    ultimoMarcador = '',
    idadeMs = 0,
    comentarioDepois = false,
    autorMarcador = GUARD,
    patchStatus = 200,
    selected = SELECTED_OK,
    regras = REGRAS_OK,
    agora = FIM_DA_DISPENSA ? FIM_DA_DISPENSA + 86_400_000 : Date.now(),
    graphql = 'send({})',
  } = {},
) {
  const prot = {
    ok: PROT_OK,
    regressao: PROT_REGRESSAO,
    semChecks: `send({ required_status_checks: null, enforce_admins: { enabled: true }, required_linear_history: { enabled: true }, allow_force_pushes: { enabled: false } })`,
    semEscopo: SEM_ESCOPO,
    tokenReal: SEM_ESCOPO,
    parcial: PROT_OK,
    graphqlOk: PROT_OK,
    graphqlRegressao: PROT_OK,
    graphqlSemEscopo: PROT_OK,
    injecao: "send({ required_status_checks: { strict: 'false\\n::error::forged', contexts: ['ci'] }, enforce_admins: { enabled: true }, required_linear_history: { enabled: true }, allow_force_pushes: { enabled: false } })",
  }[modo];
  const workflowPerms = modo === 'tokenReal' ? SEM_ESCOPO : WORKFLOW_PERMS_OK;

  // S3923: aqui havia `modo === 'injecao' ? A : B` com A e B IDENTICOS -- ramo morto,
  // o valor nao mudava com a condicao. A correcao NAO foi apagar a distincao: foi fazer
  // os ramos diferirem de verdade, que era a intencao. Em injecao o campo repo carrega
  // quebra de linha, o que o guard precisa neutralizar antes de imprimir.
  const repo = {
    injecao:
      "send({ allow_auto_merge: true, allow_squash_merge: 'true\\n::error::forged3', allow_merge_commit: false, allow_rebase_merge: false, delete_branch_on_merge: true, squash_merge_commit_message: 'PR_BODY', squash_merge_commit_title: 'PR_TITLE' })",
    // O GET /repos real com GITHUB_TOKEN: 200, metadados publicos, NENHUM campo de merge.
    tokenReal: "send({ id: 1, name: 'r', full_name: 'o/r', private: false, default_branch: 'main' })",
    // Cegueira parcial: dois campos vieram, os outros cinco nao.
    parcial: "send({ id: 1, allow_auto_merge: true, delete_branch_on_merge: true })",
    graphqlOk: "send({ id: 1, security_and_analysis: { secret_scanning: { status: 'enabled' }, secret_scanning_push_protection: { status: 'enabled' } } })",
    graphqlRegressao: "send({ id: 1, security_and_analysis: { secret_scanning: { status: 'enabled' }, secret_scanning_push_protection: { status: 'enabled' } } })",
    graphqlSemEscopo: "send({ id: 1, security_and_analysis: { secret_scanning: { status: 'enabled' }, secret_scanning_push_protection: { status: 'enabled' } } })",
  }[modo] ?? REPO_OK;

  const actions = modo === 'tokenReal' ? SEM_ESCOPO : ACTIONS_OK;
  const envs =
    "send({ environments: [{ name: 'banco-leitura' },{ name: 'copilot' },{ name: 'db-ledger-evidence' },{ name: 'legacy-import-destrutivo' },{ name: 'perimetro-leitura' },{ name: 'Preview' },{ name: 'producao-ddl' },{ name: 'producao-edge-functions' },{ name: 'Production' }] })";

  const criadoEm = new Date(agora - idadeMs).toISOString();
  const totalComentarios = comentarioDepois ? 2 : 1;
  const issues = issue
    ? `send([{ number: 42, title: ${JSON.stringify(TITULO)}, comments: ${totalComentarios}, created_at: '2026-10-01T00:00:00Z', body: '', user: { login: '${GUARD}' } }])`
    : 'send([])';
  const listaComentarios = [
    `{ body: ${JSON.stringify(`${ultimoMarcador}\n(comentario com marcador)`)}, created_at: '${criadoEm}', user: { login: ${JSON.stringify(autorMarcador)} } }`,
  ];
  if (comentarioDepois) {
    listaComentarios.push(
      `{ body: 'comentario humano sem marcador, posterior ao do guard', created_at: '${new Date(agora).toISOString()}', user: { login: 'humano' } }`,
    );
  }
  const comentarios = `send([${listaComentarios.join(', ')}])`;

  return [
    `const Relogio = Date, desvio = ${agora} - Relogio.now();`,
    'globalThis.Date = class extends Relogio {',
    '  constructor(...a) { super(...(a.length ? a : [Relogio.now() + desvio])); }',
    '  static now() { return Relogio.now() + desvio; }',
    '};',
    'const send = (obj, status) => {',
    '  status = status || 200;',
    '  return {',
    '    ok: status >= 200 && status < 300,',
    '    status: status,',
    "    headers: { get: () => (obj == null ? '0' : '1') },",
    '    json: async () => obj,',
    '    text: async () => JSON.stringify(obj),',
    '  };',
    '};',
    'globalThis.fetch = async (url, opts) => {',
    '  opts = opts || {};',
    "  const p = String(url).replace('https://api.github.com', '');",
    "  const method = String(opts.method || 'GET').toUpperCase();",
    "  if (p.indexOf('/issues?labels=') !== -1) return " + issues + ';',
    "  if (method === 'GET' && p.indexOf('/issues/42/comments') !== -1) return " + comentarios + ';',
    "  if (p.endsWith('/branches/main/protection')) return " + prot + ';',
    "  if (method === 'POST' && p === '/graphql') return " + graphql + ';',
    "  if (p.endsWith('/actions/permissions/workflow')) return " + workflowPerms + ';',
    "  if (p.endsWith('/actions/permissions/selected-actions')) return " + selected + ';',
    "  if (p.indexOf('/actions/permissions') !== -1) return " + actions + ';',
    `  const regras = ${JSON.stringify(regras)};`,
    "  if (p.indexOf('/rulesets') !== -1 && method !== 'GET') throw new Error('a guarda nao escreve em regra');",
    "  if (p.endsWith('/rulesets')) return send(regras.map((r) => ({ id: r.id, name: r.name })));",
    "  if (p.indexOf('/rulesets/') !== -1) return send(regras.find((r) => p.endsWith('/' + r.id)));",
    "  if (p.indexOf('/environments') !== -1) return " + envs + ';',
    "  if (method === 'GET' && p === '/repos/o/r') return " + repo + ';',
    "  if (method === 'GET') return send({});",
    `  if (method === 'PATCH') return send({ message: 'patch' }, ${Number(patchStatus)});`,
    "  if (method === 'POST' && p.indexOf('/comments') !== -1) return send({ id: 7 });",
    "  if (method === 'POST' && p.indexOf('/issues') !== -1) return send({ number: '999\\n::error::forged2' });",
    '  return send({});',
    '};',
    '',
  ].join('\n');
}

function rodarGuard(modo, opts) {
  const arquivo = 'data:text/javascript,' + encodeURIComponent(stub(modo, opts));
  const res = spawnSync(process.execPath, ['--import', arquivo, SCRIPT], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_TOKEN: 'x', GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '1' },
  });
  return {
    code: res.status,
    out: `${res.stdout}${res.stderr}`,
    linhas: `${res.stdout}${res.stderr}`.split('\n'),
  };
}

// Assinatura do caso `tokenReal`: nenhuma divergencia lida, tres checagens cegas.
// `campos` repete o que o guard registra: o status HTTP quando a checagem inteira
// lancou NaoVerificavel (403 nas duas administrativas; 200 no /repos sem campos).
const CEGOS_TOKEN_REAL = [
  { nome: 'branch protection', campos: ['403'] },
  { nome: 'merge/repo', campos: ['200'] },
  { nome: 'actions', campos: ['403'] },
  { nome: 'workflow permissions', campos: ['403'] },
];
const MARCADOR_TOKEN_REAL = `<!-- causa:${assinaturaDe([], CEGOS_TOKEN_REAL)} -->`;
// Assinatura do caso `regressao`: strict=false lido, nada cego.
const MARCADOR_REGRESSAO = `<!-- causa:${assinaturaDe([{ campo: 'branch_protection_main.strict', encontrado: false }], [])} -->`;

// W18: o GraphQL devolve os mesmos valores do baseline.merge com outro nome
// (Repository.squashMergeAllowed e afins). Valores medidos ao vivo em 15/12/2026.
const GRAPHQL_MERGE_OK =
  "send({ data: { repository: { squashMergeAllowed: true, mergeCommitAllowed: false, rebaseMergeAllowed: false, autoMergeAllowed: true, deleteBranchOnMerge: true, squashMergeCommitTitle: 'PR_TITLE', squashMergeCommitMessage: 'PR_BODY' } } })";
const GRAPHQL_MERGE_SQUASH_OFF = GRAPHQL_MERGE_OK.replace('squashMergeAllowed: true', 'squashMergeAllowed: false');

describe('settings-guard: perimetro conforme o baseline', () => {
  it('perimetro OK: nao acusa divergencia e sai 0', () => {
    const r = rodarGuard('ok');
    assert.equal(r.code, 0, `esperava exit 0, veio ${r.code}:\n${r.out}`);
    assert.ok(r.out.includes('Perimetro OK'), `nao confirmou o OK:\n${r.out}`);
    assert.ok(!r.out.includes('::warning::'), `avisou sem motivo:\n${r.out}`);
  });

  it('selected-actions no formato da API (@* e codeql-action/init|analyze) confere com o baseline', () => {
    const r = rodarGuard('ok', { selected: SELECTED_API });
    assert.equal(r.code, 0, `esperava exit 0, veio ${r.code}:\n${r.out}`);
    assert.ok(!r.out.includes('selected_actions.patterns_allowed'), `divergencia falsa:\n${r.out}`);
  });

  it('acao a mais em selected-actions e divergencia', () => {
    const r = rodarGuard('ok', { selected: "send({ patterns_allowed: ['evil/acao@*'] })" });
    assert.equal(r.code, 1, `esperava exit 1, veio ${r.code}:\n${r.out}`);
    assert.ok(r.out.includes('selected_actions.patterns_allowed'), `nao apontou o campo:\n${r.out}`);
  });

  it('ref restritivo (@v1) e detectado como divergencia (nao e stripped)', () => {
    // Se alguem troca oven-sh/setup-bun@* por oven-sh/setup-bun@v1, o guard precisa
    // acusar divergencia: @v1 e mais restritivo que o wildcard esperado pelo baseline.
    const selV1 = SELECTED_API.replace('oven-sh/setup-bun@*', 'oven-sh/setup-bun@v1');
    const r = rodarGuard('ok', { selected: selV1 });
    assert.equal(r.code, 1, `esperava exit 1 (ref restritivo diverge), veio ${r.code}:\n${r.out}`);
    assert.ok(r.out.includes('selected_actions.patterns_allowed'), `nao apontou o campo:\n${r.out}`);
  });

  it('strict=false e detectado como divergencia (a regressao que o guard existe para pegar)', () => {
    const r = rodarGuard('regressao');
    assert.equal(r.code, 1, `esperava exit 1, veio ${r.code}:\n${r.out}`);
    assert.ok(
      r.out.includes('branch_protection_main.strict'),
      `nao apontou o campo divergente:\n${r.out}`,
    );
    assert.ok(r.out.includes('Restaurado'), `nao tentou restaurar o que sabe restaurar:\n${r.out}`);
  });

  it('strict=false com dispensa valendo: nao avisa nem religa; no minuto seguinte ao prazo volta a cobrar', { skip: !DISPENSA_ATE }, () => {
    const valendo = rodarGuard('regressao', { agora: FIM_DA_DISPENSA });
    assert.equal(valendo.code, 0, `esperava exit 0, veio ${valendo.code}:\n${valendo.out}`);
    assert.ok(valendo.out.includes('Perimetro OK'), `avisou dentro do prazo:\n${valendo.out}`);
    assert.ok(!valendo.out.includes('Restaurado'), `religou dentro do prazo:\n${valendo.out}`);
    const vencida = rodarGuard('regressao', { agora: FIM_DA_DISPENSA + 60_000 });
    assert.equal(vencida.code, 1, `esperava exit 1, veio ${vencida.code}:\n${vencida.out}`);
    assert.ok(vencida.out.includes('branch_protection_main.strict'), `nao cobrou depois do prazo:\n${vencida.out}`);
  });

  it('a dispensa do strict nao esconde checks apagados', { skip: !DISPENSA_ATE }, () => {
    const r = rodarGuard('semChecks', { agora: FIM_DA_DISPENSA });
    assert.equal(r.code, 1, `esperava exit 1, veio ${r.code}:\n${r.out}`);
    assert.ok(r.out.includes('required_status_checks desligado'), `nao nomeou a causa:\n${r.out}`);
  });

  it('required_status_checks: null e regressao (checks apagados), nunca ponto cego', () => {
    // A API usa `null` para DESLIGAR os checks obrigatorios. Tratar isso como
    // "campo nao lido" deixaria passar a pior regressao possivel: zero checks na main.
    const r = rodarGuard('semChecks');
    assert.equal(r.code, 1, `esperava exit 1, veio ${r.code}:\n${r.out}`);
    assert.ok(r.out.includes('required_status_checks desligado'), `nao nomeou a causa:\n${r.out}`);
    assert.ok(r.out.includes('branch_protection_main.required_status_checks'), `nao acusou os contexts ausentes:\n${r.out}`);
    assert.ok(!r.out.includes('NAO VERIFICAVEL'), `tratou checks apagados como ponto cego:\n${r.out}`);
    // Sem o bloco de checks o PATCH do sub-recurso nao tem o que atualizar: nao tenta.
    assert.ok(!r.out.includes('Restaurado'), `tentou restaurar sem o bloco de checks:\n${r.out}`);
  });
});

describe('settings-guard: regra de protecao', () => {
  const [trava] = REGRAS_OK;
  const casos = {
    apagada: [],
    desligada: [{ ...trava, enforcement: 'disabled' }],
    'em outro ramo': [{ ...trava, conditions: { ref_name: { include: ['refs/heads/outro'] } } }],
    'sem a verificacao exigida': [{ ...trava, rules: [] }],
    'exclui a main': [{ ...trava, conditions: { ref_name: { ...trava.conditions.ref_name, exclude: ['refs/heads/main'] } } }],
    'alguem pode pular': [{ ...trava, bypass_actors: [{ actor_type: 'RepositoryRole', actor_id: 5, bypass_mode: 'always' }] }],
    'vale para etiqueta': [{ ...trava, target: 'tag' }],
    'duas com o mesmo nome, a primeira desligada': [{ ...trava, id: 98, enforcement: 'disabled' }, trava],
    'duas iguais com o mesmo nome': [trava, { ...trava, id: 98 }],
    'verificacao presa a outro app': [{
      ...trava, rules: [{ type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'Liberacao de banco', integration_id: 42 }] } }],
    }],
    'uma a mais': [...REGRAS_OK, { ...trava, id: 99, name: 'nova' }],
  };
  for (const [caso, regras] of Object.entries(casos)) {
    it(`acusa: ${caso}`, () => {
      const r = rodarGuard('ok', { regras });
      assert.equal(r.code, 1, `esperava exit 1, veio ${r.code}:\n${r.out}`);
      assert.ok(r.out.includes(`divergencia: rulesets.${caso === 'uma a mais' ? 'nova' : trava.name}`), `nao nomeou a regra:\n${r.out}`);
      assert.ok(!r.out.includes('Restaurado'), `tentou mexer na regra:\n${r.out}`);
    });
  }

  it('sem enxergar quem pode pular a regra, declara ponto cego em vez de OK', () => {
    const { bypass_actors: _oculto, ...semCampo } = trava;
    const r = rodarGuard('ok', { regras: [semCampo] });
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes('rulesets: PARCIALMENTE VERIFICAVEL') && r.out.includes('bypass_actors'), `escondeu o ponto cego:\n${r.out}`);
    assert.ok(!r.out.includes('Perimetro OK'), r.out);
  });
});

describe('settings-guard: ponto cego (E95, W04, W05)', () => {
  it('403 na branch protection vira NAO VERIFICAVEL, nao falha silenciosa', () => {
    // O comportamento antigo: o erro subia, o guard morria no primeiro GET e
    // NUNCA abria a issue — 6 runs, 6 falhas silenciosas (medido em 03/10/2026).
    const r = rodarGuard('semEscopo');
    assert.ok(
      r.out.includes('NAO VERIFICAVEL'),
      `o ponto cego nao foi declarado — sem isto ele passa por "tudo certo":\n${r.out}`,
    );
    assert.ok(r.out.includes('403'), `o motivo (403 sem escopo) precisa aparecer no log:\n${r.out}`);
    assert.ok(!r.out.includes('Perimetro OK'), `nao pode declarar OK o que nao conseguiu ler:\n${r.out}`);
  });

  it('abre a issue tambem quando o problema e falta de escopo', () => {
    const r = rodarGuard('semEscopo');
    assert.ok(
      r.linhas.some((l) => l.startsWith('Issue #')),
      `nenhuma issue foi aberta — era exatamente o defeito antigo:\n${r.out}`,
    );
  });

  it('W05: so ponto cego (nada divergiu do que foi lido) sai 0 com ::warning::', () => {
    // 30 de 30 runs vermelhos em 7 dias por falta de escopo (14/10/2026) ensinam a
    // ignorar o vermelho. "Nao consegui olhar" vai para a issue; o job fica verde.
    const r = rodarGuard('semEscopo');
    assert.equal(r.code, 0, `esperava exit 0 (so ponto cego), veio ${r.code}:\n${r.out}`);
    assert.ok(r.out.includes('::warning::'), `faltou o aviso de ponto cego:\n${r.out}`);
  });

  it('W04: GET /repos sem os campos de merge e ponto cego, nao "7 divergencias"', () => {
    // Medido no run 38615982485: `merge.allow_auto_merge esperado=true encontrado=null`
    // x7. O token nao le esses campos; o guard acusava divergencia e tentava um
    // PATCH que respondia 403.
    const r = rodarGuard('tokenReal');
    assert.equal(r.code, 0, `esperava exit 0, veio ${r.code}:\n${r.out}`);
    assert.ok(!r.out.includes('divergencia:'), `acusou divergencia em campo nao lido:\n${r.out}`);
    assert.ok(!r.out.includes('encontrado=null'), `null virou divergencia:\n${r.out}`);
    assert.ok(r.out.includes('merge/repo: NAO VERIFICAVEL'), `merge/repo nao foi declarado cego:\n${r.out}`);
    assert.ok(!r.out.includes('Restaurado'), `tentou restaurar o que nao conseguiu ler:\n${r.out}`);
    assert.ok(r.linhas.some((l) => l.startsWith('Issue #')), `a issue de ponto cego precisa existir:\n${r.out}`);
  });

  it('W04: GET /repos com PARTE dos campos e parcialmente verificavel; o que veio e conferido', () => {
    const r = rodarGuard('parcial');
    assert.equal(r.code, 0, `esperava exit 0, veio ${r.code}:\n${r.out}`);
    assert.ok(r.out.includes('merge/repo: PARCIALMENTE VERIFICAVEL'), `cegueira parcial nao declarada:\n${r.out}`);
    assert.ok(r.out.includes('allow_squash_merge'), `nao listou qual campo faltou:\n${r.out}`);
    assert.ok(!r.out.includes('divergencia:'), `campo ausente virou divergencia:\n${r.out}`);
  });

  it('W18: merge.* lido pelo GraphQL fecha o ponto cego do REST (token sem push/admin)', () => {
    // Estado real do run de 14/12: SETTINGS_GUARD_TOKEN ativo, branch protection OK e
    // `merge/repo: NAO VERIFICAVEL` — os 7 campos do baseline nunca eram conferidos.
    const r = rodarGuard('graphqlOk', { graphql: GRAPHQL_MERGE_OK });
    assert.equal(r.code, 0, `esperava exit 0, veio ${r.code}:\n${r.out}`);
    assert.ok(!r.out.includes('NAO VERIFICAVEL'), `ponto cego mesmo com GraphQL:\n${r.out}`);
    assert.ok(!r.out.includes('PARCIALMENTE'), `cegueira parcial mesmo com GraphQL:\n${r.out}`);
    assert.ok(!r.out.includes('divergencia:'), `GraphQL virou divergencia falsa:\n${r.out}`);
    assert.ok(r.out.includes('merge/repo: OK'), `nao confirmou merge/repo:\n${r.out}`);
  });

  it('W18: regressao de merge e detectada pelo caminho GraphQL (squash desligado)', () => {
    const r = rodarGuard('graphqlRegressao', { graphql: GRAPHQL_MERGE_SQUASH_OFF });
    assert.equal(r.code, 1, `esperava exit 1, veio ${r.code}:\n${r.out}`);
    assert.ok(r.out.includes('merge.allow_squash_merge'), `nao apontou o campo:\n${r.out}`);
  });

  it('W18: GraphQL sem escopo mantem o ponto cego e NAO inventa divergencia', () => {
    const r = rodarGuard('graphqlSemEscopo', { graphql: SEM_ESCOPO });
    assert.equal(r.code, 0, `ponto cego nao e regressao, esperava exit 0, veio ${r.code}:\n${r.out}`);
    assert.ok(r.out.includes('PARCIALMENTE VERIFICAVEL'), `cegueira nao declarada:\n${r.out}`);
    assert.ok(!r.out.includes('divergencia:'), `campo nao lido virou divergencia:\n${r.out}`);
  });

  it('W05: issue aberta com a MESMA causa ha menos de 7 dias nao recebe comentario novo', () => {
    const r = rodarGuard('tokenReal', { issue: true, ultimoMarcador: MARCADOR_TOKEN_REAL, idadeMs: 60_000 });
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes('Dedupe'), `deveria suprimir o comentario repetido:\n${r.out}`);
    assert.ok(!r.out.includes('atualizada com novo comentario'), `comentou de novo a mesma causa:\n${r.out}`);
  });

  it('W05: um comentario alheio DEPOIS do marcador nao zera o dedupe', () => {
    // Um humano (ou outro bot) comentando na issue nao pode fazer o guard voltar a
    // comentar a cada 6 h — e o que acontecia olhando so o ULTIMO comentario (Codex, PR #1920).
    const r = rodarGuard('tokenReal', {
      issue: true,
      ultimoMarcador: MARCADOR_TOKEN_REAL,
      idadeMs: 60_000,
      comentarioDepois: true,
    });
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes('Dedupe'), `comentario alheio zerou o dedupe:\n${r.out}`);
  });

  it('W05: marcador colado por OUTRO autor nao conta para o dedupe (repo publico)', () => {
    // Qualquer pessoa pode copiar `<!-- causa:... -->` para um comentario e, sem checar o
    // autor, silenciar o alerta por 7 dias (Codex, PR #1920). So o guard se auto-deduplica.
    const r = rodarGuard('tokenReal', {
      issue: true,
      ultimoMarcador: MARCADOR_TOKEN_REAL,
      idadeMs: 60_000,
      autorMarcador: 'curioso',
    });
    assert.equal(r.code, 0, r.out);
    assert.ok(!r.out.includes('Dedupe'), `marcador de terceiro silenciou o guard:\n${r.out}`);
    assert.ok(r.out.includes('Issue #42 atualizada com novo comentario'), `o guard nao registrou a causa:\n${r.out}`);
  });

  it('W05: mesma causa com mais de 7 dias volta a comentar (lembrete semanal)', () => {
    const r = rodarGuard('tokenReal', { issue: true, ultimoMarcador: MARCADOR_TOKEN_REAL, idadeMs: 8 * 24 * 3600 * 1000 });
    assert.equal(r.code, 0, r.out);
    assert.ok(r.out.includes('Issue #42 atualizada com novo comentario'), `nao renovou o lembrete:\n${r.out}`);
  });

  it('W05: causa diferente da ultima comenta de novo', () => {
    const r = rodarGuard('tokenReal', { issue: true, ultimoMarcador: '<!-- causa:outra -->', idadeMs: 60_000 });
    assert.ok(r.out.includes('Issue #42 atualizada com novo comentario'), `causa nova sem comentario:\n${r.out}`);
  });

  it('W05: divergencia real com restauracao EFETIVA sempre comenta (mesmo com dedupe)', () => {
    const r = rodarGuard('regressao', { issue: true, ultimoMarcador: MARCADOR_REGRESSAO, idadeMs: 60_000 });
    assert.equal(r.code, 1, r.out);
    assert.ok(r.out.includes('Restaurado:'), `a restauracao precisa ter acontecido:\n${r.out}`);
    assert.ok(r.out.includes('Issue #42 atualizada com novo comentario'), `restauracao sem registro:\n${r.out}`);
  });

  it('W05: restauracao que FALHOU nao forca comentario — o dedupe de 6 h vale', () => {
    // Um PATCH 403 recorrente (token sem escopo) comentaria a cada 6 h se a tentativa
    // falha contasse como "restaurei" (Devin, PR #1920).
    const r = rodarGuard('regressao', {
      issue: true,
      ultimoMarcador: MARCADOR_REGRESSAO,
      idadeMs: 60_000,
      patchStatus: 403,
    });
    assert.equal(r.code, 1, r.out);
    assert.ok(!r.out.includes('Restaurado:'), `declarou restaurado um PATCH que falhou:\n${r.out}`);
    assert.ok(r.out.includes('Dedupe'), `tentativa falha forcou comentario repetido:\n${r.out}`);
  });
});

describe('settings-guard: assinatura da causa', () => {
  it('e estavel e independe da ordem', () => {
    const a = assinaturaDe([{ campo: 'x', encontrado: 1 }, { campo: 'y', encontrado: 2 }], [{ nome: 'b' }, { nome: 'a' }]);
    const b = assinaturaDe([{ campo: 'y', encontrado: 2 }, { campo: 'x', encontrado: 1 }], [{ nome: 'a' }, { nome: 'b' }]);
    assert.equal(a, b);
    assert.notEqual(a, assinaturaDe([{ campo: 'x', encontrado: 3 }], []));
  });

  it('distingue QUAIS campos ficaram cegos, nao so a checagem', () => {
    // "faltou allow_auto_merge" e "faltou allow_squash_merge" davam a mesma assinatura
    // e a mudanca de ponto cego ficava 7 dias suprimida (Devin/Codex, PR #1920).
    const a = assinaturaDe([], [{ nome: 'merge/repo (parcial)', campos: ['allow_auto_merge'] }]);
    const b = assinaturaDe([], [{ nome: 'merge/repo (parcial)', campos: ['allow_squash_merge'] }]);
    assert.notEqual(a, b);
    const c = assinaturaDe([], [{ nome: 'merge/repo (parcial)', campos: ['allow_squash_merge', 'allow_auto_merge'] }]);
    const d = assinaturaDe([], [{ nome: 'merge/repo (parcial)', campos: ['allow_auto_merge', 'allow_squash_merge'] }]);
    assert.equal(c, d, 'a ordem dos campos nao pode mudar a assinatura');
  });
});

// jssecurity:S5145 (log injection) — um valor vindo da API do GitHub contendo
// `\n` NÃO pode forjar uma linha nova no log do workflow.
describe('settings-guard: log injection (jssecurity:S5145)', () => {
  it('neutraliza quebras de linha vindas da API', () => {
    const r = rodarGuard('injecao');

    const linhaDiv = r.linhas.find((l) => l.includes('divergencia:'));
    assert.ok(linhaDiv, `linha de divergencia ausente:\n${r.out}`);
    assert.ok(
      linhaDiv.includes('::error::forged'),
      `o valor nao chegou (stub quebrado?) ou foi apagado: ${JSON.stringify(linhaDiv)}`,
    );

    const linhaIssue = r.linhas.find((l) => l.startsWith('Issue #'));
    assert.ok(linhaIssue, `linha da issue ausente:\n${r.out}`);
    assert.ok(
      linhaIssue.includes('Issue #999 ::error::forged2 aberta.'),
      `valor nao-confiavel vazou cru: ${JSON.stringify(linhaIssue)}`,
    );

    assert.ok(
      !r.linhas.includes('::error::forged') && !r.linhas.includes('::error::forged2'),
      `linha de log forjada emitida:\n${r.out}`,
    );
  });

  it('neutraliza quebra de linha num corpo de erro nao-JSON (ex.: gateway 502) que sobe ao catch final', () => {
    // Um 502/503 de um proxy/CDN na frente da API devolve HTML/texto puro, nao JSON —
    // esse corpo nao e capturado por NaoVerificavel (so 401/403/404 o sao) e sobe cru
    // pelo `throw` em checarBranchProtection() at'e o catch de topo do CLI. Antes do
    // fix, esse catch imprimia `e.message` sem `semQuebra`, e qualquer `\n` no corpo
    // forjava uma linha `::error::` nova no log do Actions.
    const stubGateway = [
      "const send = (status, raw) => ({ ok: status >= 200 && status < 300, status: status, headers: { get: () => null }, text: async () => raw, json: async () => { try { return JSON.parse(raw); } catch { return null; } } });",
      'globalThis.fetch = async (url, opts) => {',
      "  if (String(url).endsWith('/branches/main/protection')) return send(502, '<html>Bad Gateway\\n::error::forjado-pelo-corpo-html\\n</html>');",
      "  return send(200, '{}');",
      '};',
      '',
    ].join('\n');
    const arquivo = 'data:text/javascript,' + encodeURIComponent(stubGateway);
    const res = spawnSync(process.execPath, ['--import', arquivo, SCRIPT], {
      encoding: 'utf8',
      env: { ...process.env, GITHUB_TOKEN: 'x', GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '1' },
    });
    const out = `${res.stdout}${res.stderr}`;
    const linhas = out.split('\n');

    assert.ok(out.includes('Bad Gateway'), `o erro do gateway nao chegou ao catch final:\n${out}`);
    assert.ok(
      !linhas.includes('::error::forjado-pelo-corpo-html'),
      `corpo de erro nao-JSON forjou uma linha de log propria:\n${out}`,
    );
  });
});

// W13: environments extras (Vercel-managed vs inesperados)
function rodarComEnvsExtra(extras) {
  // Injeta o stub de environments com os itens do baseline + os extras recebidos.
  const todos = [
    'banco-leitura', 'copilot', 'db-ledger-evidence', 'legacy-import-destrutivo',
    'perimetro-leitura', 'Preview', 'producao-ddl', 'producao-edge-functions', 'Production',
    ...extras,
  ];
  const envsStub =
    'send({ environments: [' +
    todos.map((n) => `{ name: ${JSON.stringify(n)} }`).join(',') +
    '] })';
  const stb = stub('ok').replace(
    /if \(p\.indexOf\('\/environments'\).*?return .*?;/,
    `if (p.indexOf('/environments') !== -1) return ${envsStub};`,
  );
  const arq = 'data:text/javascript,' + encodeURIComponent(stb);
  const res = spawnSync(process.execPath, ['--import', arq, SCRIPT], {
    encoding: 'utf8',
    env: { ...process.env, GITHUB_TOKEN: 'x', GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '1' },
  });
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}

describe('settings-guard: W13 — environments extras', () => {
  it('extras Vercel-managed (Preview –/Production –) emitem ::warning::, nao divergencia', () => {
    const r = rodarComEnvsExtra(['Preview – zapp_web_v2', 'Production – zapp_web_v2']);
    assert.equal(r.code, 0, `esperava exit 0 (vercel-managed nao e regressao):\n${r.out}`);
    assert.ok(r.out.includes('::warning::'), `warning W13 nao emitido:\n${r.out}`);
    assert.ok(!r.out.includes('extras_inesperados'), `classific. incorreta como inesperado:\n${r.out}`);
  });

  it('extras inesperados (nao-Vercel) sao reportados como divergencia', () => {
    const r = rodarComEnvsExtra(['meu-ambiente-desconhecido']);
    assert.equal(r.code, 1, `esperava exit 1 (extra inesperado e regressao):\n${r.out}`);
    assert.ok(r.out.includes('extras_inesperados'), `divergencia nao apontada:\n${r.out}`);
    assert.ok(r.out.includes('meu-ambiente-desconhecido'), `nome do ambiente ausente:\n${r.out}`);
  });
});
