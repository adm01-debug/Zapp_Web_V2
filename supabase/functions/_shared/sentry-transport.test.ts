/**
 * Transporte Sentry das edges (sl031/sl037/sl056).
 *
 * O que estes testes protegem — e que um teste de "feliz" não pegaria:
 *   1. sem DSN nada sai pela rede (fail-closed);
 *   2. DSN malformada não vira requisição para host arbitrário;
 *   3. o corpo enviado é um envelope válido e o texto sai REDIGIDO;
 *   4. erro de rede/timeout devolve `false` em vez de lançar.
 */
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  BREADCRUMBS_CATALOGO,
  criarBreadcrumb,
  enviarEventoSentry,
  parseDsn,
  releaseTag,
} from './sentry-transport.ts';

const DSN = 'https://abc123@o123456.ingest.sentry.io/42';

function fetchFalso(ok = true) {
  const chamadas: Array<{ url: string; init: RequestInit }> = [];
  const impl = ((url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    return Promise.resolve(new Response(null, { status: ok ? 200 : 500 }));
  }) as unknown as typeof fetch;
  return { impl, chamadas };
}

Deno.test('parseDsn aceita o formato canônico e monta a URL de envelope', () => {
  const dsn = parseDsn(DSN);
  assertEquals(dsn?.envelopeUrl, 'https://o123456.ingest.sentry.io/api/42/envelope');
  assertEquals(dsn?.chavePublica, 'abc123');
});

Deno.test('parseDsn recusa DSN inválida (sem chave, http, lixo)', () => {
  assertEquals(parseDsn(undefined), null);
  assertEquals(parseDsn(''), null);
  assertEquals(parseDsn('https://o123456.ingest.sentry.io/42'), null);
  assertEquals(parseDsn('http://abc123@o123456.ingest.sentry.io/42'), null);
  assertEquals(parseDsn('nao-e-dsn'), null);
});

Deno.test('sem SENTRY_DSN nenhuma requisição sai (fail-closed)', async () => {
  const { impl, chamadas } = fetchFalso();
  const r = await enviarEventoSentry(
    { level: 'error', message: 'boom' },
    { fetchImpl: impl, env: {} },
  );
  assertEquals(r, false);
  assertEquals(chamadas.length, 0);
});

Deno.test('com DSN envia envelope válido e redige segredo', async () => {
  const { impl, chamadas } = fetchFalso();
  const r = await enviarEventoSentry(
    {
      level: 'error',
      message: 'falhou com Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
      tags: { source: 'edge' },
      requestId: 'req-12345678',
    },
    { fetchImpl: impl, env: { SENTRY_DSN: DSN, SENTRY_RELEASE: 'rel-9' } },
  );
  assertEquals(r, true);
  assertEquals(chamadas.length, 1);
  assertEquals(chamadas[0].url, 'https://o123456.ingest.sentry.io/api/42/envelope');

  const corpo = String(chamadas[0].init.body);
  const linhas = corpo.trim().split('\n');
  assertEquals(linhas.length, 3, 'envelope = cabeçalho + item + payload');
  assertEquals(JSON.parse(linhas[0]).dsn, DSN);
  assertEquals(JSON.parse(linhas[1]).type, 'event');

  const evento = JSON.parse(linhas[2]);
  assertEquals(evento.level, 'error');
  assertEquals(evento.release, 'rel-9');
  assertEquals(evento.tags.request_id, 'req-12345678');
  assertEquals(corpo.includes('eyJhbGciOiJIUzI1NiJ9'), false, 'token não pode vazar');
});

Deno.test('resposta 5xx do Sentry é false, não exceção', async () => {
  const { impl } = fetchFalso(false);
  const r = await enviarEventoSentry(
    { level: 'warning', message: 'aviso' },
    { fetchImpl: impl, env: { SENTRY_DSN: DSN } },
  );
  assertEquals(r, false);
});

Deno.test('erro de rede é false, não exceção', async () => {
  const impl = (() => Promise.reject(new Error('dns down'))) as unknown as typeof fetch;
  const r = await enviarEventoSentry(
    { level: 'error', message: 'x' },
    { fetchImpl: impl, env: { SENTRY_DSN: DSN } },
  );
  assertEquals(r, false);
});

Deno.test('releaseTag prefere SENTRY_RELEASE e cai no DENO_DEPLOYMENT_ID', () => {
  assertEquals(releaseTag({ SENTRY_RELEASE: 'v2', DENO_DEPLOYMENT_ID: 'dep' }), 'v2');
  assertEquals(releaseTag({ DENO_DEPLOYMENT_ID: 'dep' }), 'dep');
  assertEquals(releaseTag({}), 'unknown');
});

Deno.test('breadcrumb fora do catálogo é descartado', () => {
  assertEquals(criarBreadcrumb('qualquer_coisa'), null);
  const ok = criarBreadcrumb('ai_call', { modelo: 'gpt', tokens: 10 });
  assertEquals(ok?.chave, 'ai_call');
  assertEquals(Object.keys(BREADCRUMBS_CATALOGO).includes('evolution_send'), true);
});