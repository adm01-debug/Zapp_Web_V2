// Walk the STATIC import closure from src/main.tsx and report which files
// statically import 'framer-motion' (dynamic import() is ignored).
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const exts = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '/index.ts', '/index.tsx', '/index.js'];

function resolveLocal(spec, fromFile) {
  let base;
  if (spec.startsWith('@/')) base = path.join(root, 'src', spec.slice(2));
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(fromFile), spec);
  else return null; // bare specifier -> node_modules
  for (const e of exts) {
    const p = base + e;
    if (existsSync(p) && statSync(p).isFile()) return p;
  }
  return null;
}

// static import forms: import x from '...'; import '...'; export ... from '...';
const staticImportRe = /(?:^|\n)\s*(?:import|export)[^;'"]*?from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g;

const seen = new Set();
const fmtFiles = new Set();
const bareHits = new Map(); // bare specifier -> Set(files)
const queue = [path.join(root, 'src/main.tsx')];

while (queue.length) {
  const file = queue.pop();
  if (seen.has(file)) continue;
  seen.add(file);
  if (!/\.(m?[jt]sx?)$/.test(file)) continue;
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(staticImportRe)) {
    const spec = m[1] ?? m[2];
    if (!spec) continue;
    const local = resolveLocal(spec, file);
    if (local) { if (!seen.has(local)) queue.push(local); continue; }
    if (!spec.startsWith('.') && !spec.startsWith('@/') && !spec.startsWith('node:')) {
      const bare = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      if (bare === 'framer-motion') {
        if (!bareHits.has(bare)) bareHits.set(bare, new Set());
        bareHits.get(bare).add(path.relative(root, file));
      }
    }
  }
}

console.log('arquivos locais no grafo estatico:', seen.size);
console.log('importadores ESTATICOS de framer-motion:', [...(bareHits.get('framer-motion') ?? [])].sort().join('\n'));
