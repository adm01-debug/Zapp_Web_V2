#!/usr/bin/env node
// Fila de merge serial (substitui a fila nativa, indisponível em conta `User`).
//
// Problema medido em 15/10/2026: com `strict=true`, cada merge na `main` deixava
// todas as PRs com auto-merge BEHIND, e o auto-update-pr-branch atualizava TODAS
// de uma vez. As N PRs recomeçavam a CI completa, só uma entrava, e as outras
// voltavam a BEHIND e recomeçavam do zero — trabalho O(N²), runners disputados
// (até 3 min de fila por job) e nenhuma PR andando mais rápido por isso.
//
// Regra desta fila:
//   1. Só uma PR "em voo" por vez (atualizada com a main e com checks rodando,
//      ou verde esperando o auto-merge disparar). Havendo uma, ninguém mais é
//      atualizado.
//   2. Sem PR em voo, atualiza só a PRÓXIMA: a BEHIND com auto-merge que habilitou
//      o auto-merge primeiro (FIFO por `enabledAt`) — ninguém volta para o fim da fila.
//   3. PR com check obrigatório falhando não é atualizada: rodaria de novo para
//      falhar de novo. Ela volta para a fila quando o autor empurrar a correção.
//
// Uso no workflow: `node scripts/ci/fila-merge.mjs` (lê `gh pr list` e grava
// `pr=<número>` em $GITHUB_OUTPUT quando há alguém a atualizar).

import { readFileSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolverExecutavel } from '../lib/seguranca-processo.mjs';

const RAIZ = new URL('../../', import.meta.url);

// Erro transitorio de rede/API: vale repetir. Erros permanentes (403, 404, 422,
// auth) nunca entram aqui. `502 Bad Gateway` entrou em 16/12/2026: o GitHub
// devolveu isso na escolha da PR da fila e o passo morreu na hora, deixando
// 100+ PRs BEHIND ate o proximo ciclo.
export function erroTransitorio(stderr) {
  return /\b(500|502|503|504)\b|Gateway Timeout|Bad Gateway|Service Unavailable|Internal Server Error|timeout expired|ECONNRESET|ETIMEDOUT|unexpected end of JSON|rate limit/i.test(stderr);
}

export function execComRetry(cmd, args, opts, { tentativas = 3, esperas = [5000, 10000, 20000] } = {}) {
  for (let i = 0; ; i++) {
    try {
      return execFileSync(cmd, args, opts);
    } catch (err) {
      const stderr = String(err.stderr ?? '');
      const transitorio = erroTransitorio(stderr);
      if (!transitorio || i >= tentativas - 1) throw err;
      const espera = esperas[i] ?? esperas.at(-1);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, espera);
    }
  }
}

// `gh pr list --limit 300 --json statusCheckRollup` monta um payload GraphQL grande
// demais: desde 13/12/2026 a API responde 502 em TODA execucao da fila (runs
// 49247429366, 49267898694, 49253937661), nao por carga do runner. A consulta abaixo
// pagina de PAGINA_PRS em PAGINA_PRS e devolve exatamente os mesmos campos que o
// `gh pr list` devolvia, para `classificar`/`estadoDoCheck` nao mudarem de contrato.
export const PAGINA_PRS = 25;

export const CONSULTA_PRS = `query($owner: String!, $name: String!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(states: OPEN, baseRefName: "main", first: ${PAGINA_PRS}, after: $cursor) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        isDraft
        isCrossRepository
        baseRefName
        headRefOid
        mergeStateStatus
        autoMergeRequest { enabledAt }
        statusCheckRollup {
          contexts(first: 100) {
            nodes {
              __typename
              ... on CheckRun { name status conclusion startedAt }
              ... on StatusContext { context state }
            }
          }
        }
      }
    }
  }
}`;

// No do GraphQL -> formato que o `gh pr list --json` devolvia.
export function mapNoPr(no) {
  const contextos = no?.statusCheckRollup?.contexts?.nodes ?? [];
  return {
    number: no.number,
    isDraft: no.isDraft,
    isCrossRepository: no.isCrossRepository,
    baseRefName: no.baseRefName,
    headRefOid: no.headRefOid,
    autoMergeRequest: no.autoMergeRequest ? { enabledAt: no.autoMergeRequest.enabledAt } : null,
    mergeStateStatus: no.mergeStateStatus,
    statusCheckRollup: contextos.map((c) => (c.__typename === 'StatusContext'
      ? { __typename: 'StatusContext', context: c.context, state: c.state }
      : { __typename: 'CheckRun', name: c.name, status: c.status, conclusion: c.conclusion, startedAt: c.startedAt })),
  };
}

// Le todas as PRs abertas com base na main, uma pagina por chamada.
// `executar` e injetavel para teste; em producao e o `execComRetry`.
export function listarPrs(repo, executar = null) {
  const [owner, name] = String(repo).split('/');
  if (!owner || !name) throw new Error(`fila-merge: repositorio invalido "${repo}"`);
  // `resolverExecutavel` so roda em producao: quando o teste injeta `executar`
  // nao ha `gh` no PATH e resolver antes da chamada quebrava a suite.
  const paginar = executar
    ? (args) => executar(null, args, { encoding: 'utf8' })
    : (args) => execComRetry(resolverExecutavel('gh'), args, { encoding: 'utf8' });
  const saida = [];
  let cursor = null;
  for (;;) {
    const args = ['api', 'graphql', '-f', `query=${CONSULTA_PRS}`, '-f', `owner=${owner}`, '-f', `name=${name}`];
    if (cursor) args.push('-f', `cursor=${cursor}`);
    const bruto = paginar(args);
    const pagina = JSON.parse(bruto)?.data?.repository?.pullRequests;
    if (!pagina) throw new Error('fila-merge: resposta do GraphQL sem pullRequests');
    for (const no of pagina.nodes ?? []) saida.push(mapNoPr(no));
    if (!pagina.pageInfo?.hasNextPage || !pagina.pageInfo?.endCursor) break;
    if (saida.length >= LIMITE_PRS) break; // saturacao: `listaSaturada` decide o que fazer
    cursor = pagina.pageInfo.endCursor;
  }
  return saida;
}

export function checksObrigatorios() {
  const baseline = JSON.parse(readFileSync(new URL('scripts/ci/github-settings-baseline.json', RAIZ), 'utf8'));
  return baseline.branch_protection_main.required_status_checks;
}

const PASSOU = new Set(['SUCCESS', 'SKIPPED', 'NEUTRAL']);
const FALHOU = new Set(['FAILURE', 'TIMED_OUT', 'STARTUP_FAILURE', 'ERROR']);
// Conclusões que terminaram SEM sucesso e sem veredito sobre o código. Não voltam a
// rodar por conta própria, então para uma PR já atualizada não são o mesmo que
// "pendente" — ver `classificar` (Codex e Devin na PR #3231).
const ENCERRADO = new Set(['CANCELLED', 'ACTION_REQUIRED', 'STALE']);

// Estado de UM check obrigatório no head da PR:
// 'passou' | 'falhou' | 'encerrado' | 'pendente'.
// 'encerrado' não é falha (cancelar um run não é defeito do código), mas também não
// termina sozinho: quem decide o que fazer com isso é `classificar`.
export function estadoDoCheck(rollup, nome) {
  const entradas = (rollup ?? []).filter((c) => (c.name ?? c.context) === nome);
  if (entradas.length === 0) return 'pendente';
  // Mais de uma entrada com o mesmo nome = runs repetidos no mesmo head; vale a mais recente.
  const atual = entradas.reduce((a, b) => (String(b.startedAt ?? '') > String(a.startedAt ?? '') ? b : a));
  if (atual.__typename === 'StatusContext' || atual.state) {
    if (atual.state === 'SUCCESS') return 'passou';
    if (atual.state === 'FAILURE' || atual.state === 'ERROR') return 'falhou';
    return 'pendente';
  }
  if (atual.status !== 'COMPLETED') return 'pendente';
  if (PASSOU.has(atual.conclusion)) return 'passou';
  if (FALHOU.has(atual.conclusion)) return 'falhou';
  if (ENCERRADO.has(atual.conclusion)) return 'encerrado';
  return 'pendente';
}

// 'fora' | 'em-voo' | 'aguardando' | 'bloqueada'
export function classificar(pr, obrigatorios) {
  if (pr.isDraft || !pr.autoMergeRequest || (pr.baseRefName && pr.baseRefName !== 'main')) return 'fora';
  if (pr.mergeStateStatus === 'DIRTY') return 'fora'; // conflito: só o autor resolve
  const estados = obrigatorios.map((n) => estadoDoCheck(pr.statusCheckRollup, n));
  if (estados.includes('falhou')) return 'bloqueada';
  // PR de fork ATRASADA fica fora: o GITHUB_TOKEN não escreve no repositório de
  // origem, então o update-branch nunca funcionaria. Fork já em dia com a main
  // continua contando como em voo (abaixo): ignorá-la deixaria outra PR ser
  // atualizada junto, e essa outra ficaria velha assim que a fork entrasse.
  // BEHIND com check encerrado segue na fila: o update-branch cria um head novo e os
  // checks rodam outra vez.
  if (pr.mergeStateStatus === 'BEHIND') return pr.isCrossRepository ? 'fora' : 'aguardando';
  // Atualizada com a main e com check obrigatório encerrado sem sucesso: não há mais
  // atualização para disparar o check de novo, então contá-la como em voo travaria a
  // fila para sempre. Sai da fila até alguém empurrar correção ou pedir rerun.
  if (estados.includes('encerrado')) return 'bloqueada';
  // Atualizada com a main (CLEAN/BLOCKED/UNSTABLE/HAS_HOOKS/UNKNOWN): checks
  // rodando ou verde esperando o auto-merge — em ambos os casos ocupa a vez.
  return 'em-voo';
}

export function decidir(prs, obrigatorios) {
  const classes = prs.map((pr) => ({ pr, classe: classificar(pr, obrigatorios) }));
  const emVoo = classes.filter((c) => c.classe === 'em-voo');
  const bloqueadas = classes.filter((c) => c.classe === 'bloqueada').map((c) => c.pr.number);
  if (emVoo.length > 0) {
    return { acao: 'esperar', emVoo: emVoo.map((c) => c.pr.number), bloqueadas };
  }
  const fila = classes
    .filter((c) => c.classe === 'aguardando')
    .map((c) => c.pr)
    .sort((a, b) => {
      const ea = String(a.autoMergeRequest.enabledAt ?? '');
      const eb = String(b.autoMergeRequest.enabledAt ?? '');
      return ea === eb ? a.number - b.number : ea < eb ? -1 : 1;
    });
  if (fila.length === 0) return { acao: 'nada', bloqueadas };
  // `fila` vai inteira, em ordem: se o update-branch da primeira for recusado
  // (403/422), o workflow tenta a próxima na mesma execução em vez de travar.
  return { acao: 'atualizar', pr: fila[0].number, fila: fila.map((p) => p.number), restantes: fila.slice(1).map((p) => p.number), bloqueadas };
}

// Depois de uma recusa 403/422, o laço do workflow só tenta o próximo candidato se uma
// decisão recalculada AGORA ainda o autoriza: nenhuma PR em voo e ele é a PRIMEIRA da
// fila recalculada que ainda não foi recusada nesta execução. A lista lida no início pode
// estar velha: outra PR pode ter entrado em voo, ou uma PR mais antiga ter ficado elegível
// e passado à frente (Codex, PRs #1950 e #1951).
export function confirmarCandidato(decisao, numero, recusadas = []) {
  if (decisao.acao !== 'atualizar') return false;
  return decisao.fila.find((n) => !recusadas.includes(n)) === numero;
}

// `gh pr list` devolve mergeStateStatus=UNKNOWN enquanto o GitHub nao calculou a
// mergeabilidade (calculo assincrono). Tratar UNKNOWN como "em voo" travaria a fila;
// por isso, para PRs com auto-merge em UNKNOWN, a defasagem vem de uma comparacao
// direta (compare main...head → behind_by), que nao depende desse calculo.
export async function resolverDesconhecidos(prs, behindBy) {
  const saida = [];
  for (const pr of prs) {
    if (pr.mergeStateStatus !== 'UNKNOWN' || pr.isDraft || !pr.autoMergeRequest || !pr.headRefOid) {
      saida.push(pr);
      continue;
    }
    let atras = null;
    try {
      atras = await behindBy(pr.headRefOid);
    } catch {
      atras = null; // sem resposta: continua UNKNOWN (conservador: ocupa a vez)
    }
    saida.push(atras > 0 ? { ...pr, mergeStateStatus: 'BEHIND' } : pr);
  }
  return saida;
}

// `gh pr list --limit N` corta ANTES de qualquer filtro de elegibilidade: draft e PR sem
// auto-merge gastam o mesmo limite. Com a lista cortada, `decidir` pode não ver a PR em
// voo (autorizando duas atualizações juntas) nem a mais antiga (quebrando o FIFO).
export const LIMITE_PRS = 300;

export function listaSaturada(prs, limite = LIMITE_PRS) {
  return prs.length >= limite;
}

async function decisaoAtual(repo) {
  const lista = listarPrs(repo);
  const behindBy = async (head) => Number(execComRetry(resolverExecutavel('gh'), [
    'api', `repos/${repo}/compare/main...${head}`, '--jq', '.behind_by',
  ], { encoding: 'utf8' }).trim());
  // Fail-closed: é melhor o job falhar pedindo paginação do que serializar errado
  // (Devin, PR #3231).
  if (listaSaturada(lista)) {
    throw new Error(`fila-merge: ${lista.length} PRs abertas atingem o limite de ${LIMITE_PRS}; pagine a consulta antes de decidir`);
  }
  const prs = await resolverDesconhecidos(lista, behindBy);
  return decidir(prs, checksObrigatorios());
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) {
    console.error('GITHUB_REPOSITORY ausente');
    process.exit(2);
  }
  // `--confirmar N [--recusadas "A B"]`: exit 0 se N é a próxima da fila recalculada,
  // desconsideradas as já recusadas nesta execução; 3 se não (alguém em voo, outra PR à
  // frente, N fora da fila). Não escreve output nem summary.
  const iConfirmar = process.argv.indexOf('--confirmar');
  if (iConfirmar !== -1) {
    const numero = Number(process.argv[iConfirmar + 1]);
    if (!Number.isInteger(numero) || numero <= 0) {
      console.error('--confirmar exige o número da PR');
      process.exit(2);
    }
    const iRecusadas = process.argv.indexOf('--recusadas');
    const recusadas = iRecusadas === -1 ? [] : String(process.argv[iRecusadas + 1] ?? '')
      .split(/\s+/).map(Number).filter((n) => Number.isInteger(n) && n > 0);
    const decisao = await decisaoAtual(repo);
    if (confirmarCandidato(decisao, numero, recusadas)) return;
    const motivo = decisao.acao === 'esperar' ? `em voo: #${decisao.emVoo.join(', #')}` : `#${numero} não é mais a próxima da fila`;
    console.log(`Fila recalculada não autoriza #${numero} (${motivo}).`);
    process.exit(3);
  }
  const decisao = await decisaoAtual(repo);
  const linhas = [];
  if (decisao.acao === 'esperar') linhas.push(`Em voo: #${decisao.emVoo.join(', #')} — ninguém mais é atualizado agora.`);
  if (decisao.acao === 'nada') linhas.push('Nenhuma PR com auto-merge esperando atualização.');
  if (decisao.acao === 'atualizar') {
    linhas.push(`Próxima da fila: #${decisao.pr}.`);
    if (decisao.restantes.length) linhas.push(`Esperando a vez (sem gastar CI): #${decisao.restantes.join(', #')}.`);
  }
  if (decisao.bloqueadas.length) linhas.push(`Fora da fila até corrigir check obrigatório: #${decisao.bloqueadas.join(', #')}.`);
  for (const l of linhas) console.log(l);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Fila de merge\n\n${linhas.map((l) => `- ${l}`).join('\n')}\n`);
  if (process.env.GITHUB_OUTPUT && decisao.acao === 'atualizar') {
    // Só inteiros saem daqui: o workflow itera sobre esta lista no shell.
    const fila = decisao.fila.filter((n) => Number.isInteger(n) && n > 0).join(' ');
    appendFileSync(process.env.GITHUB_OUTPUT, `pr=${decisao.pr}\nfila=${fila}\n`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
