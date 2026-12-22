import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
<<<<<<< HEAD
import { classificar, decidir, estadoDoCheck, checksObrigatorios, resolverDesconhecidos, confirmarCandidato, listaSaturada, LIMITE_PRS, erroTransitorio } from './fila-merge.mjs';
=======
import { classificar, decidir, estadoDoCheck, checksObrigatorios, resolverDesconhecidos, confirmarCandidato, listaSaturada, LIMITE_PRS, ehTransitorio, precisaDeRollup, rollupDeCada, CAMPOS_LEVES } from './fila-merge.mjs';
>>>>>>> 98bee34e09d (fix(ci): fila de merge para de pedir rollup de todas as PRs e sobrevive a 502)

const OBRIG = ['🧪 Unit Tests', 'Contrato DB offline'];
const ok = (name) => ({ __typename: 'CheckRun', name, status: 'COMPLETED', conclusion: 'SUCCESS', startedAt: '2026-10-15T10:00:00Z' });
const rodando = (name) => ({ __typename: 'CheckRun', name, status: 'IN_PROGRESS', conclusion: '', startedAt: '2026-10-15T10:05:00Z' });
const falhou = (name, startedAt = '2026-10-15T10:00:00Z') => ({ __typename: 'CheckRun', name, status: 'COMPLETED', conclusion: 'FAILURE', startedAt });
const verde = OBRIG.map(ok);

function pr(number, extra = {}) {
  return {
    number,
    isDraft: false,
    baseRefName: 'main',
    autoMergeRequest: { enabledAt: `2026-10-15T0${number % 10}:00:00Z` },
    mergeStateStatus: 'BEHIND',
    statusCheckRollup: verde,
    ...extra,
  };
}

test('os checks obrigatórios saem do baseline do settings-guard (fonte única)', () => {
  // Resgate: as duas assertivas originais cravavam `length === 6` e o nome
  // '🧩 Node CI Scripts'. As duas envelheceram e contradiziam o titulo deste
  // teste: o perimetro mudou (hoje o baseline tem 3 — CI Gate, Build e
  // TypeCheck; os demais passaram a ser agregados pelo CI Gate) e numero/nome
  // cravados aqui transformam "fonte unica" em "duas fontes que precisam ser
  // mantidas em sincronia a mao". Agora comparamos contra o PROPRIO baseline,
  // entao o teste segue valido em qualquer mudanca de perimetro.
  const baseline = JSON.parse(
    readFileSync(new URL('./github-settings-baseline.json', import.meta.url), 'utf8'),
  );
  const lista = checksObrigatorios();
  assert.deepEqual(lista, baseline.branch_protection_main.required_status_checks);
  // Nao-vacuidade: baseline sem check obrigatorio deixaria a fila cega (toda PR
  // pareceria verde e a fila autorizaria qualquer uma).
  assert.ok(lista.length > 0);
});

test('estado do check: ausente e em andamento são pendentes; cancelado é encerrado, não falha', () => {
  assert.equal(estadoDoCheck([], '🧪 Unit Tests'), 'pendente');
  assert.equal(estadoDoCheck([rodando('🧪 Unit Tests')], '🧪 Unit Tests'), 'pendente');
  // CANCELLED/ACTION_REQUIRED/STALE terminaram sem sucesso e sem culpar o código, e
  // não voltam a rodar sozinhos: estado próprio, nem 'falhou' nem 'pendente'.
  assert.equal(estadoDoCheck([{ ...ok('🧪 Unit Tests'), conclusion: 'CANCELLED' }], '🧪 Unit Tests'), 'encerrado');
  assert.equal(estadoDoCheck([{ ...ok('🧪 Unit Tests'), conclusion: 'ACTION_REQUIRED' }], '🧪 Unit Tests'), 'encerrado');
  assert.equal(estadoDoCheck([{ ...ok('🧪 Unit Tests'), conclusion: 'STALE' }], '🧪 Unit Tests'), 'encerrado');
  assert.equal(estadoDoCheck([falhou('🧪 Unit Tests')], '🧪 Unit Tests'), 'falhou');
  assert.equal(estadoDoCheck([{ ...ok('🧪 Unit Tests'), conclusion: 'SKIPPED' }], '🧪 Unit Tests'), 'passou');
});

test('estado do check: shard com nome parecido não é confundido com o agregador', () => {
  assert.equal(estadoDoCheck([falhou('🧪 Unit Tests (1/3)')], '🧪 Unit Tests'), 'pendente');
});

test('estado do check: vale o run mais recente do mesmo nome', () => {
  const rollup = [falhou('🧪 Unit Tests', '2026-10-15T09:00:00Z'), ok('🧪 Unit Tests')];
  assert.equal(estadoDoCheck(rollup, '🧪 Unit Tests'), 'passou');
});

test('estado do check: StatusContext usa state', () => {
  assert.equal(estadoDoCheck([{ __typename: 'StatusContext', context: 'Contrato DB offline', state: 'PENDING' }], 'Contrato DB offline'), 'pendente');
  assert.equal(estadoDoCheck([{ __typename: 'StatusContext', context: 'Contrato DB offline', state: 'SUCCESS' }], 'Contrato DB offline'), 'passou');
});

test('classificar: draft, sem auto-merge, outra base e conflito ficam fora da fila', () => {
  assert.equal(classificar(pr(1, { isDraft: true }), OBRIG), 'fora');
  assert.equal(classificar(pr(1, { autoMergeRequest: null }), OBRIG), 'fora');
  assert.equal(classificar(pr(1, { baseRefName: 'outra' }), OBRIG), 'fora');
  assert.equal(classificar(pr(1, { mergeStateStatus: 'DIRTY' }), OBRIG), 'fora');
  assert.equal(classificar(pr(1, { isCrossRepository: true }), OBRIG), 'fora');
  // Fork em dia com a main e rodando checks ocupa a vez como qualquer outra.
  assert.equal(classificar(pr(1, { isCrossRepository: true, mergeStateStatus: 'BLOCKED', statusCheckRollup: OBRIG.map(rodando) }), OBRIG), 'em-voo');
});

test('classificar: BEHIND com checks verdes aguarda; com check obrigatório vermelho fica bloqueada', () => {
  assert.equal(classificar(pr(1), OBRIG), 'aguardando');
  assert.equal(classificar(pr(1, { statusCheckRollup: [ok('🧪 Unit Tests'), falhou('Contrato DB offline')] }), OBRIG), 'bloqueada');
});

test('classificar: atualizada com a main e rodando (ou verde) ocupa a vez', () => {
  assert.equal(classificar(pr(1, { mergeStateStatus: 'BLOCKED', statusCheckRollup: OBRIG.map(rodando) }), OBRIG), 'em-voo');
  assert.equal(classificar(pr(1, { mergeStateStatus: 'CLEAN' }), OBRIG), 'em-voo');
  assert.equal(classificar(pr(1, { mergeStateStatus: 'UNKNOWN' }), OBRIG), 'em-voo');
});

test('decidir: com uma PR em voo, ninguém mais é atualizado (o desperdicio O(N²) de 15/10)', () => {
  const prs = [pr(1, { mergeStateStatus: 'BLOCKED', statusCheckRollup: OBRIG.map(rodando) }), pr(2), pr(3)];
  const d = decidir(prs, OBRIG);
  assert.equal(d.acao, 'esperar');
  assert.deepEqual(d.emVoo, [1]);
});

test('decidir: sem PR em voo, atualiza só UMA — a que habilitou o auto-merge primeiro (FIFO)', () => {
  const prs = [
    pr(7, { autoMergeRequest: { enabledAt: '2026-10-15T12:00:00Z' } }),
    pr(4, { autoMergeRequest: { enabledAt: '2026-10-15T08:00:00Z' } }),
    pr(5, { autoMergeRequest: { enabledAt: '2026-10-15T09:00:00Z' } }),
  ];
  const d = decidir(prs, OBRIG);
  assert.equal(d.acao, 'atualizar');
  assert.equal(d.pr, 4);
  assert.deepEqual(d.fila, [4, 5, 7]);
  assert.deepEqual(d.restantes, [5, 7]);
});

test('decidir: PR bloqueada não entra na fila nem a trava', () => {
  const prs = [pr(1, { statusCheckRollup: [falhou('🧪 Unit Tests')] }), pr(2)];
  const d = decidir(prs, OBRIG);
  assert.equal(d.acao, 'atualizar');
  assert.equal(d.pr, 2);
  assert.deepEqual(d.bloqueadas, [1]);
});

test('decidir: em voo que ficou vermelha libera a vez para a próxima', () => {
  const prs = [pr(1, { mergeStateStatus: 'BLOCKED', statusCheckRollup: [ok('🧪 Unit Tests'), falhou('Contrato DB offline')] }), pr(2)];
  const d = decidir(prs, OBRIG);
  assert.equal(d.acao, 'atualizar');
  assert.equal(d.pr, 2);
});

test('decidir: fila vazia não faz nada', () => {
  assert.equal(decidir([], OBRIG).acao, 'nada');
  assert.equal(decidir([pr(1, { autoMergeRequest: null })], OBRIG).acao, 'nada');
});

test('UNKNOWN com auto-merge vira BEHIND quando a comparação diz que está atrás (a fila não trava)', async () => {
  const prs = [
    pr(1, { mergeStateStatus: 'UNKNOWN', headRefOid: 'h1' }),
    pr(2, { mergeStateStatus: 'UNKNOWN', headRefOid: 'h2' }),
    pr(3, { mergeStateStatus: 'UNKNOWN', headRefOid: 'h3' }),
  ];
  const atras = { h1: 4, h2: 0 };
  const resolvidas = await resolverDesconhecidos(prs, async (h) => {
    if (!(h in atras)) throw new Error('HTTP 502');
    return atras[h];
  });
  assert.deepEqual(resolvidas.map((p) => p.mergeStateStatus), ['BEHIND', 'UNKNOWN', 'UNKNOWN']);
  // h2 está em dia (ocupa a vez); h3 sem resposta fica conservador (também ocupa).
  assert.equal(decidir(resolvidas, OBRIG).acao, 'esperar');
  assert.equal(decidir([resolvidas[0]], OBRIG).pr, 1);
});

test('PR sem auto-merge ou draft não gasta chamada de API', async () => {
  let chamadas = 0;
  await resolverDesconhecidos(
    [pr(1, { mergeStateStatus: 'UNKNOWN', autoMergeRequest: null, headRefOid: 'h' }), pr(2, { mergeStateStatus: 'UNKNOWN', isDraft: true, headRefOid: 'h' })],
    async () => { chamadas += 1; return 1; },
  );
  assert.equal(chamadas, 0);
});

test('PR de fork na frente não trava a fila: fica fora e a próxima é escolhida', () => {
  const prs = [
    pr(1, { isCrossRepository: true, autoMergeRequest: { enabledAt: '2026-10-15T01:00:00Z' } }),
    pr(2, { autoMergeRequest: { enabledAt: '2026-10-15T02:00:00Z' } }),
  ];
  const d = decidir(prs, OBRIG);
  assert.equal(d.acao, 'atualizar');
  assert.deepEqual(d.fila, [2]);
});

test('fork em dia com a main segura a fila; nenhuma interna é atualizada junto', () => {
  const prs = [
    pr(1, { isCrossRepository: true, mergeStateStatus: 'BLOCKED', statusCheckRollup: OBRIG.map(rodando) }),
    pr(2),
  ];
  const d = decidir(prs, OBRIG);
  assert.equal(d.acao, 'esperar');
  assert.deepEqual(d.emVoo, [1]);
});

test('confirmarCandidato: só autoriza o próximo não recusado, com ninguém em voo', () => {
  const fila = { acao: 'atualizar', pr: 1, fila: [1, 2], restantes: [2], bloqueadas: [] };
  assert.equal(confirmarCandidato(fila, 2, [1]), true);
  assert.equal(confirmarCandidato(fila, 2), false, 'sem recusa, a 1 ainda está à frente');
  // PR mais antiga ficou elegível no meio da execução: ela passa à frente da 2 (Codex, #1951).
  assert.equal(confirmarCandidato({ acao: 'atualizar', pr: 7, fila: [7, 1, 2], restantes: [1, 2], bloqueadas: [] }, 2, [1]), false);
  assert.equal(confirmarCandidato({ acao: 'esperar', emVoo: [9], bloqueadas: [] }, 2), false);
  assert.equal(confirmarCandidato({ acao: 'atualizar', pr: 1, fila: [1], restantes: [], bloqueadas: [] }, 2), false);
  assert.equal(confirmarCandidato({ acao: 'nada', bloqueadas: [] }, 2), false);
});

test('classificar: atualizada com check obrigatório cancelado SAI da fila; BEHIND continua nela', () => {
  const cancelado = { ...ok('Contrato DB offline'), conclusion: 'CANCELLED' };
  const rollup = [ok('🧪 Unit Tests'), cancelado];
  // Já atualizada: nada vai rodar de novo sozinho, então ocupar a vez travaria a fila.
  assert.equal(classificar(pr(1, { mergeStateStatus: 'BLOCKED', statusCheckRollup: rollup }), OBRIG), 'bloqueada');
  assert.equal(classificar(pr(1, { mergeStateStatus: 'CLEAN', statusCheckRollup: rollup }), OBRIG), 'bloqueada');
  // BEHIND: o update-branch gera head novo e os checks rodam outra vez — segue na fila.
  assert.equal(classificar(pr(1, { statusCheckRollup: rollup }), OBRIG), 'aguardando');
});

test('decidir: CI cancelada numa PR atualizada não segura a fila para sempre (Codex e Devin, #3231)', () => {
  const cancelados = OBRIG.map((n) => ({ ...ok(n), conclusion: 'CANCELLED' }));
  const prs = [pr(1, { mergeStateStatus: 'BLOCKED', statusCheckRollup: cancelados }), pr(2)];
  const d = decidir(prs, OBRIG);
  // Antes do fix este caso devolvia { acao: 'esperar', emVoo: [1] } em toda execução.
  assert.equal(d.acao, 'atualizar');
  assert.equal(d.pr, 2);
  assert.deepEqual(d.bloqueadas, [1]);
});

test('lista saturada é recusada: decidir com página cortada quebraria FIFO e serialização', () => {
  const cheia = Array.from({ length: LIMITE_PRS }, (_, i) => pr(i + 1));
  assert.equal(listaSaturada(cheia), true);
  assert.equal(listaSaturada(cheia.slice(0, LIMITE_PRS - 1)), false);
  assert.equal(listaSaturada([]), false);
  assert.ok(LIMITE_PRS > 100, 'o limite tem de caber a folga real do repo');
});

<<<<<<< HEAD
// Retry de borda: a fila morria em 500/502/503 porque só 504 era considerado
// transitório — as PRs #3938, #3996, #4063 e #4098 relatavam exatamente isso e
// todas fecharam sem merge, com a alegação de porte para a #4122, que também
// nunca mergeou.
test('erroTransitorio cobre os 5xx de borda do GitHub', () => {
  for (const codigo of [500, 502, 503, 504]) {
    assert.equal(erroTransitorio(`HTTP ${codigo}: alguma coisa`), true, `HTTP ${codigo} tem de retentar`);
  }
  assert.equal(erroTransitorio('gh: Bad Gateway (https://api.github.com/graphql)'), true);
  assert.equal(erroTransitorio('Service Unavailable'), true);
  assert.equal(erroTransitorio('Internal Server Error'), true);
  assert.equal(erroTransitorio('Gateway Timeout'), true);
});

test('erroTransitorio mantem os erros de socket e JSON cortado', () => {
  assert.equal(erroTransitorio('read ECONNRESET'), true);
  assert.equal(erroTransitorio('connect ETIMEDOUT 140.82.0.1:443'), true);
  assert.equal(erroTransitorio('timeout expired'), true);
  assert.equal(erroTransitorio('unexpected end of JSON input'), true);
});

test('erroTransitorio NAO retenta erro permanente nem numero solto', () => {
  assert.equal(erroTransitorio('HTTP 403: Forbidden'), false, '403 e permanente');
  assert.equal(erroTransitorio('HTTP 404: Not Found'), false);
  assert.equal(erroTransitorio('HTTP 422: Validation Failed'), false);
  assert.equal(erroTransitorio('gh: autenticacao invalida'), false);
  // Numero parecido no texto nao pode virar retry: PR 4502, 5040 commits, etc.
  assert.equal(erroTransitorio('pull request 4502 nao encontrada'), false, 'numero de PR nao e 502');
  assert.equal(erroTransitorio('5040 commits atras'), false);
  assert.equal(erroTransitorio(''), false);
  assert.equal(erroTransitorio(undefined), false);
=======
// --- 17/12/2026: a fila ficou ~10 h sem run verde (9 sucessos em 100). Causa medida nos
// logs: `HTTP 502: 502 Bad Gateway` no `gh pr list` com statusCheckRollup de 171 PRs.

test('retry: 502 e 503 sao transitorios como o 504 (o 502 matava o job na 1a tentativa)', () => {
  assert.equal(ehTransitorio('HTTP 502: 502 Bad Gateway (https://api.github.com/graphql)\n'), true);
  assert.equal(ehTransitorio('HTTP 503: 503 Service Unavailable (https://api.github.com/graphql)\n'), true);
  assert.equal(ehTransitorio('HTTP 504: 504 Gateway Timeout (https://api.github.com/graphql)\n'), true);
  assert.equal(ehTransitorio('ECONNRESET'), true);
});

test('retry: erro permanente nao vira retry (403, 404, 422 e falta de permissao)', () => {
  assert.equal(ehTransitorio('HTTP 403: Resource not accessible by integration'), false);
  assert.equal(ehTransitorio('HTTP 404: Not Found'), false);
  assert.equal(ehTransitorio('HTTP 422: Validation Failed'), false);
  assert.equal(ehTransitorio(''), false);
  assert.equal(ehTransitorio(undefined), false);
});

test('a consulta de TODA PR aberta nao pede statusCheckRollup (era o campo que estourava)', () => {
  assert.equal(CAMPOS_LEVES.includes('statusCheckRollup'), false);
  for (const campo of ['number', 'isDraft', 'isCrossRepository', 'baseRefName', 'headRefOid', 'autoMergeRequest', 'mergeStateStatus']) {
    assert.ok(CAMPOS_LEVES.split(',').includes(campo), `falta o campo barato ${campo}`);
  }
});

test('precisaDeRollup espelha o filtro barato de classificar: quem nao precisa fica fora', () => {
  const obrigatorios = checksObrigatorios();
  const casos = [
    { number: 1, isDraft: true, autoMergeRequest: { enabledAt: 'a' }, mergeStateStatus: 'BEHIND' },
    { number: 2, isDraft: false, autoMergeRequest: null, mergeStateStatus: 'BEHIND' },
    { number: 3, isDraft: false, autoMergeRequest: { enabledAt: 'a' }, baseRefName: 'develop', mergeStateStatus: 'BEHIND' },
    { number: 4, isDraft: false, autoMergeRequest: { enabledAt: 'a' }, mergeStateStatus: 'DIRTY' },
  ];
  for (const pr of casos) {
    assert.equal(precisaDeRollup(pr), false, `#${pr.number} nao devia precisar de rollup`);
    assert.equal(classificar(pr, obrigatorios), 'fora', `#${pr.number} devia estar fora da fila`);
  }
  const naFila = { number: 5, isDraft: false, autoMergeRequest: { enabledAt: 'a' }, baseRefName: 'main', mergeStateStatus: 'BEHIND' };
  assert.equal(precisaDeRollup(naFila), true);
  assert.notEqual(classificar(naFila, obrigatorios), 'fora');
});

test('rollupDeCada so consulta a PR da fila: 171 abertas, 2 elegiveis = 2 chamadas', () => {
  const abertas = Array.from({ length: 171 }, (_, i) => ({
    number: i + 1, isDraft: false, autoMergeRequest: null, baseRefName: 'main', mergeStateStatus: 'BEHIND',
  }));
  abertas[10].autoMergeRequest = { enabledAt: '2026-12-17T01:00:00Z' };
  abertas[99].autoMergeRequest = { enabledAt: '2026-12-17T02:00:00Z' };
  const pedidas = [];
  const saida = rollupDeCada(abertas, (n) => { pedidas.push(n); return [{ name: 'x', status: 'COMPLETED', conclusion: 'SUCCESS' }]; });
  assert.deepEqual(pedidas, [11, 100]);
  assert.equal(saida.filter((p) => p.statusCheckRollup).length, 2);
  assert.equal(saida.length, 171);
});

test('rollupDeCada entrega o rollup certo: decidir continua separando verde de vermelha', () => {
  const obrigatorios = checksObrigatorios();
  const verdes = obrigatorios.map((name) => ({ name, status: 'COMPLETED', conclusion: 'SUCCESS' }));
  const vermelhos = obrigatorios.map((name, i) => ({ name, status: 'COMPLETED', conclusion: i === 0 ? 'FAILURE' : 'SUCCESS' }));
  const abertas = [
    { number: 7, isDraft: false, autoMergeRequest: { enabledAt: '2026-12-17T01:00:00Z' }, baseRefName: 'main', mergeStateStatus: 'BEHIND' },
    { number: 8, isDraft: false, autoMergeRequest: { enabledAt: '2026-12-17T02:00:00Z' }, baseRefName: 'main', mergeStateStatus: 'BEHIND' },
  ];
  const comRollup = rollupDeCada(abertas, (n) => (n === 7 ? vermelhos : verdes));
  const decisao = decidir(comRollup, obrigatorios);
  assert.equal(decisao.acao, 'atualizar');
  assert.equal(decisao.pr, 8);
  assert.deepEqual(decisao.bloqueadas, [7]);
>>>>>>> 98bee34e09d (fix(ci): fila de merge para de pedir rollup de todas as PRs e sobrevive a 502)
});
