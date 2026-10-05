// LT-LAYOUT-03 (item 138 / n-03 / P017:28) — Teste de regressão de largura.
//
// Defeito provado na auditoria: o script `scripts/ui-audit/width-regression.mjs`
// só comparava `document.documentElement.scrollWidth` com `window.innerWidth`
// (overflow) a 1280x800. Ele NÃO comparava `main.clientWidth - content.clientWidth`
// a 1920x1080. Conteúdo estreito o suficiente para deixar uma faixa morta no
// `main` passava sem preencher, porque não havia overflow.
//
// A prova vive no predicado puro `avaliarLargura` (o que o script usa no
// navegador). A contraprova mostra que o predicado antigo (só overflow) aprova
// exatamente o caso de faixa morta que passa a ser reprovado.
//
// O aceite do plano (etapa 28): falha se `main.clientWidth - content.clientWidth > 1`.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  avaliarLargura,
  TOLERANCIA_PX,
} from '../ui-audit/width-check.mjs';

const SCRIPT = new URL('../ui-audit/width-regression.mjs', import.meta.url);

// Predicado ANTIGO, preservado aqui só como contraprova do defeito: ele só
// olhava overflow e por isso aprovava uma faixa morta sem overflow.
function aprovavaAntes({ docScrollWidth, innerWidth }) {
  return docScrollWidth <= innerWidth;
}

test('contraprova do defeito: predicado antigo aprovava faixa morta (só overflow)', () => {
  const medicao = {
    innerWidth: 1920,
    docScrollWidth: 1920, // sem overflow
    mainWidth: 1600,
    contentWidth: 900, // conteúdo 700px mais estreito que o main
  };
  // O defeito: aprovava apesar de não preencher o main.
  assert.equal(aprovavaAntes(medicao), true);
});

test('detecta faixa morta: main.clientWidth - content.clientWidth > 1', () => {
  const r = avaliarLargura({
    innerWidth: 1920,
    docScrollWidth: 1920,
    mainWidth: 1600,
    contentWidth: 900,
  });
  assert.equal(r.ok, false);
  assert.equal(r.faixaMorta, true);
  assert.equal(r.overflow, false);
  assert.equal(r.diferenca, 700);
});

test('main ocupado (conteúdo preenche) passa', () => {
  const r = avaliarLargura({
    innerWidth: 1920,
    docScrollWidth: 1920,
    mainWidth: 1600,
    contentWidth: 1600,
  });
  assert.equal(r.ok, true);
  assert.equal(r.faixaMorta, false);
});

test('tolerância é exatamente 1px: diferença 1 passa, 2 reprova', () => {
  const base = { innerWidth: 1920, docScrollWidth: 1920, mainWidth: 1600 };
  assert.equal(TOLERANCIA_PX, 1);
  assert.equal(avaliarLargura({ ...base, contentWidth: 1599 }).ok, true);
  assert.equal(avaliarLargura({ ...base, contentWidth: 1598 }).ok, false);
  assert.equal(avaliarLargura({ ...base, contentWidth: 1598 }).diferenca, 2);
});

test('overflow continua sendo detectado (regressão preservada)', () => {
  const r = avaliarLargura({
    innerWidth: 1280,
    docScrollWidth: 1300,
    mainWidth: 1280,
    contentWidth: 1280,
  });
  assert.equal(r.ok, false);
  assert.equal(r.overflow, true);
});

test('main ausente não inventa faixa morta nem quebra', () => {
  const r = avaliarLargura({
    innerWidth: 1920,
    docScrollWidth: 1920,
    mainWidth: null,
    contentWidth: null,
  });
  assert.equal(r.faixaMorta, false);
  assert.equal(r.ok, true);
});

test('pina o script: usa o predicado e mede também a 1920x1080', async () => {
  const src = await readFile(SCRIPT, 'utf8');
  // usa o predicado corrigido (não a comparação solta de scrollWidth)
  assert.match(src, /avaliarLargura/);
  // mede o viewport pedido pelo plano (etapa 28)
  assert.match(src, /1920/);
  assert.match(src, /1080/);
  // mede a ocupação do main, não só overflow
  assert.match(src, /mainWidth/);
  assert.match(src, /contentWidth/);
});
