import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { principal, resumoMarkdown, TARGETS, verificarAlvo } from '../vercel/verify-release-targets.mjs';

const pausado = async () => new Response('The deployment is currently unavailable\n\nDEPLOYMENT_PAUSED', {
  status: 503,
  headers: { 'content-type': 'text/plain', 'x-vercel-error': 'DEPLOYMENT_PAUSED' },
});

test('alvo V2 aponta para o endereco em uso, nao para o projeto antigo', () => {
  assert.equal(TARGETS.v2.url, 'https://app.zappweb.app.br');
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
  const r = await verificarAlvo({ target: 'dominio', fetchImpl: semDns });
  assert.equal(r.ok, false);
  assert.match(r.error, /ENOTFOUND/u);
});

const semDns = (code = 'ENOTFOUND') => async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code } }); };
const conferirV3 = (extra) => verificarAlvo({ target: 'v3', attempts: 3, sleepImpl: async () => {}, ...extra });

test('V3 fora do DNS e retirada de proposito, e nao reprova', async () => {
  const r = await conferirV3({ fetchImpl: semDns() });
  assert.equal(r.retirado, true);
  assert.equal(r.attempts, 1);
  assert.match(resumoMarkdown(r), /RETIRADO — retirado de propósito em 16\/12\/2026/u);
  assert.doesNotMatch(resumoMarkdown(r), /FALHOU|Resultado: OK/u);
});

test('V3 que ja voltou e some de novo do DNS e queda', async () => {
  const r = await conferirV3({ fetchImpl: semDns(), jaVoltou: true });
  assert.equal(r.retirado, undefined);
  assert.match(resumoMarkdown(r), /FALHOU — .*ENOTFOUND/u);
});

test('endereco que existe e nao responde, ou DNS que nao atendeu, continua sendo falha', async () => {
  for (const code of ['ECONNREFUSED', 'ETIMEDOUT', 'EAI_AGAIN']) {
    assert.equal((await conferirV3({ fetchImpl: semDns(code) })).retirado, undefined, code);
  }
  const r = await conferirV3({ fetchImpl: async () => new Response('x', { status: 500 }) });
  assert.match(resumoMarkdown(r), /FALHOU/u);
});

test('a retirada vale so para a V3: V2 fora do DNS reprova', async () => {
  const r = await verificarAlvo({ target: 'v2', fetchImpl: semDns() });
  assert.equal(r.retirado, undefined);
  assert.match(resumoMarkdown(r), /FALHOU/u);
});

test('principal: retirada sai 0 e nao marca que voltou; com a marca, sai 1', async () => {
  const original = globalThis.fetch;
  const log = console.log;
  const pasta = mkdtempSync(join(tmpdir(), 'v3-'));
  const saida = join(pasta, 'out');
  globalThis.fetch = semDns();
  console.log = () => {};
  try {
    assert.equal(await principal(['--target=v3', '--ja-voltou='], { GITHUB_OUTPUT: saida }), 0);
    assert.throws(() => readFileSync(saida, 'utf8'), /ENOENT/u);
    assert.equal(await principal(['--target=v3', '--ja-voltou=true'], { GITHUB_OUTPUT: saida }), 1);
  } finally {
    globalThis.fetch = original;
    console.log = log;
    rmSync(pasta, { recursive: true, force: true });
  }
});
