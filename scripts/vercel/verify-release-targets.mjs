#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const SHA = /^[0-9a-f]{40}$/u;
const ASSET = /^assets\/[A-Za-z0-9._/-]+$/u;
const ARGUMENTOS = new Set(['target', 'expected-sha', 'attempts', 'interval-ms', 'ja-voltou']);

export const TARGETS = Object.freeze({
  v2: Object.freeze({
    label: 'V2 · alias Vercel',
    url: 'https://app.zappweb.app.br',
    frame: 'DENY',
    robots: 'noindex, nofollow',
  }),
  v3: Object.freeze({
    label: 'V3 · domínio principal',
    url: 'https://zappweb.app.br',
    frame: 'SAMEORIGIN',
    robots: null,
    // O dono tirou o endereco do DNS de proposito; os enderecos se decidem depois do
    // desenvolvimento. Enquanto ele nao existir no DNS, o resultado e RETIRADO, nao falha.
    // Quando voltar a responder, a conferencia vale de novo (ver `jaVoltou`).
    retirada: Object.freeze({ em: '16/12/2026' }),
  }),
  // Virada de producao: o dominio principal servindo o build do V2. Ligado pela
  // variable ZAPP_PROD_TARGET=v2 do repositorio; nunca roda junto com o alvo v3.
  dominio: Object.freeze({
    label: 'V2 - dominio principal',
    url: 'https://zappweb.app.br',
        frame: 'DENY',
        robots: 'noindex, nofollow',
  }),
});

function inteiro(name, value, { min, max }) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} deve ser inteiro entre ${min} e ${max}`);
  }
  return parsed;
}

export function parseArgs(argv) {
  const args = {};
  for (const item of argv) {
    const match = /^--([a-z-]+)=(.*)$/u.exec(item);
    if (!match) throw new Error(`argumento inválido: ${item}`);
    if (!ARGUMENTOS.has(match[1])) throw new Error(`argumento desconhecido: --${match[1]}`);
    if (Object.hasOwn(args, match[1])) throw new Error(`argumento repetido: --${match[1]}`);
    args[match[1]] = match[2];
  }
  const target = args.target;
  if (!Object.hasOwn(TARGETS, target)) throw new Error('--target deve ser v2, v3 ou dominio');
  // Flag omitida (sem --expected-sha=) e flag passada vazia (--expected-sha=, ex.:
  // GITHUB_SHA falhou ao expandir) nao sao a mesma coisa: a segunda e erro de uso,
  // nao "nao verificar o deploy" silenciosamente.
  if (Object.hasOwn(args, 'expected-sha') && args['expected-sha'] === '') {
    throw new Error('--expected-sha não pode ser vazio');
  }
  const expectedSha = args['expected-sha'] || null;
  if (expectedSha && !SHA.test(expectedSha)) throw new Error('--expected-sha deve ser um SHA completo');
  if (target === 'v3' && expectedSha) throw new Error('--expected-sha pertence somente ao alvo v2');
  return {
    target,
    expectedSha,
    ...(args['ja-voltou'] === 'true' ? { jaVoltou: true } : {}),
    attempts: inteiro('--attempts', args.attempts ?? '1', { min: 1, max: 60 }),
    intervalMs: inteiro('--interval-ms', args['interval-ms'] ?? '0', { min: 0, max: 60_000 }),
  };
}

// Run atrasado na fila (push antigo ou agendado): o alias já pode estar num commit
// mais novo da main. Isso não é divergência quando o SHA esperado é ancestral do
// publicado. Falha fechada: qualquer erro de git conta como "não é ancestral".
export function gitEhAncestral(ancestral, descendente) {
  try {
    execFileSync('git', ['fetch', '--quiet', '--no-tags', '--filter=tree:0', 'origin', 'main'], { stdio: 'ignore', timeout: 60_000 });
    execFileSync('git', ['merge-base', '--is-ancestor', ancestral, descendente], { stdio: 'ignore', timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}

function assetSeguro(value, field) {
  if (typeof value !== 'string' || !ASSET.test(value) || value.includes('..')) {
    throw new Error(`${field} inválido`);
  }
  return value;
}

export function validarVersao(target, body, { expectedSha = null, now = Date.now() } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('version.json inválido');
  if (target === 'v2' || target === 'dominio') {
    if (!SHA.test(body.buildId ?? '')) throw new Error('V2 buildId inválido');
    if (expectedSha && body.buildId !== expectedSha) {
      throw new Error(`V2 ainda em ${body.buildId.slice(0, 12)}; esperado ${expectedSha.slice(0, 12)}`);
    }
    return { release: body.buildId, entry: null, entryCss: null, builtAt: null };
  }
  if (target !== 'v3') throw new Error(`alvo desconhecido: ${target}`);
  if (!SHA.test(body.gitSha ?? '') || !SHA.test(body.releaseId ?? '')) {
    throw new Error('V3 gitSha/releaseId inválido');
  }
  if (body.gitSha !== body.releaseId) throw new Error('V3 gitSha e releaseId divergem');
  if (typeof body.builtAt !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/u.test(body.builtAt)) {
    throw new Error('V3 builtAt sem fuso válido');
  }
  const builtAt = Date.parse(body.builtAt);
  if (!Number.isFinite(builtAt) || builtAt > now + 5 * 60_000) throw new Error('V3 builtAt inválido ou futuro');
  return {
    release: body.releaseId,
    entry: assetSeguro(body.entry, 'V3 entry'),
    entryCss: assetSeguro(body.entryCss, 'V3 entryCss'),
    builtAt: body.builtAt,
  };
}

function exigirHeader(headers, name, expected) {
  const value = headers.get(name) ?? '';
  if (!value.toLowerCase().includes(expected.toLowerCase())) {
    throw new Error(`header ${name} inválido`);
  }
}

const REQUEST_TIMEOUT_MS = 15_000;

// A Vercel responde 503 com este cabeçalho quando o projeto está pausado (decisão de
// economia, não publicação quebrada). Só o cabeçalho vale: corpo ou 503 comum reprovam.
class SitePausado extends Error {}
// So a inexistencia do nome no DNS conta como retirada: nome que resolve e nao responde, ou DNS
// que nao atendeu (EAI_AGAIN), continua sendo falha.
const semRegistroNoDns = (cause) => cause?.cause?.code === 'ENOTFOUND';

const pausadoNaVercel = (res) => res?.status === 503 && res.headers.get('x-vercel-error') === 'DEPLOYMENT_PAUSED';

async function resposta(fetchImpl, url, kind, requestTimeoutMs, consume) {
  // AbortSignal.timeout() usa timer unref'd; usar AbortController+setTimeout (ref'd)
  // garante que o temporizador mantenha o event loop vivo até disparar.
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new DOMException('The operation timed out', 'TimeoutError')),
    requestTimeoutMs,
  );
  let res;
  try {
    res = await fetchImpl(url, {
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
      headers: { 'cache-control': 'no-cache', 'user-agent': 'zapp-release-targets/1' },
    });
    if (pausadoNaVercel(res)) throw new SitePausado('projeto pausado na Vercel (DEPLOYMENT_PAUSED)');
    if (!res || res.status !== 200) throw new Error(`${kind} HTTP ${res?.status ?? 'sem resposta'}`);
    return await consume(res);
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    throw error;
  } finally {
    clearTimeout(timer);
    if (res?.body && !res.bodyUsed) {
      try { void res.body.cancel().catch(() => {}); } catch { /* preservar o resultado da request */ }
    }
  }
}

async function umaTentativa({ target, expectedSha, fetchImpl, now, requestTimeoutMs, ancestralImpl }) {
  const config = TARGETS[target];
  const nonce = `${now}-${Math.random().toString(16).slice(2)}`;
  const version = await resposta(fetchImpl, `${config.url}/version.json?verify=${nonce}`, 'version.json', requestTimeoutMs, async (versionRes) => {
    exigirHeader(versionRes.headers, 'content-type', 'application/json');
    exigirHeader(versionRes.headers, 'cache-control', 'no-store');
    exigirHeader(versionRes.headers, 'x-content-type-options', 'nosniff');
    exigirHeader(versionRes.headers, 'referrer-policy', 'strict-origin-when-cross-origin');
    exigirHeader(versionRes.headers, 'x-frame-options', config.frame);
    if (config.robots) exigirHeader(versionRes.headers, 'x-robots-tag', config.robots);

    let body;
    try { body = await versionRes.json(); } catch { throw new Error('version.json não é JSON válido'); }
    if ((target === 'v2' || target === 'dominio') && expectedSha && SHA.test(body?.buildId ?? '') && body.buildId !== expectedSha
      && ancestralImpl(expectedSha, body.buildId)) {
      return validarVersao(target, body, { now });
    }
    return validarVersao(target, body, { expectedSha, now });
  });

  const html = await resposta(fetchImpl, `${config.url}/?verify=${nonce}`, 'SPA', requestTimeoutMs, async (rootRes) => {
    exigirHeader(rootRes.headers, 'content-type', 'text/html');
    exigirHeader(rootRes.headers, 'cache-control', 'no-store');
    exigirHeader(rootRes.headers, 'x-content-type-options', 'nosniff');
    exigirHeader(rootRes.headers, 'referrer-policy', 'strict-origin-when-cross-origin');
    exigirHeader(rootRes.headers, 'x-frame-options', config.frame);
    if (config.robots) exigirHeader(rootRes.headers, 'x-robots-tag', config.robots);
    return rootRes.text();
  });

  let entry = version.entry;
  if (!entry) {
    const match = html.match(/\/assets\/[A-Za-z0-9._/-]+\.js/u);
    if (!match) throw new Error('SPA V2 sem entry JavaScript');
    entry = match[0].slice(1);
  }
  const assets = [entry, version.entryCss].filter(Boolean);
  for (const asset of assets) {
    await resposta(fetchImpl, `${config.url}/${asset}`, `asset ${asset}`, requestTimeoutMs, (assetRes) => {
      exigirHeader(assetRes.headers, 'cache-control', 'immutable');
    });
  }
  return { target, label: config.label, url: config.url, ...version, entry };
}

export async function verificarAlvo({
  target,
  expectedSha = null,
  attempts = 1,
  intervalMs = 0,
  fetchImpl = globalThis.fetch,
  sleepImpl = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  nowImpl = () => Date.now(),
  requestTimeoutMs = REQUEST_TIMEOUT_MS,
  ancestralImpl = gitEhAncestral,
  // Ja respondeu depois da retirada: sumir de novo do DNS e queda.
  jaVoltou = false,
} = {}) {
  if (!Object.hasOwn(TARGETS, target)) return { ok: false, target, error: 'alvo inválido' };
  let error = 'falha desconhecida';
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const result = await umaTentativa({ target, expectedSha, fetchImpl, now: nowImpl(), requestTimeoutMs, ancestralImpl });
      return { ok: true, attempt, ...result };
    } catch (cause) {
      if (cause instanceof SitePausado) {
        return { ok: false, pausado: true, target, attempts: attempt, url: TARGETS[target].url, error: cause.message };
      }
      const { retirada } = TARGETS[target];
      if (retirada && !jaVoltou && semRegistroNoDns(cause)) {
        return {
          ok: false, retirado: true, target, attempts: attempt, url: TARGETS[target].url,
          error: `retirado de propósito em ${retirada.em}`,
        };
      }
      error = cause instanceof Error ? cause.message : 'falha não identificada';
      if (cause?.cause?.code) error += ` (${cause.cause.code})`;
      if (attempt < attempts) await sleepImpl(intervalMs);
    }
  }
  return { ok: false, target, attempts, url: TARGETS[target].url, error };
}

export function resumoMarkdown(result) {
  const config = TARGETS[result.target];
  const lines = [`### ${config?.label ?? result.target}`, '', `- URL: ${result.url ?? config?.url ?? 'desconhecida'}`];
  if (result.ok) {
    lines.push(`- Release: \`${result.release}\``, `- Tentativa: ${result.attempt}`, '- Resultado: OK');
    if (result.builtAt) lines.push(`- Build V3: ${result.builtAt}`);
  } else if (result.pausado) {
    lines.push(`- Resultado: PAUSADO — ${result.error}; a publicação não foi conferida`);
  } else if (result.retirado) {
    lines.push(`- Resultado: RETIRADO — ${result.error}; volta a ser conferido sozinho quando o endereço responder`);
  } else {
    lines.push(`- Resultado: FALHOU — ${result.error}`);
  }
  return `${lines.join('\n')}\n`;
}

export async function principal(argv = process.argv.slice(2), env = process.env) {
  let options;
  try { options = parseArgs(argv); } catch (error) {
    console.error(`release-targets: ${error.message}`);
    return 2;
  }
  const result = await verificarAlvo(options);
  const summary = resumoMarkdown(result);
  console.log(summary.trimEnd());
  if (result.pausado) console.log(`::warning title=Site pausado::${TARGETS[result.target].label}: ${result.error}`);
  if (result.retirado) console.log(`::notice title=Endereço retirado::${TARGETS[result.target].label}: ${result.error}`);
  if (result.ok && env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, 'respondeu=true\n');
  if (env.GITHUB_STEP_SUMMARY) {
    try {
      appendFileSync(env.GITHUB_STEP_SUMMARY, `${summary}\n`);
    } catch (error) {
      console.error(`release-targets: falha ao gravar GITHUB_STEP_SUMMARY: ${error.message}`);
    }
  }
  return result.ok || result.pausado || result.retirado ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await principal();
}
