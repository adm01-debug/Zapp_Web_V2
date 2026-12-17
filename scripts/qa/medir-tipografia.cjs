#!/usr/bin/env node
/**
 * Medidor de tipografia — paridade ZAPP Web V2 <-> Promo Gifts V4.
 *
 * Analise estatica: resolve font-size e line-height de cada uso de `text-*`
 * em src/, cruzando com a escala declarada em tailwind.config.ts.
 *
 * Mede line-height alem de font-size de proposito: a troca de um arbitrario
 * (`text-[12px]`, que so define font-size e herda o line-height) por uma classe
 * nomeada (`text-xs`, que define os dois) NAO e neutra. O DoD original do plano
 * so conferia tamanho e deixaria essa mudanca passar despercebida.
 *
 * F8 (24/09/2026, PLANO_AUDITORIA_FONTES_100_ETAPAS, achado A15): as 4
 * checagens abaixo fecham a zona cega que deixou passar os achados A1/A2/
 * A9/A10 sem nenhum guard reprovar — o guard original so lia `text-*` em
 * `src/**\/*.tsx`:
 *   - meia-medida e tamanho cru em CSS puro (src/styles/*.css), nao so JSX
 *   - `fontSize: N` inline em .tsx fora do tema de graficos centralizado
 *   - `font-family: 'Nome'` literal fora de `var(--font-*)`
 *   - peso de font-weight pedido no CSS fora da faixa que o Google Fonts
 *     carrega em index.html (a causa raiz do achado A1)
 * Todas seguem o mesmo padrao ratchet dos outros guards do repo
 * (lint-ratchet.mjs, typecheck-ratchet.mjs): o teto vem do budget
 * versionado, reprova so se a divida SOBE — nao exige zerar tudo de uma vez.
 *
 * Uso:
 *   node scripts/qa/medir-tipografia.cjs                 # relatorio humano
 *   node scripts/qa/medir-tipografia.cjs --json out.json # baseline versionavel
 *   node scripts/qa/medir-tipografia.cjs --check         # modo guard-rail (F6/F8)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.join(ROOT, 'src');
const STYLES = path.join(ROOT, 'src/styles');
const CONFIG = path.join(ROOT, 'tailwind.config.ts');
const INDEX_HTML = path.join(ROOT, 'index.html');

// line-height herdado quando a classe nao declara um (preflight do Tailwind).
const INHERITED_LH_RATIO = 1.5;

// Etapa 21 (PLANO_CONTATOS_100_ETAPAS, achado P1 da auditoria 29/09): a brecha
// era o guard so olhar `text-[Npx]` arbitrario — um token nomeado custom como
// `text-kpi-value` (34px) escapava por definicao. Agora tokens nomeados que
// passam de 1rem TAMBEM contam. A rampa modular (xs..9xl) e a escala
// sancionada do design system e nao conta; o que passa de 16px e nao esta na
// rampa nem na allowlist `allowAbove16` do budget e violacao. Assim o
// `text-page-title` (38px) e o `text-kpi-value` (34px) ficam explicitos como
// excecao nomeada, e criar um `text-huge` de 40px sem excecao reprova o check.
const MODULAR_SCALE = new Set([
  'xs', 'sm', 'base', 'lg', 'xl',
  '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl',
]);

function isNamedAbove16(token, px, allowAbove16) {
  return (
    px != null &&
    px > 16 &&
    !MODULAR_SCALE.has(token) &&
    !(allowAbove16 && allowAbove16.has(token))
  );
}

function parseScale() {
  const src = fs.readFileSync(CONFIG, 'utf8');
  const block = src.match(/fontSize:\s*\{([\s\S]*?)\n      \}/);
  if (!block) throw new Error('bloco fontSize nao encontrado em tailwind.config.ts');
  const scale = {};
  const re = /["']?([a-z0-9-]+)["']?:\s*\[\s*["']([^"']+)["']\s*,\s*\{\s*lineHeight:\s*["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(block[1]))) {
    scale[m[1]] = { fontSize: m[2], lineHeight: m[3] };
  }
  return scale;
}

const toPx = (v) => {
  if (!v) return null;
  if (v.endsWith('rem')) return Number.parseFloat(v) * 16;
  if (v.endsWith('px')) return Number.parseFloat(v);
  const n = Number.parseFloat(v);
  return Number.isNaN(n) ? null : n; // unitless ratio, resolvido depois
};

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['__tests__', '__fixtures__', 'fixtures', 'test', 'tests'].includes(e.name)) continue;
      walk(p, acc);
    } else if (/\.(tsx?|jsx?)$/.test(e.name) && !/\.(?:test|spec|stories)\.[cm]?[jt]sx?$/.test(e.name)) {
      acc.push(p);
    }
  }
  return acc;
}

function walkCss(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkCss(p, acc);
    else if (e.name.endsWith('.css')) acc.push(p);
  }
  return acc;
}

/** src/styles/*.css: mesma regra de meia-medida do JSX (achado A10), mais
 *  font-family literal fora de var(--font-*) (achado A2/A3/A15). */
function scanCss(stylesDir = STYLES) {
  const files = fs.existsSync(stylesDir) ? walkCss(stylesDir) : [];
  const halfStep = [];
  const literalFamily = [];
  const fontSizeRe = /font-size:\s*([0-9.]+)px/g;
  const familyRe = /font-family:\s*(['"])((?:(?!\1).)+)\1/g;
  for (const f of files) {
    const rel = path.relative(ROOT, f);
    const txt = fs.readFileSync(f, 'utf8');
    let m;
    fontSizeRe.lastIndex = 0;
    while ((m = fontSizeRe.exec(txt))) {
      const px = Number.parseFloat(m[1]);
      if (!Number.isInteger(px)) {
        const line = txt.slice(0, m.index).split('\n').length;
        halfStep.push({ where: `${rel}:${line}`, px });
      }
    }
    if (rel.endsWith('tokens.css')) continue; // declara as variaveis --font-*, nao e violacao
    familyRe.lastIndex = 0;
    while ((m = familyRe.exec(txt))) {
      const line = txt.slice(0, m.index).split('\n').length;
      literalFamily.push({ where: `${rel}:${line}`, value: m[2] });
    }
  }
  return { halfStep, literalFamily };
}

/** .tsx: fontSize numerico inline (achado A9), fontFamily literal e
 *  font-family literal em CSS embutido (achado A2/A3/LT-TYPE-02). Um arquivo
 *  migrado para src/lib/chart-theme.ts passa a usar
 *  identificadores (CHART_TICK_FONT_SIZE), nao numeros — some do regex
 *  sozinho, sem precisar checar import. */
function scanTsxInline(srcDir = SRC) {
  const files = walk(srcDir);
  const fontSizeInline = [];
  const literalFamily = [];
  const fontSizeRe = /fontSize:\s*([0-9.]+)\b/g;
  const familyRe = /fontFamily:\s*(['"])((?:(?!\1).)+)\1/g;
  const embeddedFamilyRe = /font-family:\s*([^;\n]+?)\s*;/g;
  for (const f of files) {
    const rel = path.relative(ROOT, f);
    const txt = fs.readFileSync(f, 'utf8');
    let m;
    fontSizeRe.lastIndex = 0;
    while ((m = fontSizeRe.exec(txt))) {
      const line = txt.slice(0, m.index).split('\n').length;
      fontSizeInline.push({ where: `${rel}:${line}`, px: +m[1] });
    }
    familyRe.lastIndex = 0;
    while ((m = familyRe.exec(txt))) {
      const line = txt.slice(0, m.index).split('\n').length;
      literalFamily.push({ where: `${rel}:${line}`, value: m[2] });
    }
    embeddedFamilyRe.lastIndex = 0;
    while ((m = embeddedFamilyRe.exec(txt))) {
      const value = m[1].trim();
      if (value.startsWith('var(')) continue;
      const line = txt.slice(0, m.index).split('\n').length;
      literalFamily.push({ where: `${rel}:${line}`, value });
    }
  }
  return { fontSizeInline, literalFamily };
}

/** Pesos que cada familia carrega, extraidos da URL do Google Fonts em
 *  index.html. wght@min..max (eixo variavel) vira { min, max, exact: null } —
 *  qualquer peso inteiro no intervalo e renderizavel. wght@a;b;c (lista
 *  estatica) vira { min, max, exact: [a,b,c] } — so os pesos listados estao
 *  carregados; um peso intermediario ausente (ex.: 450 numa lista 300..700)
 *  NAO e coberto. Antes o parser colapsava a lista em [min,max] e o scanner
 *  tratava 450 como carregado so por cair dentro do intervalo (LT-TYPE-03). */
function parseLoadedWeights(indexHtmlPath = INDEX_HTML) {
  if (!fs.existsSync(indexHtmlPath)) return {};
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  const urlMatch = html.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"']+/);
  if (!urlMatch) return {};
  const families = {};
  const familyRe = /family=([^&"']+)/g;
  let m;
  while ((m = familyRe.exec(urlMatch[0]))) {
    // Antes o split era literal em ':wght@', que só casa o eixo ÚNICO
    // "wght@...". O Google Fonts v2 também publica combinações de eixo
    // (ex.: "Nome:ital,wght@0,400;1,400" para família com itálico), onde o
    // separador é ":ital,wght@" — sem bater no split antigo, a família toda
    // (nome + eixos + valores) virava a CHAVE do objeto, e a família real
    // (ex.: "Plus Jakarta Sans") silenciosamente desaparecia de `families`,
    // fazendo `scanOrphanWeights` desistir sem avisar ("URL ausente/formato
    // mudou — nao quebra o guard") assim que essa família ganhasse itálico.
    const colon = m[1].indexOf(':');
    const namePart = colon === -1 ? m[1] : m[1].slice(0, colon);
    const name = decodeURIComponent(namePart.replace(/\+/g, ' '));
    const at = colon === -1 ? -1 : m[1].indexOf('@', colon);
    if (colon === -1 || at === -1) { families[name] = { min: 400, max: 400, exact: [400] }; continue; }
    const eixos = m[1].slice(colon + 1, at).split(',');
    const idxWght = eixos.indexOf('wght');
    const spec = m[1].slice(at + 1);
    if (idxWght === -1) { families[name] = { min: 400, max: 400, exact: [400] }; continue; }
    if (eixos.length === 1) {
      const range = spec.match(/^([0-9]+)\.\.([0-9]+)$/);
      if (range) {
        // eixo variavel: qualquer peso inteiro dentro de [min,max] e renderizavel.
        families[name] = { min: +range[1], max: +range[2], exact: null };
        continue;
      }
      // lista estatica: so os pesos EXATAMENTE listados estao carregados.
      const weights = [...new Set(spec.split(';').map(Number).filter((n) => !Number.isNaN(n)))]
        .sort((a, b) => a - b);
      if (weights.length) families[name] = { min: weights[0], max: weights[weights.length - 1], exact: weights };
      continue;
    }
    // multiplos eixos (ex.: "ital,wght"): cada entrada e uma lista separada
    // por virgula alinhada aos eixos; extrai so o valor de wght de cada uma.
    const weights = [...new Set(
      spec.split(';').map((entrada) => Number(entrada.split(',')[idxWght])).filter((n) => !Number.isNaN(n)),
    )].sort((a, b) => a - b);
    if (weights.length) families[name] = { min: weights[0], max: weights[weights.length - 1], exact: weights };
  }
  return families;
}

/** Um peso e renderizavel pela familia carregada? Eixo variavel cobre o
 *  intervalo continuo [min,max]; lista estatica cobre SO os pesos listados —
 *  um intermediario ausente (450 numa lista 300;400;500;600;700) NAO conta. */
function isWeightLoaded(spec, weight) {
  if (!spec) return false;
  if (spec.exact) return spec.exact.includes(weight);
  return weight >= spec.min && weight <= spec.max;
}

/** Achado A1: font-weight pedido no CSS "sans" (base/utilities/tokens —
 *  onde vivem as regras de peso do dark) que a fonte padrao (Plus Jakarta
 *  Sans) nao carrega. E o bug original: 450/550/650 pedidos sem nenhum peso
 *  estatico cobrindo. 900 (font-black) fica fora do eixo publicado da Jakarta
 *  (max 800) por limitacao da propria fonte — vira teto no budget, nao zero,
 *  ver PR que introduziu a faixa variavel. LT-TYPE-03: quando a URL traz uma
 *  LISTA ESTATICA, o scanner so aceita os pesos exatamente listados (antes
 *  colapsava em [min,max] e deixava passar um intermediario ausente). */
function scanOrphanWeights(stylesDir = STYLES, indexHtmlPath = INDEX_HTML) {
  const loaded = parseLoadedWeights(indexHtmlPath);
  const jakarta = loaded['Plus Jakarta Sans'];
  if (!jakarta) return []; // URL ausente/formato mudou — nao quebra o guard por conta disso
  const files = ['base.css', 'utilities.css', 'tokens.css']
    .map((f) => path.join(stylesDir, f))
    .filter((f) => fs.existsSync(f));
  const orphan = [];
  const re = /font-weight:\s*([0-9]{2,3})\b/g;
  for (const f of files) {
    const rel = path.relative(ROOT, f);
    const txt = fs.readFileSync(f, 'utf8');
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(txt))) {
      const w = +m[1];
      if (!isWeightLoaded(jakarta, w)) {
        const line = txt.slice(0, m.index).split('\n').length;
        orphan.push({
          where: `${rel}:${line}`,
          weight: w,
          faixaCarregada: [jakarta.min, jakarta.max],
          pesosCarregados: jakarta.exact,
        });
      }
    }
  }
  return orphan;
}

function main() {
  const scale = parseScale();
  const named = Object.keys(scale);

  // Etapa 21: a lista de excecoes (tokens nomeados que podem passar de 16px)
  // vive no budget, nao no codigo. Sem budget, nenhuma excecao.
  const budgetPath = path.join(ROOT, 'scripts/qa/tipografia-budget.json');
  let budget = null;
  if (fs.existsSync(budgetPath)) {
    try { budget = JSON.parse(fs.readFileSync(budgetPath, 'utf8')); } catch { budget = null; }
  }
  const allowAbove16 = new Set((budget && budget.allowAbove16) || []);
  // so tokens de tamanho; evita text-primary / text-foreground (cores)
  // Escapa TODOS os meta-caracteres de regex do nome do token, nao so o
  // hifen (js/incomplete-sanitization) — hoje named vem de parseScale() sem
  // ".", "(" etc, mas a escala pode ganhar um nome assim no futuro e a regex
  // dinamica sairia incorreta silenciosamente sem este escape completo.
  const namedRe = new RegExp(`\\btext-(${named.map((n) => n.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')).join('|')})\\b`, 'g');
  const arbRe = /\btext-\[([0-9.]+)(px|rem|em)\]/g;

  const files = walk(SRC);
  const usage = { named: {}, arbitrary: {} };
  const byFile = {};
  const violations = { halfStep: [], above16: [], hasExactEquivalent: [], abaixoPiso: [] };
  // Piso de legibilidade (T90): abaixo de 12px so vale a escala nomeada.
  // `text-[Npx]` cru herda o line-height e escapa de qualquer token do tema;
  // a escada so baixa para 11px/10px por classe nomeada, com line-height proprio.
  const MIN_ARBITRARY_PX = 12;

  // px -> classe nomeada equivalente exata
  const pxToNamed = {};
  for (const [k, v] of Object.entries(scale)) {
    const px = toPx(v.fontSize);
    if (px != null && pxToNamed[px] === undefined) pxToNamed[px] = k;
  }

  for (const f of files) {
    const rel = path.relative(ROOT, f);
    const txt = fs.readFileSync(f, 'utf8');
    let m;
    namedRe.lastIndex = 0;
    while ((m = namedRe.exec(txt))) {
      const token = m[1];
      usage.named[token] = (usage.named[token] || 0) + 1;
      (byFile[rel] ||= { named: 0, arbitrary: 0 }).named++;
      // Etapa 21: token nomeado acima de 16px (fora da rampa modular e da
      // allowlist do budget) conta como violacao — fecha a brecha do
      // `text-kpi-value`/`text-page-title`.
      const tokenPx = toPx(scale[token] && scale[token].fontSize);
      if (isNamedAbove16(token, tokenPx, allowAbove16)) {
        const nline = txt.slice(0, m.index).split('\n').length;
        violations.above16.push({ where: `${rel}:${nline}`, px: tokenPx, fonte: `text-${token}` });
      }
    }
    arbRe.lastIndex = 0;
    while ((m = arbRe.exec(txt))) {
      const raw = Number.parseFloat(m[1]);
      const px = m[2] === 'px' ? raw : raw * 16; // rem/em: 1 unidade = 16px (raiz do documento)
      usage.arbitrary[px] = (usage.arbitrary[px] || 0) + 1;
      (byFile[rel] ||= { named: 0, arbitrary: 0 }).arbitrary++;
      const line = txt.slice(0, m.index).split('\n').length;
      const where = `${rel}:${line}`;
      if (!Number.isInteger(px)) violations.halfStep.push({ where, px });
      if (px > 16) violations.above16.push({ where, px });
      if (px < MIN_ARBITRARY_PX) {
        violations.abaixoPiso.push({ where, px, equivalente: pxToNamed[px] ? `text-${pxToNamed[px]}` : null });
      }
      if (pxToNamed[px] !== undefined) {
        violations.hasExactEquivalent.push({ where, px, equivalent: `text-${pxToNamed[px]}` });
      }
    }
  }

  const resolved = {};
  for (const [k, v] of Object.entries(scale)) {
    const fsPx = toPx(v.fontSize);
    const lhRaw = v.lineHeight;
    // line-height sem unidade e razao: resolve multiplicando pelo font-size
    const unitless = !/rem|px|em|%/.test(lhRaw);
    const lhPx = unitless ? +(fsPx * Number.parseFloat(lhRaw)).toFixed(2) : toPx(lhRaw);
    resolved[k] = { fontSizePx: fsPx, lineHeightPx: lhPx, lineHeightDeclarado: lhRaw, usos: usage.named[k] || 0 };
  }
  const arbitraryResolved = {};
  for (const [px, n] of Object.entries(usage.arbitrary)) {
    arbitraryResolved[px] = {
      fontSizePx: +px,
      lineHeightPx: +(px * INHERITED_LH_RATIO).toFixed(2),
      lineHeightOrigem: 'herdado (preflight 1.5)',
      usos: n,
      equivalenteNaEscala: pxToNamed[px] ? `text-${pxToNamed[px]}` : null,
    };
  }

  const totalArb = Object.values(usage.arbitrary).reduce((a, b) => a + b, 0);
  const totalNamed = Object.values(usage.named).reduce((a, b) => a + b, 0);

  // F8 — zona cega fora de text-* em .tsx (achados A1/A2/A9/A10/A15).
  const css = scanCss();
  const tsxInline = scanTsxInline();
  const orphanWeights = scanOrphanWeights();

  const report = {
    geradoEm: new Date().toISOString(),
    commit: process.env.GIT_SHA || null,
    // Etapa 21: excecoes nomeadas que podem passar de 16px. Preservadas no
    // round-trip do --json para a lista nao sumir ao regenerar o budget.
    allowAbove16: [...allowAbove16].sort((a, b) => a.localeCompare(b)),
    escala: resolved,
    arbitrarios: arbitraryResolved,
    totais: {
      usosNomeados: totalNamed,
      usosArbitrarios: totalArb,
      arquivosAnalisados: files.length,
    },
    violacoes: {
      meiaMedida: violations.halfStep.length,
      acima16px: violations.above16.length,
      comEquivalenteExato: violations.hasExactEquivalent.length,
      abaixoPiso: violations.abaixoPiso.length,
      cssMeiaMedida: css.halfStep.length,
      cssFontFamilyLiteral: css.literalFamily.length,
      tsxFontSizeInline: tsxInline.fontSizeInline.length,
      tsxFontFamilyLiteral: tsxInline.literalFamily.length,
      pesoOrfao: orphanWeights.length,
    },
    detalheViolacoes: {
      ...violations,
      cssMeiaMedida: css.halfStep,
      cssFontFamilyLiteral: css.literalFamily,
      tsxFontSizeInline: tsxInline.fontSizeInline,
      tsxFontFamilyLiteral: tsxInline.literalFamily,
      pesoOrfao: orphanWeights,
    },
  };

  const jsonIdx = process.argv.indexOf('--json');
  if (jsonIdx > -1 && process.argv[jsonIdx + 1]) {
    const out = path.resolve(ROOT, process.argv[jsonIdx + 1]);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
    console.log(`baseline gravado: ${path.relative(ROOT, out)}`);
  }

  console.log('=== ESCALA (tailwind.config.ts) ===');
  for (const [k, v] of Object.entries(resolved)) {
    console.log(`  text-${k.padEnd(6)} ${String(v.fontSizePx).padStart(5)}px / lh ${String(v.lineHeightPx).padStart(5)}px   usos: ${v.usos}`);
  }
  console.log('\n=== ARBITRARIOS ===');
  Object.entries(arbitraryResolved)
    .sort((a, b) => b[1].usos - a[1].usos)
    .forEach(([px, v]) => {
      const eq = v.equivalenteNaEscala ? `  -> ${v.equivalenteNaEscala}` : '';
      console.log(`  text-[${px}px]`.padEnd(18) + `usos: ${String(v.usos).padStart(4)}  lh herdado ${v.lineHeightPx}px${eq}`);
    });
  console.log('\n=== VIOLACOES (src/**/*.tsx, text-*) ===');
  console.log(`  meia-medida (N.5px)      : ${report.violacoes.meiaMedida}`);
  console.log(`  arbitrario > 16px        : ${report.violacoes.acima16px}`);
  console.log(`  tem equivalente na escala: ${report.violacoes.comEquivalenteExato}`);
  console.log(`  abaixo do piso de 12px   : ${report.violacoes.abaixoPiso}`);
  console.log('\n=== VIOLACOES (F8 — CSS puro, inline, pesos) ===');
  console.log(`  CSS meia-medida           : ${report.violacoes.cssMeiaMedida}`);
  console.log(`  CSS font-family literal   : ${report.violacoes.cssFontFamilyLiteral}`);
  console.log(`  tsx fontSize inline       : ${report.violacoes.tsxFontSizeInline}`);
  console.log(`  tsx fontFamily literal    : ${report.violacoes.tsxFontFamilyLiteral}`);
  console.log(`  peso orfao (fora do eixo) : ${report.violacoes.pesoOrfao}`);
  console.log(`\n  totais: ${totalNamed} nomeados / ${totalArb} arbitrarios em ${files.length} arquivos`);

  if (process.argv.includes('--check')) {
    if (!budget) {
      console.error('\nERRO: budget ausente. Gere com --json scripts/qa/tipografia-budget.json');
      process.exit(2);
    }
    let failed = false;
    const checked = [
      'meiaMedida', 'acima16px', 'comEquivalenteExato', 'abaixoPiso',
      'cssMeiaMedida', 'cssFontFamilyLiteral',
      'tsxFontSizeInline', 'tsxFontFamilyLiteral',
      'pesoOrfao',
    ];
    for (const k of checked) {
      const atual = report.violacoes[k];
      const teto = budget.violacoes[k];
      const ok = atual <= teto;
      console.log(`  ${ok ? 'OK  ' : 'FALHA'} ${k}: ${atual} (teto ${teto})`);
      if (!ok) failed = true;
    }
    if (failed) { console.error('\nguard-rail de tipografia reprovado: a divida subiu.'); process.exit(1); }
    console.log('\nguard-rail de tipografia aprovado.');
  }
}

module.exports = { parseScale, toPx, walk, walkCss, scanCss, scanTsxInline, parseLoadedWeights, isWeightLoaded, scanOrphanWeights, isNamedAbove16, MODULAR_SCALE, main };

if (require.main === module) main();
