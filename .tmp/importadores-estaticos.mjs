#!/usr/bin/env node
// SL-103A — fecho ESTÁTICO a partir de src/main.tsx (import() dinâmico ignorado):
// quais arquivos de src/ entram no pacote inicial pelo caminho de import normal.
// Serve para listar quem ainda puxa o runtime de animação por JS para o first paint.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { execSync } from 'node:child_process';

const RAIZ = process.cwd();
const ENTRADA = 'src/main.tsx';
// Com --head a classificação usa o conteúdo de HEAD: prova o estado ANTES do cartão.
const DO_HEAD = process.argv.includes('--head');
function ler(caminhoAbsoluto) {
  if (!DO_HEAD) return readFileSync(caminhoAbsoluto, 'utf8');
  const rel = relative(RAIZ, caminhoAbsoluto);
  try {
    return execSync(`git show HEAD:${rel}`, { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return readFileSync(caminhoAbsoluto, 'utf8');
  }
}

const RE_IMPORT = /(?:^|\n)\s*(?:import|export)\s[^;\n]*?from\s+['"]([^'"]+)['"]/g;
const RE_IMPORT_SEM_FROM = /(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g;

function resolver(spec, de) {
  if (spec.startsWith('@/')) return resolve(RAIZ, 'src', spec.slice(2));
  if (spec.startsWith('.')) return resolve(dirname(de), spec);
  return null;
}

function extensoes(base) {
  const tentativas = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, resolve(base, 'index.ts'), resolve(base, 'index.tsx')];
  return tentativas.find((c) => existsSync(c) && statSync(c).isFile());
}

const visitados = new Set();
const fila = [resolve(RAIZ, ENTRADA)];

while (fila.length) {
  const arquivo = fila.pop();
  if (visitados.has(arquivo)) continue;
  visitados.add(arquivo);
  const fonte = ler(arquivo);
  const specs = [];
  for (const re of [RE_IMPORT, RE_IMPORT_SEM_FROM]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(fonte))) specs.push(m[1]);
  }
  for (const spec of specs) {
    const base = resolver(spec, arquivo);
    if (!base) continue; // pacote de node_modules: não segue
    const alvo = extensoes(base);
    if (alvo) fila.push(alvo);
  }
}

const doSrc = [...visitados]
  .filter((f) => f.startsWith(resolve(RAIZ, 'src')))
  .map((f) => relative(RAIZ, f))
  .sort();

console.log(`Fecho estático de ${ENTRADA}: ${doSrc.length} arquivos de src/ no pacote inicial.\n`);
const valor = [];
const tipo = [];
for (const f of doSrc) {
  const fonte = ler(resolve(RAIZ, f));
  if (/(?:^|\n)\s*import\s+type\s[^;\n]*?from\s+['"]framer-motion['"]/.test(fonte)) tipo.push(f);
  else if (/from\s+['"]framer-motion['"]/.test(fonte)) valor.push(f);
}
console.log(`Importadores ESTÁTICOS do runtime de animação ainda no caminho inicial: ${valor.length}`);
for (const f of valor) console.log(`  ${f}`);
console.log(`\nSó tipo (import type, 0 byte de runtime): ${tipo.length}`);
for (const f of tipo) console.log(`  ${f}`);
