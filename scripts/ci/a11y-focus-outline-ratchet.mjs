#!/usr/bin/env node
// L11: guard de outline — elemento interativo com `outline-none` e sem nenhum
// indicador de foco (`focus-visible:` / `focus:`) na mesma classe remove o foco
// visivel do teclado. Baseline e ratchet, como o a11y-button-name.
//
// Fora do escopo: `src/components/ui/**` (shadcn, camada de primitivos), os testes e
// `src/vendor/**` (copia congelada de terceiro: `scripts/ci/promo-tarefas-vendor.unit.mjs`
// proibe edicao local, entao a correcao de foco do vendor tem de ir pelo upstream).
//
// Usage: node scripts/ci/a11y-focus-outline-ratchet.mjs [--update-baseline]

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listSourceFiles, readTagEnd } from "./a11y-button-name-ratchet.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_BASELINE = path.join(__dirname, "a11y-focus-outline-baseline.json");
const DEFAULT_ROOT = path.join(__dirname, "..", "..");

const INTERACTIVE_TAG = /^(?:button|input|textarea|select|a|summary)$|Button$/u;
const OUTLINE_KILLER = /\boutline-(?:none|0)\b/u;
const FOCUS_VISIBLE = /(?:focus-visible:|focus:)/u;

export function normalizeEol(value) {
  return String(value ?? "").replace(/\r\n?/gu, "\n");
}

export function normalizeWhitespace(value) {
  return String(value ?? "").replace(/\s+/gu, " ").trim();
}

/** Arquivos fora do escopo do guard. */
export function isOutOfScope(relPath) {
  if (relPath.startsWith("src/components/ui/")) return true;
  if (relPath.startsWith("src/vendor/")) return true;
  if (relPath.includes("__tests__/")) return true;
  return !/\.(?:tsx|jsx)$/u.test(relPath);
}

/** Tags interativas do arquivo com outline removido e sem foco visivel. */
export function detectFocusOutlineViolations(content, relPath) {
  const violations = [];
  const openRegex = /<([A-Za-z][A-Za-z0-9._-]*)\b/gu;
  let match;
  while ((match = openRegex.exec(content)) !== null) {
    const tagName = match[1];
    if (!INTERACTIVE_TAG.test(tagName)) continue;
    const tagEnd = readTagEnd(content, match.index);
    if (tagEnd === -1) continue;
    const tag = content.slice(match.index, tagEnd + 1);
    if (!OUTLINE_KILLER.test(tag)) continue;

    // O indicador de foco vale para o elemento inteiro: `cn("outline-none", "focus-visible:ring-1")`
    // combina as classes, entao a presenca no conjunto isenta o tag.
    if (FOCUS_VISIBLE.test(tag)) continue;
    const infratores = (tag.match(/"[^"]*"|`[^`]*`|'[^']*'/gu) ?? []).filter((lit) => OUTLINE_KILLER.test(lit));
    if (infratores.length === 0) continue;

    violations.push({
      file: relPath,
      line: content.slice(0, match.index).split("\n").length,
      type: "outline-none-sem-foco-visivel",
      snippet: normalizeWhitespace(infratores[0]).slice(0, 120),
    });
  }
  return violations;
}

export function scanFile(filePath, root) {
  const relPath = path.relative(root, filePath).split(path.sep).join("/");
  if (isOutOfScope(relPath)) return [];
  return detectFocusOutlineViolations(normalizeEol(readFileSync(filePath, "utf8")), relPath);
}

export function scanAll(root) {
  const all = [];
  for (const file of listSourceFiles(root)) {
    try {
      all.push(...scanFile(file, root));
    } catch {
      // arquivo ilegivel nao derruba o guard
    }
  }
  return all;
}

export function runRatchet({ root = DEFAULT_ROOT, baselinePath = DEFAULT_BASELINE, updateBaseline = false } = {}) {
  try {
    root = path.resolve(root);
    baselinePath = path.isAbsolute(baselinePath) ? baselinePath : path.resolve(root, baselinePath);
    const violations = scanAll(root);
    const count = violations.length;

    if (updateBaseline) {
      const baseline = { baseline: count, generatedAt: new Date().toISOString(), schemaVersion: 1 };
      writeFileSync(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`, "utf8");
      console.log(`Baseline atualizado: ${count} violacao(oes) em ${baselinePath}`);
      return 0;
    }

    let baseline = 0;
    if (existsSync(baselinePath)) {
      baseline = JSON.parse(readFileSync(baselinePath, "utf8")).baseline ?? 0;
    }

    console.log(`a11y focus-outline violations: ${count} (baseline: ${baseline})`);

    if (count > baseline) {
      console.error(`\nERROR: ${count - baseline} novo(s) elemento(s) sem foco visivel.`);
      for (const v of violations) console.error(`  ${v.file}:${v.line} ${v.type}: ${v.snippet}`);
      console.error("Use focus-visible: ou devolva o outline.");
      return 1;
    }
    if (count < baseline) console.log(`\nGreat: ${baseline - count} violacao(oes) eliminada(s).`);
    return 0;
  } catch (error) {
    console.error(`ERRO no a11y-focus-outline ratchet: ${error.message}`);
    return 2;
  }
}

export function main() {
  const argv = process.argv.slice(2);
  let root = DEFAULT_ROOT;
  let baselinePath = DEFAULT_BASELINE;
  let updateBaseline = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--update-baseline") updateBaseline = true;
    else if (arg === "--root" || arg === "--baseline") {
      const value = argv[i + 1];
      if (!value) throw new Error(`Valor ausente para ${arg}.`);
      if (arg === "--root") root = value;
      else baselinePath = value;
      i += 1;
    } else if (arg === "--help") {
      console.log("Uso:\n  node scripts/ci/a11y-focus-outline-ratchet.mjs\n  node scripts/ci/a11y-focus-outline-ratchet.mjs --update-baseline\n  node scripts/ci/a11y-focus-outline-ratchet.mjs --root <dir> --baseline <path>");
      return 0;
    } else throw new Error(`Argumento desconhecido: ${arg}`);
  }
  return runRatchet({ root, baselinePath, updateBaseline });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  process.exit(main());
}