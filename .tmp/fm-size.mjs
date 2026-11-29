// Estima quantos KB (gzip) do chunk vendor-ui vem do framer-motion, usando o
// sourcemap do proprio dist (sources + sourcesContent). gzip nao e aditivo, mas
// escala com o tamanho raw: aplicamos a razao gzip/raw do chunk.
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = 'dist/assets';
const ui = readdirSync(dist).find((f) => f.startsWith('vendor-ui') && f.endsWith('.js'));
const js = readFileSync(`${dist}/${ui}`);
const map = JSON.parse(readFileSync(`${dist}/${ui}.map`, 'utf8'));
const rawKB = js.length / 1024;
const gzKB = gzipSync(js, { level: 9 }).length / 1024;

const ALVOS = ['framer-motion', 'motion-dom', 'motion-utils'];
let alvoRaw = 0;
let totalRaw = 0;
const por = {};
map.sources.forEach((src, i) => {
  const len = (map.sourcesContent?.[i] ?? '').length;
  totalRaw += len;
  const hit = ALVOS.find((a) => src.includes(`node_modules/${a}/`) || src.includes(`node_modules\\${a}\\`));
  if (hit) {
    alvoRaw += len;
    por[hit] = (por[hit] ?? 0) + len;
  }
});

console.log(`chunk ${ui}: ${rawKB.toFixed(1)} KB raw -> ${gzKB.toFixed(1)} KB gzip (razao ${(gzKB / rawKB).toFixed(3)})`);
console.log(`fontes no map: ${map.sources.length}; raw somado: ${(totalRaw / 1024).toFixed(1)} KB`);
for (const [k, v] of Object.entries(por)) console.log(`  ${k}: ${(v / 1024).toFixed(1)} KB raw`);
console.log(`alvo (framer-motion+motion-dom+motion-utils): ${(alvoRaw / 1024).toFixed(1)} KB raw ~ ${((alvoRaw / 1024) * (gzKB / rawKB)).toFixed(1)} KB gzip estimado`);
const amostra = map.sources.filter((s) => ALVOS.some((a) => s.includes(a))).slice(0, 5);
console.log('amostra de fontes alvo:', amostra.join('\n  '));
