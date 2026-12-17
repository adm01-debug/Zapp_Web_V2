#!/usr/bin/env node
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyManifestDigest } from './manifest-lib.mjs';

// W61: origens canônicas lidas de allowed-origins.json (sincronizado com validation.ts)
const _require = createRequire(import.meta.url);
const _allowedOriginsConfig = _require('./allowed-origins.json');
const CANONICAL_ORIGINS = _allowedOriginsConfig.exact;
const DEFAULT_ALLOWED_ORIGIN = CANONICAL_ORIGINS[0]; // fallback para testes unitários
const DEFAULT_DENIED_ORIGIN = _allowedOriginsConfig.denied_example ?? 'https://edge-smoke.invalid';
// verify_jwt=false is required for cron callers that cannot mint a user JWT,
// but these functions still enforce authentication inside their handler.
const INTERNAL_AUTH_FUNCTIONS = new Set([
  'crm-integration',
  'connection-health-check',
  'batch-fetch-avatars',
  // verify_jwt=false para o pg_cron; sem o segredo do Vault tem de continuar 401.
  'ai-usage-outbox-drain',
  // DASH-083: verify_jwt=false para o pg_cron relatorios agendados; a edge
  // exige x-cron-secret (Vault) OU Bearer admin/supervisor.
  'send-scheduled-report',
  // zapp-notify: chamada por outro sistema com x-zapp-notify-secret. Sem o
  // segredo a edge responde 401 (fail-closed), entao o anonimo tem de dar 401.
  'zapp-notify',
]);
const DISABLED_FUNCTIONS = new Map([['public-api', 410]]);

/**
 * Edges servidor-a-servidor do kit vendorizado `promo-tarefas`
 * (`.promo-tarefas.lock`, fonte: adm01-debug/promo-tarefas).
 *
 * Elas nao respondem preflight de CORS, e isso e de proposito: quem as chama e o
 * pg_cron (`x-cron-secret`) ou outro sistema do ecossistema (assinatura HMAC),
 * nunca um navegador. Cobrar `access-control-allow-origin` delas reprovava as
 * quatro e derrubava o job inteiro do deploy (`Edge smoke: 99/103`), sem que
 * houvesse nada errado na producao. Editar a copia para calar o smoke tambem
 * nao e opcao: `scripts/ci/promo-tarefas-vendor.unit.mjs` reprova qualquer
 * edicao local, e a mudanca teria de nascer no repositorio de origem.
 *
 * A prova de vida aqui e outra, e mais forte que o preflight: POST sem
 * credencial tem de voltar **401**, e a resposta nao pode ecoar a origem negada
 * nem `*`. Isso confirma de uma vez que a funcao esta no ar, que ela falha
 * fechada e que nao abriu CORS para qualquer um. Um 500 nesse probe quer dizer
 * segredo faltando no ambiente (`sem_segredo`), que e falha de verdade.
 *
 * O conjunto e DERIVADO do lock, nao escrito a mao: edge vendorizada nova entra
 * sozinha, e uma que saia do kit volta a ser cobrada como as outras.
 */
export function serverToServerFunctions(lock) {
  const nomes = new Set();
  for (const pasta of Object.values(lock?.pastas ?? {})) {
    const casado = /^supabase\/functions\/([a-z0-9][a-z0-9-]*)$/u.exec(pasta?.destino ?? '');
    if (casado) nomes.add(casado[1]);
  }
  return nomes;
}

/**
 * Edges servidor-a-servidor do kit vendorizado `promo-tarefas`
 * (`.promo-tarefas.lock`, fonte: adm01-debug/promo-tarefas).
 *
 * Elas nao respondem preflight de CORS, e isso e de proposito: quem as chama e o
 * pg_cron (`x-cron-secret`) ou outro sistema do ecossistema (assinatura HMAC),
 * nunca um navegador. Cobrar `access-control-allow-origin` delas reprovava as
 * quatro e derrubava o job inteiro do deploy (`Edge smoke: 99/103`), sem que
 * houvesse nada errado na producao. Editar a copia para calar o smoke tambem
 * nao e opcao: `scripts/ci/promo-tarefas-vendor.unit.mjs` reprova qualquer
 * edicao local, e a mudanca teria de nascer no repositorio de origem.
 *
 * A prova de vida aqui e outra, e mais forte que o preflight: POST sem
 * credencial tem de voltar **401**, e a resposta nao pode ecoar a origem negada
 * nem `*`. Isso confirma de uma vez que a funcao esta no ar, que ela falha
 * fechada e que nao abriu CORS para qualquer um. Um 500 nesse probe quer dizer
 * segredo faltando no ambiente (`sem_segredo`), que e falha de verdade.
 *
 * O conjunto e DERIVADO do lock, nao escrito a mao: edge vendorizada nova entra
 * sozinha, e uma que saia do kit volta a ser cobrada como as outras.
 */
export function serverToServerFunctions(lock) {
  const nomes = new Set();
  for (const pasta of Object.values(lock?.pastas ?? {})) {
    const casado = /^supabase\/functions\/([a-z0-9][a-z0-9-]*)$/u.exec(pasta?.destino ?? '');
    if (casado) nomes.add(casado[1]);
  }
  return nomes;
}

function parseArgs(argv) {
  const args = {
    manifestPath: 'supabase/deployment-manifest.json',
    concurrency: 8,
    retries: 3,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (key === '--manifest') args.manifestPath = argv[++index];
    else if (key === '--base-url') args.baseUrl = argv[++index];
    else if (key === '--output') args.outputPath = argv[++index];
    else if (key === '--git-sha') args.gitSha = argv[++index];
    else if (key === '--run-id') args.runId = argv[++index];
    else if (key === '--concurrency') args.concurrency = Number(argv[++index]);
    else if (key === '--retries') args.retries = Number(argv[++index]);
    else throw new Error(`Unknown argument: ${key}`);
  }
  for (const required of ['baseUrl', 'outputPath', 'gitSha', 'runId']) {
    if (!args[required]) { process.stderr.write(`Missing required argument: ${required}\n`); process.exit(2); }
  }
  if (!Number.isInteger(args.concurrency) || args.concurrency < 1 || args.concurrency > 20) {
    throw new Error('concurrency must be an integer between 1 and 20');
  }
  if (!Number.isInteger(args.retries) || args.retries < 1 || args.retries > 5) {
    throw new Error('retries must be an integer between 1 and 5');
  }
  return args;
}

async function fetchWithRetry(url, init, { retries, expectedStatuses, fetchImpl }) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(20_000) });
      if (expectedStatuses.includes(response.status)) return response;
      lastError = new Error(`unexpected HTTP ${response.status}`);
      if (response.status < 500) return response;
    } catch (error) {
      lastError = error;
    }
    if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, attempt * 500));
  }
  throw lastError;
}

export async function smokeFunction({ fn, baseUrl, retries, allowedOrigins = CANONICAL_ORIGINS, serverToServer = false, fetchImpl = fetch }) {
  const url = `${baseUrl.replace(/\/$/, '')}/${encodeURIComponent(fn.name)}`;
  try {
    if (serverToServer) {
      // Origem negada de proposito: a resposta nao pode ecoar nem liberar `*`.
      const unauthenticated = await fetchWithRetry(url, {
        method: 'POST',
        headers: { Origin: DEFAULT_DENIED_ORIGIN, 'Content-Type': 'application/json' },
        body: '{}',
      }, { retries, expectedStatuses: [401], fetchImpl });
      const echoed = unauthenticated.headers.get('access-control-allow-origin');
      const credentialGate = {
        status: unauthenticated.status,
        allow_origin: echoed,
        passed: unauthenticated.status === 401 && echoed !== DEFAULT_DENIED_ORIGIN && echoed !== '*',
      };
      return {
        name: fn.name,
        verify_jwt: fn.verify_jwt,
        server_to_server: true,
        passed: credentialGate.passed,
        checks: { credential_gate: credentialGate },
      };
    }
    // W61: testar CORS para cada origem canônica
    const originChecks = [];
    for (const origin of allowedOrigins) {
      const allowed = await fetchWithRetry(url, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'authorization,content-type',
        },
      }, { retries, expectedStatuses: [200, 204], fetchImpl });
      const returnedOrigin = allowed.headers.get('access-control-allow-origin');
      originChecks.push({ origin, status: allowed.status, allow_origin: returnedOrigin, passed: [200, 204].includes(allowed.status) && returnedOrigin === origin });
    }
    const availabilityOk = originChecks.every((c) => c.passed);
    // manter variável compatível com código abaixo (usa DEFAULT_ALLOWED_ORIGIN para POSTs)
    const allowed = { status: originChecks[0]?.status ?? 200, headers: { get: (h) => originChecks[0]?.allow_origin } };
    const allowedOrigin = originChecks[0]?.allow_origin;

    const denied = await fetchWithRetry(url, {
      method: 'OPTIONS',
      headers: {
        Origin: DEFAULT_DENIED_ORIGIN,
        'Access-Control-Request-Method': 'POST',
      },
    }, { retries, expectedStatuses: [200, 204], fetchImpl });
    const deniedOrigin = denied.headers.get('access-control-allow-origin');
    const corsDenialOk = [200, 204].includes(denied.status) &&
      deniedOrigin !== DEFAULT_DENIED_ORIGIN && deniedOrigin !== '*';

    let anonymousGateway = null;
    let disabledEndpoint = null;
    const disabledStatus = DISABLED_FUNCTIONS.get(fn.name);
    if (disabledStatus) {
      const disabled = await fetchWithRetry(url, {
        method: 'POST',
        headers: {
          Origin: DEFAULT_ALLOWED_ORIGIN,
          'Content-Type': 'application/json',
          'x-api-key': 'invalid-smoke-credential',
        },
        body: '{"action":"send"}',
      }, { retries, expectedStatuses: [disabledStatus], fetchImpl });
      disabledEndpoint = { status: disabled.status, passed: disabled.status === disabledStatus };
    } else if (fn.verify_jwt || INTERNAL_AUTH_FUNCTIONS.has(fn.name)) {
      const anonymous = await fetchWithRetry(url, {
        method: 'POST',
        headers: { Origin: DEFAULT_ALLOWED_ORIGIN, 'Content-Type': 'application/json' },
        body: '{}',
      }, { retries, expectedStatuses: [401], fetchImpl });
      anonymousGateway = { status: anonymous.status, passed: anonymous.status === 401 };
    }

    const passed = availabilityOk && corsDenialOk &&
      (anonymousGateway?.passed ?? true) && (disabledEndpoint?.passed ?? true);
    return {
      name: fn.name,
      verify_jwt: fn.verify_jwt,
      passed,
      checks: {
        availability: { status: allowed.status, allow_origin: allowedOrigin, passed: availabilityOk },
        canonical_origins: originChecks,
        denied_origin: { status: denied.status, allow_origin: deniedOrigin, passed: corsDenialOk },
        anonymous_gateway: anonymousGateway,
        disabled_endpoint: disabledEndpoint,
      },
    };
  } catch (error) {
    return {
      name: fn.name,
      verify_jwt: fn.verify_jwt,
      passed: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function runWorker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runWorker));
  return results;
}

export async function runSmokeSuite(args) {
  const manifest = JSON.parse(await readFile(args.manifestPath, 'utf8'));
  verifyManifestDigest(manifest);
  // Lock ausente (checkout parcial) => conjunto vazio: toda funcao volta a ser
  // cobrada pelo preflight, que e o comportamento antigo. Falha fechada.
  let lock = null;
  try { lock = JSON.parse(await readFile(args.lockPath ?? '.promo-tarefas.lock', 'utf8')); } catch { lock = null; }
  const serverToServer = serverToServerFunctions(lock);
  const results = await runPool(
    manifest.functions,
    args.concurrency,
    (fn) => smokeFunction({ fn, baseUrl: args.baseUrl, retries: args.retries, serverToServer: serverToServer.has(fn.name) }),
  );
  const passed = results.filter((result) => result.passed).length;
  const evidence = {
    schema_version: 1,
    project_ref: manifest.project_ref,
    git_sha: args.gitSha,
    github_run_id: String(args.runId),
    created_at: new Date().toISOString(),
    source_manifest_sha256: manifest.manifest_sha256,
    summary: { total: results.length, passed, failed: results.length - passed },
    results,
  };
  await writeFile(args.outputPath, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');
  return evidence;
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exit(2);
  }
  const evidence = await runSmokeSuite(args);
  for (const result of evidence.results) {
    console.log(`${result.passed ? 'PASS' : 'FAIL'} ${result.name}`);
  }
  console.log(
    `Edge smoke: ${evidence.summary.passed}/${evidence.summary.total} passed; ` +
    `${evidence.summary.failed} failed`,
  );
  if (evidence.summary.failed > 0) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
