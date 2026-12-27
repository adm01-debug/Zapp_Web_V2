import test from 'node:test';
import assert from 'node:assert/strict';
import { ehAtualizacao, planejar, executar, TENTATIVAS_MAX } from './freio-atualizacoes.mjs';

let id = 0;
const run = (sha, extra = {}) => ({
  id: (id += 1), event: 'pull_request', status: 'queued', run_attempt: 1, head_sha: sha,
  head_commit: { message: "Merge branch 'main' into x" }, actor: { login: 'dev' }, ...extra,
});
const pr = (number, sha, extra = {}) => ({ number, head: { sha }, draft: false, auto_merge: {}, ...extra });
const plano = (p) => planejar({ ativos: [], cancelados: [], prs: [], vagas: 1, ...p });

test('reconhece só a atualização com a main', () => {
  assert.ok(ehAtualizacao("Merge branch 'main' into claude/x"));
  assert.ok(ehAtualizacao("Merge remote-tracking branch 'origin/main' into s4"));
  assert.ok(!ehAtualizacao("Merge branch 'main-antiga' into x"));
  assert.ok(!ehAtualizacao("Merge remote-tracking branch 'origin/feat' into x"));
  assert.ok(!ehAtualizacao("fix: conserta login\n\nMerge branch 'main'"));
  assert.ok(!ehAtualizacao(undefined));
});

test('push com código novo nunca é cancelado, mesmo sem vaga', () => {
  const codigo = run('a', { head_commit: { message: 'fix: login' } });
  const r = plano({ ativos: [codigo, run('b'), run('c')], prs: [pr(1, 'a'), pr(2, 'b'), pr(3, 'c')] });
  assert.deepEqual(r.cancelar.map((x) => x.head_sha), ['c']);
});

test('limita as vagas e mantém ou adia os workflows da PR juntos', () => {
  const r = plano({
    ativos: [run('b'), run('a'), run('b'), run('a')], prs: [pr(10, 'a'), pr(20, 'b')],
  });
  assert.deepEqual(r.mantidas.map((g) => g.pr.number), [10]);
  assert.deepEqual(r.cancelar.map((x) => x.head_sha), ['b', 'b']);
});

test('auto-merge passa na frente de PR mais antiga sem auto-merge', () => {
  const r = plano({ ativos: [run('a'), run('b')], prs: [pr(1, 'a', { auto_merge: null }), pr(2, 'b')] });
  assert.deepEqual(r.mantidas.map((g) => g.pr.number), [2]);
});

test('o que já começou, foi reexecutado ou veio da fila serial ocupa vaga e não é cancelado', () => {
  for (const extra of [
    { status: 'in_progress' }, { run_attempt: 2 }, { actor: { login: 'github-actions[bot]' } },
  ]) {
    const r = plano({ ativos: [run('a', extra), run('b')], prs: [pr(1, 'a'), pr(2, 'b')] });
    assert.equal(r.ocupadas, 1);
    assert.deepEqual(r.cancelar.map((x) => x.head_sha), ['b']);
  }
});

test('atualização de PR fechada ou com commit mais novo é cancelada', () => {
  const r = plano({ ativos: [run('velho')], prs: [pr(1, 'novo')], vagas: 5 });
  assert.equal(r.cancelar.length, 1);
});

test('com vaga, retoma só PR aberta, pronta, com auto-merge e abaixo do teto de tentativas', () => {
  const cancelados = [
    run('ok'), run('draft'), run('sem-am'), run('fechada'), run('teto', { run_attempt: TENTATIVAS_MAX }),
  ];
  const prs = [
    pr(5, 'ok'), pr(1, 'draft', { draft: true }), pr(2, 'sem-am', { auto_merge: null }), pr(3, 'teto'),
  ];
  assert.deepEqual(plano({ cancelados, prs }).retomar.map((g) => g.pr.number), [5]);
  assert.deepEqual(plano({ cancelados, prs, ativos: [run('z', { status: 'in_progress' })] }).retomar, []);
});

function apiFalsa({ ativos = [], cancelados = [], prs = [], agora = {}, atras = {} }) {
  const escritas = [];
  const pedir = async (metodo, caminho) => {
    if (metodo === 'POST') { escritas.push(caminho); return null; }
    if (caminho.startsWith('pulls?')) return prs;
    if (caminho.startsWith('compare/')) return { behind_by: atras[/\.\.\.([^?]+)/.exec(caminho)[1]] ?? 0 };
    const um = /^actions\/runs\/(\d+)$/.exec(caminho);
    if (um) return agora[um[1]] ?? ativos.find((r) => r.id === Number(um[1]));
    const status = /status=(\w+)/.exec(caminho)[1];
    return { workflow_runs: status === 'cancelled' ? cancelados : ativos.filter((r) => r.status === status) };
  };
  return { pedir, escritas };
}
const rodar = (api, extra) => executar({
  pedir: api.pedir, workflows: ['ci.yml'], vagas: 1, aplicar: true, log: () => {}, ...extra,
});

test('usa force-cancel e não cancela o que começou depois da listagem', async () => {
  const [a, b, c] = [run('a'), run('b'), run('c')];
  const api = apiFalsa({
    ativos: [a, b, c], prs: [pr(1, 'a'), pr(2, 'b'), pr(3, 'c')], agora: { [b.id]: { ...b, status: 'in_progress' } },
  });
  await rodar(api);
  assert.deepEqual(api.escritas, [`actions/runs/${c.id}/force-cancel`]);
});

test('retoma a próxima em dia e pula a que ficou atrás da main', async () => {
  const [a, b] = [run('a'), run('b')];
  const api = apiFalsa({ cancelados: [a, b], prs: [pr(1, 'a'), pr(2, 'b')], atras: { a: 3 } });
  assert.deepEqual((await rodar(api)).retomadas, [2]);
  assert.deepEqual(api.escritas, [`actions/runs/${b.id}/rerun`]);
});

test('simulação não escreve nada', async () => {
  const api = apiFalsa({ ativos: [run('a'), run('b')], prs: [pr(1, 'a'), pr(2, 'b')] });
  assert.equal((await rodar(api, { aplicar: false })).adiados, 1);
  assert.deepEqual(api.escritas, []);
});
