#!/usr/bin/env node
// Freio de atualização em massa: adia a bateria pesada de PRs que só receberam a `main`.
//
// Medido em 23-24/12/2026 (Zapp, Fast, Gifts e Finance): 716 de 1.276 baterias de PR em 24 h
// eram commits "Merge branch 'main'", em rajadas de até 165 por hora, para 41 merges. Com
// `strict=true` só a PR que vai entrar precisa estar em dia; as outras refazem tudo à toa.
//
// Regra:
//   1. Só olha runs de pull_request dos workflows em WORKFLOWS, e só os que ainda NÃO começaram.
//   2. Push com código novo, run reexecutado (run_attempt > 1) e atualização feita pela fila
//      serial (github-actions[bot]) nunca são cancelados.
//   3. Entre as atualizações, no máximo VAGAS PRs por vez. As demais são adiadas.
//   4. Abrindo vaga, reexecuta a próxima PR adiada que continua em dia com a main.
//
// Por que não cria verde falso: usa force-cancel, que não executa job `if: always()`. O check
// obrigatório fica "cancelled" ou ausente, e a branch protection segura o merge. Um cancelamento
// comum deixaria o gate agregador rodar.

import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TENTATIVAS_MAX = 4;
const NAO_COMECOU = new Set(['queued', 'pending', 'waiting', 'requested']);

export function ehAtualizacao(mensagem) {
  return /^Merge (remote-tracking )?branch '(origin\/)?main'/.test(String(mensagem ?? ''));
}

export function ehProtegido(run) {
  return (run.run_attempt ?? 1) > 1
    || run.actor?.login === 'github-actions[bot]'
    || run.triggering_actor?.login === 'github-actions[bot]';
}

function porSha(runs) {
  const grupos = new Map();
  for (const run of runs) {
    if (run.event !== 'pull_request' || !ehAtualizacao(run.head_commit?.message)) continue;
    if (!grupos.has(run.head_sha)) grupos.set(run.head_sha, []);
    grupos.get(run.head_sha).push(run);
  }
  return grupos;
}

// Quem pediu auto-merge primeiro na lista; depois, a PR mais antiga.
export function ordenar(a, b) {
  return Number(b.pr.auto_merge != null) - Number(a.pr.auto_merge != null) || a.pr.number - b.pr.number;
}

/**
 * @param ativos     runs dos workflows vigiados que não terminaram
 * @param cancelados runs recentes desses workflows com conclusion "cancelled"
 * @param prs        PRs abertas (number, head.sha, draft, auto_merge)
 */
export function planejar({ ativos, cancelados, prs, vagas }) {
  const prDoSha = new Map(prs.map((pr) => [pr.head.sha, pr]));
  const cancelar = [];
  const fila = [];
  let ocupadas = 0;

  const grupos = porSha(ativos);
  for (const [sha, runs] of grupos) {
    const pr = prDoSha.get(sha);
    const comecou = runs.some((r) => !NAO_COMECOU.has(r.status));
    if (runs.some(ehProtegido) || comecou) {
      ocupadas += 1;
    } else if (!pr) {
      cancelar.push(...runs); // a PR fechou ou já tem commit mais novo
    } else {
      fila.push({ sha, pr, runs });
    }
  }

  fila.sort(ordenar);
  const livres = Math.max(0, vagas - ocupadas);
  const mantidas = fila.slice(0, livres);
  for (const grupo of fila.slice(livres)) cancelar.push(...grupo.runs);

  const sobra = livres - mantidas.length;
  const retomar = sobra <= 0 ? [] : [...porSha(cancelados)]
    .map(([sha, runs]) => ({ sha, runs, pr: prDoSha.get(sha) }))
    .filter(({ sha, runs, pr }) => pr && !pr.draft && pr.auto_merge != null && !grupos.has(sha)
      && runs.every((r) => (r.run_attempt ?? 1) < TENTATIVAS_MAX))
    .sort(ordenar);

  return { cancelar, mantidas, ocupadas, sobra: Math.max(0, sobra), retomar };
}

function cliente({ repo, token, api }) {
  return async (metodo, caminho) => {
    const r = await fetch(`${api}/repos/${repo}/${caminho}`, {
      method: metodo,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
      },
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) throw Object.assign(new Error(`${metodo} ${caminho}: HTTP ${r.status}`), { status: r.status });
    return r.status === 204 ? null : r.json().catch(() => null);
  };
}

async function paginar(pedir, caminho, campo, paginas = 10) {
  const saida = [];
  for (let p = 1; p <= paginas; p += 1) {
    const corpo = await pedir('GET', `${caminho}&per_page=100&page=${p}`);
    const itens = campo ? corpo[campo] : corpo;
    saida.push(...itens);
    if (itens.length < 100) break;
  }
  return saida;
}

export async function executar({ pedir, workflows, vagas, aplicar, log }) {
  const ativos = [];
  const cancelados = [];
  for (const wf of workflows) {
    const base = `actions/workflows/${wf}/runs?event=pull_request&status=`;
    for (const status of ['queued', 'pending', 'waiting', 'requested', 'in_progress']) {
      ativos.push(...await paginar(pedir, base + status, 'workflow_runs'));
    }
    cancelados.push(...await paginar(pedir, `${base}cancelled`, 'workflow_runs', 3));
  }
  // As PRs são lidas DEPOIS dos runs: um push no meio do caminho aparece como head novo.
  const prs = await paginar(pedir, 'pulls?state=open&base=main', null);
  const plano = planejar({ ativos, cancelados, prs, vagas });

  let adiados = 0;
  for (const run of plano.cancelar) {
    if (aplicar) {
      // O run pode ter começado depois da listagem: confere antes de cancelar.
      const agora = await pedir('GET', `actions/runs/${run.id}`);
      if (!NAO_COMECOU.has(agora.status) || ehProtegido(agora)) continue;
      try {
        await pedir('POST', `actions/runs/${run.id}/force-cancel`);
      } catch (e) {
        if (e.status !== 409) throw e; // 409 = terminou ou começou a terminar nesse meio-tempo
        continue;
      }
    }
    adiados += 1;
  }

  const retomadas = [];
  for (const { sha, runs, pr } of plano.retomar) {
    if (retomadas.length >= plano.sobra) break;
    const { behind_by: atras } = await pedir('GET', `compare/main...${sha}?per_page=1`);
    if (atras > 0) continue; // atrás da main não entra: espera a próxima atualização
    if (aplicar) for (const run of runs) await pedir('POST', `actions/runs/${run.id}/rerun`);
    retomadas.push(pr.number);
  }

  log(`${aplicar ? '' : '[simulação] '}Atualizações rodando: ${plano.ocupadas}. Mantidas na fila: ${plano.mantidas.map((g) => `#${g.pr.number}`).join(', ') || 'nenhuma'}.`);
  log(`Runs adiados: ${adiados}. Retomadas: ${retomadas.map((n) => `#${n}`).join(', ') || 'nenhuma'}.`);
  return { adiados, retomadas };
}

async function main() {
  const { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token, GITHUB_STEP_SUMMARY: resumo } = process.env;
  const workflows = String(process.env.WORKFLOWS ?? '').split(/[\s,]+/).filter(Boolean);
  const vagas = Number(process.env.VAGAS);
  if (!repo || !token || workflows.length === 0 || !Number.isInteger(vagas) || vagas < 1) {
    console.error('Defina GITHUB_REPOSITORY, GITHUB_TOKEN, WORKFLOWS e VAGAS (inteiro >= 1).');
    process.exit(2);
  }
  const log = (linha) => {
    console.log(linha);
    if (resumo) appendFileSync(resumo, `- ${linha}\n`);
  };
  const pedir = cliente({ repo, token, api: process.env.GITHUB_API_URL ?? 'https://api.github.com' });
  await executar({ pedir, workflows, vagas, aplicar: process.env.SIMULAR !== 'true', log });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
