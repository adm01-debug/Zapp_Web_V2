#!/usr/bin/env node
// E48: verifica que todo .test.ts (supabase/functions/) e .test.sh (scripts/db-audit/)
// tem correspondente registrado em ci.yml / db-guard.yml.
// E49: quando ci.yml usa $(git ls-files 'supabase/functions/**/*.test.ts'), a
// comparação individual de .test.ts é desnecessária (o glob cobre todos).
// E50: ai-block03-vocabulary-contract, talkx-settings-rls e
// user-settings-sound-integrity-contract movidos da ALLOWLIST para db-guard.yml.
// R2-INF-013: o inventário só olhava .test.ts e .test.sh — as suites Node de scripts/
// (.test.mjs, .unit.mjs, .integration.mjs) eram invisíveis. Quatro suites já existiam fora
// dos globos de CI e ninguém notava; uma suite nova nascia sem passo nenhum e este
// verificador continuava dizendo OK. Agora todo caminho/globo de suite Node citado em um
// bloco `run:` de QUALQUER workflow conta como coberto (linha comentada dentro do bloco não
// conta: passo desligado por comentário não executa), e o que não aparece em nenhum bloco
// `run:` precisa estar na ALLOWLIST_NODE com justificativa.

import { readFileSync, readdirSync, statSync } from 'fs';
import { spawnSync } from 'child_process';
import { join, posix as pathPosix } from 'path';
import { resolverExecutavel } from '../lib/seguranca-processo.mjs';
import { fileURLToPath } from 'url';

const root = join(fileURLToPath(import.meta.url), '../../..');

export const RAIZ = root;

function read(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

function listarArquivosNoDisco(relDir) {
  const base = join(root, relDir);
  const out = [];
  function visitar(abs, rel) {
    for (const nome of readdirSync(abs).sort()) {
      const filhoAbs = join(abs, nome);
      const filhoRel = rel ? `${rel}/${nome}` : nome;
      const st = statSync(filhoAbs);
      if (st.isDirectory()) visitar(filhoAbs, filhoRel);
      else if (st.isFile()) out.push(filhoRel);
    }
  }
  visitar(base, relDir);
  return out;
}

function gitLsFilesOuDisco(relDir) {
  try {
    const resultado = spawnSync(resolverExecutavel('git'), ['ls-files', relDir], { cwd: root, encoding: 'utf8' });
    if (typeof resultado.stdout === 'string') {
      // Inclui arquivos ainda não adicionados ao índice. Sem a união com o disco, o
      // preflight local dizia OK e o mesmo commit falhava apenas no checkout limpo do CI.
      return [...new Set([
        ...resultado.stdout.split('\n').filter(Boolean),
        ...listarArquivosNoDisco(relDir),
      ])].sort();
    }
  } catch {
    // O CI também executa este arquivo via `deno test` sem --allow-sys/--allow-run.
    // Nesse modo o shim Node de Deno não deixa `fs.access(X_OK)`/child_process
    // observar o git; o checkout do runner é limpo, então a varredura do disco é
    // equivalente para este inventário.
  }
  return listarArquivosNoDisco(relDir);
}

// Testes conhecidos ainda fora do CI; remover linha quando a etapa correspondente mergear.
// Todos os testes shell de db-audit são executados no DB Guard; não há exceções.
// As quatro exceções históricas foram promovidas ao DB Guard offline; novas suítes
// Node sem bloco `run:` devem falhar no inventário em vez de entrar nesta lista.
export const ALLOWLIST_NODE = new Set();

// Harnesses shell de db-audit sem passo em db-guard.yml. A promoção é uma linha de
// `run:` no workflow — decisão do dono do workflow, não desta PR.
export const ALLOWLIST_SHELL = new Set([
  // R3-SEC (autenticado sem papel): 27 politicas de SELECT de configuracao deixam de ser
  // USING(true); prova que sem papel nao le, com papel le, anon nao le, e o Rollback restaura.
  'scripts/db-audit/authenticated-sem-papel-nao-le.test.sh',
]);

// ── 1. .test.ts: disco vs ci.yml ───────────────────────────────────────────────

const testTsOnDisk = gitLsFilesOuDisco('supabase/functions')
  .filter(f => f.endsWith('.test.ts'));

const ciYaml = read('.github/workflows/ci.yml');

// E49: se ci.yml usa o glob, todos os .test.ts são cobertos automaticamente.
const CI_TS_GLOB = "supabase/functions/**/*.test.ts";
const ciUsesGlob = ciYaml.includes(CI_TS_GLOB);

// ── 2. .test.sh: disco vs db-guard.yml ────────────────────────────────────────

const testShOnDisk = gitLsFilesOuDisco('scripts/db-audit')
  .filter(f => f.endsWith('.test.sh'));

const dbGuardYaml = read('.github/workflows/db-guard.yml');
const testShInGuard = new Set(
  [...dbGuardYaml.matchAll(/\bscripts\/db-audit\/\S+\.test\.sh\b/g)].map(m => m[0])
);

// ── 3. Suites Node: disco vs passos de workflow ───────────────────────────────
// O caminho da suite conta como coberto quando aparece dentro de um bloco `run:` de algum
// workflow — exatamente onde o runner a executa (com `node --test` ou direto com `node`).
// Citação em comentário, nome de etapa ou `env:` NÃO conta: é o que separa registro de execução.

const SUFIXO_SUITE_NODE = /\.(?:test|unit|integration)\.mjs$/;
const CAMINHO_SUITE_NODE = /scripts\/[A-Za-z0-9_./*-]+\.(?:test|unit|integration)\.mjs/g;

/** Caminhos e globos de suites Node citados nos blocos `run:` de um workflow. */
export function padroesNodeDeWorkflow(yaml) {
  const linhas = String(yaml).split('\n');
  const padroes = new Set();
  for (let i = 0; i < linhas.length; i += 1) {
    const abertura = /^(\s*)run:\s*(.*)$/.exec(linhas[i]);
    if (!abertura) continue;
    const recuo = abertura[1].length;
    const bloco = [abertura[2]];
    for (let j = i + 1; j < linhas.length; j += 1) {
      const linha = linhas[j];
      if (linha.trim() === '') continue; // linha vazia não fecha o bloco
      if (linha.length - linha.trimStart().length <= recuo) break;
      if (linha.trimStart().startsWith('#')) continue; // passo comentado não executa nada
      bloco.push(linha);
    }
    for (const padrao of bloco.join('\n').match(CAMINHO_SUITE_NODE) ?? []) padroes.add(padrao);
  }
  return [...padroes].sort();
}

/** Casa um caminho com um glob simples: `*` não atravessa `/`, `**` atravessa. */
export function casaPadrao(arquivo, padrao) {
  if (!padrao.includes('*')) return arquivo === padrao;
  const expressao = padrao
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*');
  return new RegExp(`^${expressao}$`).test(arquivo);
}

/** Suites Node sem nenhum bloco `run:` que as execute (fora da ALLOWLIST_NODE). */
export function orfaosNode(suites, padroes, allowlist = ALLOWLIST_NODE) {
  return suites.filter(f => !padroes.some(p => casaPadrao(f, p)) && !allowlist.has(f));
}

/**
 * Suites alcançadas por imports estáticos de uma suite já coberta pelo workflow.
 * O fechamento transitivo permite agregadores em scripts/ci sem transformar a
 * ALLOWLIST_NODE em atalho: import dinâmico, comentário ou caminho inexistente não conta.
 */
export function suitesCobertasPorImport(suites, padroes, ler = read) {
  const existentes = new Set(suites);
  const cobertas = new Set(suites.filter(f => padroes.some(p => casaPadrao(f, p))));
  const pendentes = [...cobertas];
  const importEstatico = /(?:^|\n)\s*import\s+(?:[^'"\n]*?\s+from\s+)?['"]([^'"]+)['"]/g;

  while (pendentes.length > 0) {
    const agregador = pendentes.pop();
    const fonte = ler(agregador);
    for (const [, especificador] of fonte.matchAll(importEstatico)) {
      if (!especificador.startsWith('.')) continue;
      const importada = pathPosix.normalize(
        pathPosix.join(pathPosix.dirname(agregador), especificador),
      );
      if (!existentes.has(importada) || cobertas.has(importada)) continue;
      cobertas.add(importada);
      pendentes.push(importada);
    }
  }

  return cobertas;
}

/** Suites Node versionadas em scripts/, do disco. */
export function suitesNodeNoDisco() {
  return gitLsFilesOuDisco('scripts')
    .filter(f => SUFIXO_SUITE_NODE.test(f));
}

/** Todo caminho/globo de suite Node declarado nos blocos `run:` dos workflows do repositório. */
export function padroesNodeDosWorkflows() {
  const dir = join(root, '.github/workflows');
  return readdirSync(dir)
    .filter(f => /\.ya?ml$/.test(f))
    .flatMap(f => padroesNodeDeWorkflow(readFileSync(join(dir, f), 'utf8')));
}

export function suitesNodeOrfas() {
  const suites = suitesNodeNoDisco();
  const padroes = padroesNodeDosWorkflows();
  const cobertas = suitesCobertasPorImport(suites, padroes);
  return orfaosNode(suites, padroes, new Set([...ALLOWLIST_NODE, ...cobertas]));
}

// ── 4. Detectar órfãos ────────────────────────────────────────────────────────

/**
 * Roda o inventário inteiro e devolve a lista de órfãos (`[]` = tudo coberto).
 * O teste importa esta função; o CI roda o arquivo direto (ver `principal`).
 */
export function orfaosDoInventario() {
  const orphans = [];

  if (!ciUsesGlob) {
    // Sem glob: comparação individual de .test.ts contra a lista em ci.yml.
    const testTsInCi = new Set(
      [...ciYaml.matchAll(/\bsupabase\/functions\/\S+\.test\.ts\b/g)].map(m => m[0])
    );
    for (const f of testTsOnDisk) {
      if (!testTsInCi.has(f)) {
        orphans.push({ file: f, yaml: 'ci.yml' });
      }
    }
  }

  for (const f of testShOnDisk) {
    if (!testShInGuard.has(f) && !ALLOWLIST_SHELL.has(f)) {
      orphans.push({ file: f, yaml: 'db-guard.yml' });
    }
  }

  for (const f of suitesNodeOrfas()) {
    orphans.push({ file: f, yaml: 'nenhum bloco run: de workflow' });
  }

  return orphans;
}

// ── 5. Reportar ───────────────────────────────────────────────────────────────

function principal() {
  const orphans = orfaosDoInventario();

  if (orphans.length === 0) {
    const nodeMsg = `${suitesNodeNoDisco().length} suite(s) Node cobertas por bloco run: (${ALLOWLIST_NODE.size} na allowlist)`;
    if (ciUsesGlob) {
      console.log(`check-test-inventory: OK — ci.yml usa glob (${CI_TS_GLOB}); ${nodeMsg}; .test.sh verificados individualmente`);
    } else {
      console.log(`check-test-inventory: OK — todos os testes têm correspondente no CI YAML; ${nodeMsg}`);
    }
    return 0;
  }

  console.error('check-test-inventory: FALHOU — testes no disco sem correspondente no CI YAML:');
  for (const { file, yaml } of orphans) {
    console.error(`  ${file}  (não encontrado em ${yaml})`);
  }
  console.error(`\nTotal: ${orphans.length} teste(s) órfão(s).`);
  console.error('Adicione o teste shell ao db-guard.yml ou justifique suites Node na ALLOWLIST_NODE.');
  return 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(principal());
}
