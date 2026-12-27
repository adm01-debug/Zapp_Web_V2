import assert from 'node:assert/strict';
import test from 'node:test';

import { principal, resumoMarkdown, TARGETS, verificarAlvo } from '../vercel/verify-release-targets.mjs';

const pausado = async () => new Response('The deployment is currently unavailable\n\nDEPLOYMENT_PAUSED', {
  status: 503,
  headers: { 'content-type': 'text/plain', 'x-vercel-error': 'DEPLOYMENT_PAUSED' },
});

test('alvo V2 aponta para o projeto que publica a main, nao para o antigo', () => {
  assert.equal(TARGETS.v2.url, 'https://zapp-web-v2-rosy.vercel.app');
});

test('site pausado na Vercel e um resultado proprio, sem repetir tentativas', async () => {
  let chamadas = 0;
  const r = await verificarAlvo({
    target: 'v2', expectedSha: 'a'.repeat(40), attempts: 30, intervalMs: 10_000,
    fetchImpl: async () => { chamadas += 1; return pausado(); },
    sleepImpl: async () => { throw new Error('nao deveria esperar'); },
  });
  assert.equal(r.ok, false);
  assert.equal(r.pausado, true);
  assert.equal(chamadas, 1);
  assert.match(resumoMarkdown(r), /PAUSADO/u);
  assert.doesNotMatch(resumoMarkdown(r), /FALHOU|Resultado: OK/u);
});

test('pausado nao reprova a execucao, e avisa', async () => {
  const original = globalThis.fetch;
  const log = console.log;
  const saida = [];
  globalThis.fetch = pausado;
  console.log = (linha) => saida.push(String(linha));
  try {
    assert.equal(await principal(['--target=v2'], {}), 0);
  } finally {
    globalThis.fetch = original;
    console.log = log;
  }
  assert.ok(saida.some((l) => l.startsWith('::warning')), 'pausa precisa aparecer como aviso');
});

test('503 sem o codigo de pausa continua reprovando', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('erro', { status: 503, headers: { 'x-vercel-error': 'FUNCTION_INVOCATION_FAILED' } });
  try {
    assert.equal(await principal(['--target=v2'], {}), 1);
  } finally {
    globalThis.fetch = original;
  }
});

test('texto DEPLOYMENT_PAUSED no corpo, sem o cabecalho da Vercel, nao vale como pausa', async () => {
  const r = await verificarAlvo({ target: 'v2', fetchImpl: async () => new Response('DEPLOYMENT_PAUSED', { status: 503 }) });
  assert.equal(r.pausado, undefined);
  assert.match(r.error, /HTTP 503/u);
});

test('dominio sem DNS diz o motivo em vez de so "fetch failed", e reprova', async () => {
  const semDns = async () => { throw new TypeError('fetch failed', { cause: Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }) }); };
  const r = await verificarAlvo({ target: 'v3', fetchImpl: semDns });
  assert.equal(r.ok, false);
  assert.match(r.error, /ENOTFOUND/u);
});
