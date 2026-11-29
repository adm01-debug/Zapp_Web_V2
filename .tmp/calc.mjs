import fs from 'node:fs';
const base = process.cwd();
const ler = (p) => fs.readFileSync(base + '/' + p, 'utf8');

function variaveis(css, cabecalho) {
  const idx = css.indexOf(cabecalho);
  if (idx === -1) return {};
  const abre = css.indexOf('{', idx);
  let prof = 1, i = abre + 1;
  while (prof > 0 && i < css.length) { if (css[i] === '{') prof++; else if (css[i] === '}') prof--; i++; }
  const vars = {};
  const re = /--([a-z0-9-]+):\s*([^;]+);/g;
  let m;
  while ((m = re.exec(css.slice(abre + 1, i - 1)))) vars[m[1]] = m[2].trim().replace(/\s+/g, ' ');
  return vars;
}
const tokens = ler('src/styles/tokens.css');
const acess = ler('src/styles/accessibility.css');
const claro = variaveis(tokens, ':root {');
const escuro = { ...claro, ...variaveis(tokens, '.dark {') };
const temas = {
  claro,
  escuro,
  'claro+ac': { ...claro, ...variaveis(acess, '.high-contrast {') },
  'escuro+ac': { ...escuro, ...variaveis(acess, '.dark.high-contrast {') },
};
function parseHsl(s) {
  const m = s.match(/(-?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%(?:\s*\/\s*([\d.]+))?/);
  return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), m[4] !== undefined ? parseFloat(m[4]) : 1];
}
function hslToRgb(h, s, l) {
  s /= 100; l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
function lum([r, g, b]) { const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
const raz = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
function tok(vars, cor, alfaFixo) {
  const [h, s, l, a] = parseHsl(vars[cor.replace(/^--/, '')]);
  return [hslToRgb(h, s, l), alfaFixo ?? a];
}
// cor com alfa composta sobre base (base opaca)
function composta(vars, cor, alfa, base) {
  const [rgb] = tok(vars, cor);
  const [br, bg, bb] = tok(vars, base)[0];
  const a = alfa ?? tok(vars, cor)[1];
  return [rgb[0] * a + br * (1 - a), rgb[1] * a + bg * (1 - a), rgb[2] * a + bb * (1 - a)];
}
// contraste texto solido sobre fundo (base pode ser token)
const ct = (vars, texto, fundo) => raz(tok(vars, texto)[0], tok(vars, fundo)[0]);
// texto com alfa /N sobre fundo token
function ctAlfa(vars, texto, n, fundo) {
  const b = tok(vars, fundo)[0];
  const [rgb] = tok(vars, texto);
  return raz(compostaALFA(rgb, n, b), b);
}
function compostaALFA(rgb, a, b) { return [rgb[0] * a + b[0] * (1 - a), rgb[1] * a + b[1] * (1 - a), rgb[2] * a + b[2] * (1 - a)]; }

const pares = [
  ['valor text-foreground / card', (v) => ct(v, '--foreground', '--card'), 4.5],
  ['label text-muted-foreground / card', (v) => ct(v, '--muted-foreground', '--card'), 4.5],
  ['subtitulo muted /80 / card', (v) => ctAlfa(v, '--muted-foreground', 0.8, '--card'), 4.5],
  ['subtitulo destructive (remap destructive-text) / card', (v) => ct(v, '--destructive-text', '--card'), 4.5],
  ['subtitulo destructive-text sobre tinta destructive/15 / card', (v) => {
    const b = compostaALFA(hslToRgb(...parseHsl(v['destructive'])), 0.15, tok(v, '--card')[0]);
    return raz(tok(v, '--destructive-text')[0], b);
  }, 4.5],
  ['icone kpi blue-fg sobre tinta blue/0.13 / card', (v) => {
    const b = compostaALFA(hslToRgb(...parseHsl(v['kpi-tile-blue'])), 0.13, tok(v, '--card')[0]);
    return raz(tok(v, 'kpi-tile-blue-fg')[0], b);
  }, 3],
  ['icone kpi green-fg sobre tinta green', (v) => {
    const b = compostaALFA(hslToRgb(...parseHsl(v['kpi-tile-green'])), 0.13, tok(v, '--card')[0]);
    return raz(tok(v, 'kpi-tile-green-fg')[0], b);
  }, 3],
  ['icone kpi yellow-fg sobre tinta yellow', (v) => {
    const b = compostaALFA(hslToRgb(...parseHsl(v['kpi-tile-yellow'])), 0.13, tok(v, '--card')[0]);
    return raz(tok(v, 'kpi-tile-yellow-fg')[0], b);
  }, 3],
  ['icone muted-foreground sobre bg-muted', (v) => ct(v, '--muted-foreground', '--muted'), 3],
];

for (const [tema, v] of Object.entries(temas)) {
  console.log('== ' + tema);
  for (const [nome, f, min] of pares) {
    let r;
    try { r = f(v); } catch (e) { console.log('  ' + nome + ' -> ERRO ' + e.message); continue; }
    console.log('  ' + (r >= min ? 'OK ' : 'XX ') + r.toFixed(2) + ' (min ' + min + ')  ' + nome);
  }
}
