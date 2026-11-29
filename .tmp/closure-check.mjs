// 1) confirma o fecho estatico a partir de src/main.tsx
// 2) diz quais arquivos do fecho importam cada alvo, e se o alvo esta no fecho
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const exts = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '/index.ts', '/index.tsx', '/index.js'];
const resolveLocal = (spec, fromFile) => {
  let base;
  if (spec.startsWith('@/')) base = path.join(root, 'src', spec.slice(2));
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(fromFile), spec);
  else return null;
  for (const e of exts) {
    const p = base + e;
    if (existsSync(p) && statSync(p).isFile()) return p;
  }
  return null;
};
const re = /(?:^|\n)\s*(?:import|export)[^;'"]*?from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g;

const seen = new Set();
const edges = [];
const queue = [path.join(root, 'src/main.tsx')];
while (queue.length) {
  const file = queue.pop();
  if (seen.has(file)) continue;
  seen.add(file);
  if (!/\.(m?[jt]sx?)$/.test(file)) continue;
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(re)) {
    const spec = m[1] ?? m[2];
    if (!spec) continue;
    const local = resolveLocal(spec, file);
    if (local) { edges.push([file, local, spec]); if (!seen.has(local)) queue.push(local); }
  }
}
const rel = (p) => path.relative(root, p);
console.log('arquivos no fecho estatico:', seen.size);
const alvos = process.argv.slice(2);
for (const alvo of alvos) {
  const abs = path.join(root, alvo);
  const dentro = seen.has(abs) ? 'SIM' : 'NAO';
  const pais = edges.filter(([, t]) => t === abs).map(([f, , spec]) => `${rel(f)} (${spec})`);
  console.log(`\n${alvo}\n  no fecho estatico: ${dentro}\n  importado por: ${pais.length ? pais.join(', ') : '(ninguem no fecho)'}`);
}
