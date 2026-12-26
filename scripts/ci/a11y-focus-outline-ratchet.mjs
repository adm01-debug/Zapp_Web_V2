#!/usr/bin/env node
// Guard de outline de foco (ratchet): elemento interativo nativo que apaga o
// outline (`focus:outline-none` / `focus-visible:outline-none`) precisa mostrar
// outro sinal de foco no mesmo elemento — um ring de foco
// (`focus-visible:ring-<n>` / `focus:ring-<n>`, com n >= 1) ou um outline
// proprio que nao seja `none`.
//
// Sem isso o teclado fica sem referencia visual: o item que faltava nos cards
// L6-L30 (views sem w-full, header sticky, guard de outline).
//
// Excecoes vivem em `a11y-focus-outline-baseline.json` com o motivo escrito.
// Cada excecao e por arquivo: se o arquivo deixar de violar, a excecao vira
// erro ("stale") para o baseline so encolher.
//
// Uso: node scripts/ci/a11y-focus-outline-ratchet.mjs [--root <dir>]

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_BASELINE = path.join(__dirname, "a11y-focus-outline-baseline.json");
const DEFAULT_ROOT = path.join(__dirname, "..", "..");

const INTERATIVOS = new Set(["input", "textarea", "select", "button"]);
const ABERTURA = /<(input|textarea|select|button|a)\b/gu;
const APAGA_OUTLINE = /(?:^|[\s"'`{])(?:focus:|focus-visible:)?outline-none(?=$|[\s"'`}])/u;
const MOSTRA_FOCO = /focus(?:-visible)?:ring-(?:\[[^\]]+\]|[1-9]\d*)/u;
const OUTLINE_PROPRIO = /focus(?:-visible)?:outline-(?!none\b)[\w-]+/u;

export function normalizarEol(valor) {
  return String(valor ?? "").replace(/\r\n?/gu, "\n");
}

export function normalizarEspacos(valor) {
  return String(valor ?? "").replace(/\s+/gu, " ").trim();
}

// Le a tag de abertura a partir de content[start] ("<") ate o ">" que fecha a
// tag, respeitando strings e chaves ({a > b}). -1 se nunca fechar.
export function lerFimDaTag(content, start) {
  let i = start + 1;
  let chaves = 0;
  let aspas = null;
  while (i < content.length) {
    const c = content[i];
    if (aspas) {
      if (c === aspas && content[i - 1] !== "\\") aspas = null;
    } else if (c === '"' || c === "'" || c === "`") {
      aspas = c;
    } else if (c === "{") {
      chaves++;
    } else if (c === "}") {
      chaves--;
    } else if (c === ">" && chaves === 0) {
      return i;
    }
    i++;
  }
  return -1;
}

export function elementoApagaOutline(tag, nome) {
  if (nome === "a" && !/\bhref\s*=/u.test(tag)) return false;
  if (!APAGA_OUTLINE.test(tag)) return false;
  if (MOSTRA_FOCO.test(tag)) return false;
  if (OUTLINE_PROPRIO.test(tag)) return false;
  return true;
}

export function detectarViolacoes(content, relPath) {
  const texto = normalizarEol(content);
  const violacoes = [];
  ABERTURA.lastIndex = 0;
  let m;
  while ((m = ABERTURA.exec(texto)) !== null) {
    const nome = m[1];
    if (!INTERATIVOS.has(nome) && nome !== "a") continue;
    const fim = lerFimDaTag(texto, m.index);
    if (fim === -1) continue;
    const tag = texto.slice(m.index, fim + 1);
    if (!elementoApagaOutline(tag, nome)) continue;
    violacoes.push({
      file: relPath,
      line: texto.slice(0, m.index).split("\n").length,
      type: "interactive-outline-suppressed-without-focus-ring",
      snippet: normalizarEspacos(tag),
    });
  }
  return violacoes;
}

function listarArquivos(dir, saida = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "__tests__" || e.name === "node_modules") continue;
      listarArquivos(p, saida);
    } else if (/\.(tsx|jsx)$/u.test(e.name) && !/\.(test|spec)\./u.test(e.name)) {
      saida.push(p);
    }
  }
  return saida;
}

export function scanAll(root) {
  const src = path.join(root, "src");
  if (!existsSync(src)) return [];
  const violacoes = [];
  for (const arquivo of listarArquivos(src).sort()) {
    const rel = path.relative(root, arquivo).split(path.sep).join("/");
    try {
      violacoes.push(...detectarViolacoes(readFileSync(arquivo, "utf8"), rel));
    } catch {
      // arquivo ilegivel nao derruba a varredura
    }
  }
  return violacoes;
}

export function runRatchet({ root = DEFAULT_ROOT, baselinePath = DEFAULT_BASELINE } = {}) {
  root = path.resolve(root);
  baselinePath = path.resolve(root, baselinePath);
  const violacoes = scanAll(root);
  const porArquivo = new Map();
  for (const v of violacoes) {
    if (!porArquivo.has(v.file)) porArquivo.set(v.file, []);
    porArquivo.get(v.file).push(v);
  }

  const baseline = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, "utf8")) : { excecoes: [] };
  const excecoes = new Map((baseline.excecoes ?? []).map((e) => [e.arquivo, e.motivo]));
  let falhou = false;

  for (const [arquivo, lista] of porArquivo) {
    if (excecoes.has(arquivo)) continue;
    falhou = true;
    for (const v of lista) {
      console.error(`ERROR: ${v.file}:${v.line} ${v.type}: ${v.snippet}`);
    }
  }
  for (const arquivo of excecoes.keys()) {
    if (porArquivo.has(arquivo)) continue;
    falhou = true;
    console.error(`ERROR: excecao stale em ${baselinePath}: ${arquivo} nao viola mais — remova a excecao.`);
  }

  console.log(`a11y focus-outline: ${violacoes.length} violacao(oes) em ${porArquivo.size} arquivo(s) (excecoes: ${excecoes.size})`);
  if (falhou) {
    console.error("Apague o outline so junto com um ring de foco visivel, ou registre a excecao com motivo.");
    return 1;
  }
  return 0;
}

const executadoComoCLI = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (executadoComoCLI) {
  const idx = process.argv.indexOf("--root");
  const root = idx >= 0 ? process.argv[idx + 1] : DEFAULT_ROOT;
  process.exitCode = runRatchet({ root, baselinePath: idx >= 0 ? path.join(root, "scripts/ci/a11y-focus-outline-baseline.json") : DEFAULT_BASELINE });
}