#!/usr/bin/env node
// Ratchet E-08: falha o CI se a contagem de `any` explicito em src/ subir acima
// do baseline. NoImplicitAny ja tem gate proprio (implicit-any-ratchet.mjs);
// este aqui cobre o `any` escrito a mao (`: any`, `as any`, `<any>`, `any[]`).
//
// Mesmo contrato de operacao do ratchet irmao: ausencia da arvore de origem,
// baseline ilegivel ou varredura que nao le nenhum arquivo sao falha explicita
// (exit 2), nunca "zero ocorrencias". Um falso zero faz o gate anunciar sucesso
// sem ter medido nada.
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = join(__dirname, "..", "..");
// Baseline mora ao lado do script; quando o root e outro (fixture de teste), o
// caminho acompanha o root para que o gate leia o teto daquela arvore.
const BASELINE_RELATIVO = join("scripts", "ci", "explicit-any-baseline.json");

// Testes nao entram na divida: mock pode precisar de `any` para imitar uma API
// externa. Tambem ficam de fora os tipos gerados do Supabase e os artefatos.
const SKIP_PATH = /(?:^|\/)(?:__tests__|__mocks__|coverage|dist|node_modules|\.tmp|test|mocks)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/u;
const SOURCE_FILE = /\.[cm]?[jt]sx?$/u;
// Comentarios sao removidos antes de contar: `// usa any aqui` nao e divida.
const COMMENT = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/gu;
const EXPLICIT_ANY = /(?:\bas\s+any\b|:\s*any\b|<any>|any\[\])/gu;

export function stripComments(source) {
  return String(source ?? "").replace(COMMENT, " ");
}

export function countExplicitAny(source) {
  return (stripComments(source).match(EXPLICIT_ANY) ?? []).length;
}

function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_PATH.test(`${full}/`)) continue;
      walk(full, out);
      continue;
    }
    if (!SOURCE_FILE.test(entry.name)) continue;
    if (SKIP_PATH.test(full)) continue;
    out.push(full);
  }
  return out;
}

export function scan({ root = DEFAULT_ROOT, sourceDir = "src" } = {}) {
  const absolute = join(root, sourceDir);
  let info;
  try {
    info = statSync(absolute);
  } catch {
    throw new Error(`diretorio de origem ausente: ${absolute}`);
  }
  if (!info.isDirectory()) throw new Error(`nao e diretorio: ${absolute}`);

  const files = walk(absolute, []);
  if (files.length === 0) {
    throw new Error(`nenhum arquivo fonte encontrado em ${absolute} (varredura vazia nao e aprovacao)`);
  }

  const occurrences = [];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const matches = stripComments(source).match(EXPLICIT_ANY);
    if (!matches) continue;
    for (let i = 0; i < matches.length; i += 1) occurrences.push(relative(root, file));
  }
  return { count: occurrences.length, files: [...new Set(occurrences)].sort(), scanned: files.length };
}

export function runRatchet({ root = DEFAULT_ROOT, baselinePath = join(root, BASELINE_RELATIVO), sourceDir = "src" } = {}) {
  try {
    const { baseline } = JSON.parse(readFileSync(baselinePath, "utf8"));
    if (!Number.isInteger(baseline) || baseline < 0) {
      throw new Error(`baseline invalido em ${baselinePath}: ${JSON.stringify(baseline)}`);
    }

    const { count, files, scanned } = scan({ root, sourceDir });
    console.log(`explicit-any: ${count} ocorrencias em ${files.length} arquivo(s) (baseline: ${baseline}, ${scanned} arquivos varridos)`);

    if (count > baseline) {
      console.error(`\nERROR: ${count - baseline} novo(s) any explicito(s).`);
      for (const file of files.slice(0, 40)) console.error(`  ${file}`);
      console.error("Troque por tipo real ou atualize scripts/ci/explicit-any-baseline.json com justificativa.");
      return 1;
    }

    if (count < baseline) {
      console.log(`\nOtimo: ${baseline - count} ocorrencia(s) eliminada(s).`);
      console.log(`Rode com --update-baseline para apertar o ratchet em ${count}.`);
    }

    return 0;
  } catch (error) {
    console.error(`ERRO no ratchet de any explicito: ${error.message}`);
    return 2;
  }
}

export function updateBaseline({ root = DEFAULT_ROOT, baselinePath = join(root, BASELINE_RELATIVO), sourceDir = "src" } = {}) {
  const { count, files } = scan({ root, sourceDir });
  writeFileSync(baselinePath, `${JSON.stringify({ baseline: count, arquivosComAny: files.length }, null, 2)}\n`);
  console.log(`baseline atualizado: ${count} ocorrencia(s) em ${files.length} arquivo(s)`);
  return 0;
}

export function main(argv = process.argv.slice(2)) {
  if (argv.includes("--update-baseline")) return updateBaseline();
  return runRatchet();
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main();
}