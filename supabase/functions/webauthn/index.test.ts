// R2-AUTH-021/022 — login por passkey emite SESSÃO de verdade, com as MESMAS
// travas do auth-login (política de rede, rate limit por IP, bloqueio por
// tentativas, conta ativa) e auditoria obrigatória.
//
// Estes testes são OFFLINE: o client service_role (`admin`), o rate limit e a
// verificação criptográfica da asserção são INJETADOS — nenhuma chamada toca o
// banco nem o GoTrue. O que se prova é a ORDEM, o curto-circuito e o corpo de
// cada resposta:
//
//   * a política de rede (403/503) nega ANTES de ler o body, consultar
//     credencial/usuário, registrar tentativa, consumir rate limit ou emitir sessão;
//   * o rate limit por IP nega (429) antes de tocar o banco;
//   * credencial desconhecida -> recusa GENÉRICA (401) sem consultar conta;
//   * asserção inválida -> 401 no MESMO envelope do auth-login e registra tentativa;
//   * conta banida/desativada -> 403, sem emitir sessão;
//   * conta travada por tentativas -> 423;
//   * sucesso -> 200 com `token_hash` (sessão por magiclink, SEM e-mail) e SEM
//     `userEmail`; credencial consumida, tentativas limpas e login auditado.
//
// Run with:
//   deno test --config scripts/ci/deno.json supabase/functions/webauthn/index.test.ts

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleWebAuthn, type WebAuthnAccount } from "./index.ts";
import { EXACT_ALLOWED_ORIGINS } from "../_shared/cors-origins.ts";

const FN_URL = "https://example.supabase.co/functions/v1/webauthn";
const IP = "9.9.9.9";
const FUTURE = new Date(Date.now() + 60_000).toISOString();
const PAST = new Date(Date.now() - 60_000).toISOString();
/** Desafio p?blico do login: a chave é `authentication:<challenge>`. */
const CHAL = "chal-1";
const CHAL_KEY = `authentication:${CHAL}`;

const STORED_CRED = { id: "row-1", user_id: "u1", credential_id: "cred-1", public_key: "pk-cose", counter: 3 };

/** Origem de produ??o da allowlist (E002): o `rpId` sai do hostname dela. */
const ORIGIN = [...EXACT_ALLOWED_ORIGINS][0];
const RP_ID = globalThis.URL.parse(ORIGIN)?.hostname ?? "";

const ORIGINS = { "origin": ORIGIN };

/** `clientDataJSON` como o autenticador assina (base64url do JSON). */
function clientDataJSON(challenge: string, origin = ORIGIN, type = "webauthn.get"): string {
  const json = JSON.stringify({ type, challenge, origin, crossOrigin: false });
  return btoa(json).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

/** `origin: ""` no `headers` REMOVE a origem (pedido de p?gina sem allowlist). */
function post(body: unknown, headers: Record<string, string> = {}): Request {
  const all: Record<string, string> = { ...ORIGINS, ...headers, "content-type": "application/json" };
  if (all.origin === "") delete all.origin;
  return new Request(FN_URL, {
    method: "POST",
    headers: all,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function authBody(over: Record<string, unknown> = {}) {
  return {
    action: "verify-authentication",
    credential: {
      id: "cred-1",
      type: "public-key",
      response: { clientDataJSON: clientDataJSON(CHAL), authenticatorData: "ad", signature: "sig" },
    },
    ...over,
  };
}

type DBResult = { data: unknown; error: unknown };
type DBFilter = { op: "eq" | "gt"; column: string; value: unknown };

/** Chain PostgREST mínimo e thenable: `.select().eq().single()` e `.insert()` etc. */
function fakeDb(script: Record<string, (op: string) => DBResult> = {}) {
  const tableCalls: Array<{ table: string; op: string; filters: DBFilter[] }> = [];

  function resolve(table: string, op: string): DBResult {
    const fn = script[table];
    return fn ? fn(op) : { data: null, error: { message: `unexpected table ${table}` } };
  }

  function chain(table: string): unknown {
    let op = "";
    const filters: DBFilter[] = [];
    const obj = {
      select: () => { if (!op) { op = "select"; tableCalls.push({ table, op, filters }); } return obj; },
      insert: () => { op = "insert"; tableCalls.push({ table, op, filters }); return obj; },
      update: () => { op = "update"; tableCalls.push({ table, op, filters }); return obj; },
      delete: () => { op = "delete"; tableCalls.push({ table, op, filters }); return obj; },
      eq: (column: string, value: unknown) => { filters.push({ op: "eq", column, value }); return obj; },
      gt: (column: string, value: unknown) => { filters.push({ op: "gt", column, value }); return obj; },
      order: () => obj,
      limit: () => obj,
      single: () => Promise.resolve(resolve(table, op || "select")),
      maybeSingle: () => Promise.resolve(resolve(table, op || "select")),
      then: (onFulfilled: (v: DBResult) => unknown, onRejected?: (e: unknown) => unknown) =>
        Promise.resolve(resolve(table, op || "select")).then(onFulfilled, onRejected),
    };
    return obj;
  }

  return { tableCalls, from: (table: string) => chain(table) };
}

interface AdminOptions {
  policy?: DBResult;
  rpcs?: Record<string, DBResult>;
  db?: ReturnType<typeof fakeDb>;
  account?: WebAuthnAccount | null;
  accountError?: unknown;
  link?: { data: { properties?: { hashed_token?: string } } | null; error: unknown };
}

function allowedPolicy() {
  return { data: [{ allowed: true, reason: null, rate_limit_max_requests: 10, rate_limit_window_seconds: 60 }], error: null };
}

function fakeAdmin(opts: AdminOptions = {}) {
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const linkCalls: Array<{ type: string; email: string }> = [];
  const db = opts.db ?? fakeDb();
  const account: WebAuthnAccount | null = opts.account === undefined
    ? { id: "u1", email: "u@example.com", banned_until: null }
    : opts.account;

  return {
    rpcCalls,
    linkCalls,
    db,
    rpc(fn: string, args: Record<string, unknown>) {
      rpcCalls.push({ fn, args });
      if (fn === "resolve_network_policy") return Promise.resolve(opts.policy ?? allowedPolicy());
      if (opts.rpcs && fn in opts.rpcs) return Promise.resolve(opts.rpcs[fn]);
      return Promise.resolve({ data: null, error: { message: `unexpected rpc ${fn}` } });
    },
    from: (table: string) => db.from(table),
    auth: {
      admin: {
        getUserById: (id: string) =>
          Promise.resolve({ data: { user: account ? { ...account, id } : null }, error: opts.accountError ?? null }),
        generateLink(params: { type: string; email: string }) {
          linkCalls.push(params);
          return Promise.resolve(opts.link ?? { data: { properties: { hashed_token: "hash-123" } }, error: null });
        },
      },
    },
  };
}

function loginDb(over: Record<string, (op: string) => DBResult> = {}) {
  return fakeDb({
    passkey_credentials: (op) => op === "select"
      ? { data: STORED_CRED, error: null }
      : { data: null, error: null },
    webauthn_challenges: (op) => op === "select"
      ? { data: { id: "challenge-1", user_id: null, challenge: CHAL_KEY, expires_at: FUTURE }, error: null }
      : op === "delete"
      ? { data: { id: "challenge-1" }, error: null }
      : { data: null, error: null },
    audit_logs: () => ({ data: null, error: null }),
    ...over,
  });
}

function fakeRateLimit(allowed = true) {
  const calls: Array<{ key: string; max: number; windowMs: number }> = [];
  return {
    calls,
    enforceRateLimit(key: string, max: number, windowMs: number) {
      calls.push({ key, max, windowMs });
      return Promise.resolve({ allowed });
    },
  };
}

const okVerify = () => Promise.resolve({ ok: true as const, newCounter: 4 });
const failVerify = () => Promise.resolve({ ok: false as const, reason: "invalid signature" });

// ─────────────────────────────────────────────────────────────────────────────

Deno.test("negação por IP (403) responde ANTES de body/credencial/efeitos", async () => {
  const admin = fakeAdmin({
    policy: { data: [{ allowed: false, reason: "ip_blocked" }], error: null },
  });
  const rl = fakeRateLimit();

  // Body inválido de propósito: se a política não antecedesse a leitura, isto
  // viraria 500 (JSON inválido). A negação curto-circuita antes de ler.
  const res = await handleWebAuthn(post("{invalid", { "x-forwarded-for": IP, "cf-ipcountry": "br" }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
  });

  assertEquals(res.status, 403);
  assertEquals((await res.json()).error, "Access denied"); // genérico: não revela IP/país/regra

  assertEquals(admin.rpcCalls.map((c) => c.fn), ["resolve_network_policy"]);
  assertEquals(admin.db.tableCalls.length, 0);
  assertEquals(admin.linkCalls.length, 0);
  assertEquals(rl.calls.length, 0);
});

Deno.test("erro de decisão da política responde 503 sem vazar regras", async () => {
  const admin = fakeAdmin({ policy: { data: null, error: { message: "connection reset" } } });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
  });

  assertEquals(res.status, 503);
  assertEquals((await res.json()).error, "Internal server error");
  assertEquals(admin.rpcCalls.map((c) => c.fn), ["resolve_network_policy"]);
  assertEquals(admin.db.tableCalls.length, 0);
  assertEquals(rl.calls.length, 0);
});

Deno.test("rate limit por IP nega (429) antes de tocar o banco", async () => {
  const admin = fakeAdmin({ policy: allowedPolicy() });
  const rl = fakeRateLimit(false);

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
  });

  assertEquals(res.status, 429);
  assertEquals(admin.db.tableCalls.length, 0);
  assertEquals(admin.linkCalls.length, 0);
  assertEquals(rl.calls.length, 1);
  assertEquals(rl.calls[0].key, `webauthn:${IP}`);
});

Deno.test("credencial desconhecida -> recusa genérica, sem consultar conta", async () => {
  const db = fakeDb({ passkey_credentials: () => ({ data: null, error: { message: "no rows" } }) });
  const admin = fakeAdmin({ policy: allowedPolicy(), db });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
  });

  assertEquals(res.status, 401);
  assertEquals(await res.json(), {
    error: "Invalid login credentials",
    isLocked: false,
    lockedUntil: null,
    attempts: 0,
    remainingTime: 0,
  });
  assertEquals(admin.rpcCalls.some((c) => c.fn === "record_failed_login"), false);
  assertEquals(admin.linkCalls.length, 0);
});

Deno.test("asserção inválida -> 401 no mesmo envelope e registra tentativa", async () => {
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db: loginDb(),
    rpcs: {
      record_failed_login: { data: [{ is_locked: false, locked_until: null, attempts: 2 }], error: null },
    },
  });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
    verifyAuthenticationAssertion: failVerify,
  });

  assertEquals(res.status, 401);
  const body = await res.json();
  assertEquals(body.error, "Invalid login credentials");
  assertEquals(body.attempts, 2); // mesma trava de lockout do auth-login
  assertEquals(admin.rpcCalls.some((c) => c.fn === "record_failed_login"), true);
  assertEquals(admin.linkCalls.length, 0);
  assertEquals(admin.db.tableCalls.some((t) => t.table === "audit_logs"), false);
});

Deno.test("conta inativa (banida) -> 403, sem emitir sessão", async () => {
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db: loginDb(),
    account: { id: "u1", email: "u@example.com", banned_until: FUTURE },
  });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
    verifyAuthenticationAssertion: okVerify,
  });

  assertEquals(res.status, 403);
  assertEquals((await res.json()).error, "Account disabled");
  assertEquals(admin.linkCalls.length, 0);
  assertEquals(admin.rpcCalls.some((c) => c.fn === "is_account_locked"), false);
});

Deno.test("conta banida com banimento JÁ expirado segue o fluxo normal", async () => {
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db: loginDb(),
    account: { id: "u1", email: "u@example.com", banned_until: PAST },
    rpcs: {
      is_account_locked: { data: [{ is_locked: false, locked_until: null, attempts: 0 }], error: null },
      clear_login_attempts: { data: null, error: null },
    },
  });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
    verifyAuthenticationAssertion: okVerify,
  });

  assertEquals(res.status, 200);
  assertEquals(admin.linkCalls.length, 1);
});

Deno.test("conta travada por tentativas -> 423, sem emitir sessão", async () => {
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db: loginDb(),
    rpcs: {
      is_account_locked: { data: [{ is_locked: true, locked_until: FUTURE, attempts: 5 }], error: null },
    },
  });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
    verifyAuthenticationAssertion: okVerify,
  });

  assertEquals(res.status, 423);
  const body = await res.json();
  assertEquals(body.error, "Account locked");
  assertEquals(body.isLocked, true);
  assertEquals(body.attempts, 5);
  assertEquals(admin.linkCalls.length, 0);
});

Deno.test("sucesso -> 200 com token_hash (sessão sem e-mail) e login auditado", async () => {
  const db = loginDb();
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db,
    rpcs: {
      is_account_locked: { data: [{ is_locked: false, locked_until: null, attempts: 0 }], error: null },
      clear_login_attempts: { data: null, error: null },
    },
  });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
    verifyAuthenticationAssertion: okVerify,
  });

  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body, { success: true, token_hash: "hash-123", type: "magiclink" });
  assertEquals("userEmail" in body, false); // nunca devolve o e-mail ao cliente

  // A sessão é emitida por generateLink type=magiclink (NÃO envia e-mail).
  assertEquals(admin.linkCalls, [{ type: "magiclink", email: "u@example.com" }]);

  // Ordem das RPCs: política -> lockout -> limpa tentativas.
  assertEquals(admin.rpcCalls.map((c) => c.fn), [
    "resolve_network_policy",
    "is_account_locked",
    "clear_login_attempts",
  ]);

  // Efeitos: contador/último uso atualizados, desafio consumido, login auditado.
  assertEquals(db.tableCalls.some((t) => t.table === "passkey_credentials" && t.op === "update"), true);
  const challengeClaim = db.tableCalls.find((t) => t.table === "webauthn_challenges" && t.op === "delete");
  assertEquals(challengeClaim?.filters.slice(0, 4), [
    { op: "eq", column: "id", value: "challenge-1" },
    // E002: o desafio de login ? P?BLICO (user_id nulo), comprado pelo registro.
    { op: "eq", column: "user_id", value: null },
    { op: "eq", column: "type", value: "authentication" },
    { op: "eq", column: "challenge", value: CHAL_KEY },
  ]);
  assertEquals(challengeClaim?.filters[4]?.op, "gt");
  assertEquals(challengeClaim?.filters[4]?.column, "expires_at");
  assertEquals(db.tableCalls.some((t) => t.table === "audit_logs" && t.op === "insert"), true);
});

Deno.test("duas asserções concorrentes só consomem o mesmo challenge uma vez", async () => {
  let challengeAvailable = true;
  let successfulClaims = 0;
  const db = loginDb({
    webauthn_challenges: (op) => {
      if (op === "select") {
        return { data: { id: "challenge-1", user_id: null, challenge: CHAL_KEY, expires_at: FUTURE }, error: null };
      }
      if (op === "delete") {
        if (!challengeAvailable) return { data: null, error: null };
        challengeAvailable = false;
        successfulClaims += 1;
        return { data: { id: "challenge-1" }, error: null };
      }
      return { data: null, error: null };
    },
  });
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db,
    rpcs: {
      is_account_locked: { data: [{ is_locked: false, locked_until: null, attempts: 0 }], error: null },
      clear_login_attempts: { data: null, error: null },
    },
  });

  let verifications = 0;
  let releaseVerification!: () => void;
  const bothVerified = new Promise<void>((resolve) => { releaseVerification = resolve; });
  const verifyTogether = async () => {
    verifications += 1;
    if (verifications === 2) releaseVerification();
    await bothVerified;
    return { ok: true as const, newCounter: 4 };
  };
  const rl = fakeRateLimit();

  const responses = await Promise.all([1, 2].map(() =>
    handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
      admin,
      enforceRateLimit: rl.enforceRateLimit,
      verifyAuthenticationAssertion: verifyTogether,
    })
  ));
  const statuses = responses.map((response) => response.status).sort((a, b) => a - b);

  assertEquals(statuses, [200, 401]);
  assertEquals(successfulClaims, 1);
  assertEquals(admin.linkCalls.length, 1);
  assertEquals(db.tableCalls.filter((t) => t.table === "passkey_credentials" && t.op === "update").length, 1);
  assertEquals(db.tableCalls.filter((t) => t.table === "audit_logs" && t.op === "insert").length, 1);
  assertEquals(admin.rpcCalls.filter((c) => c.fn === "record_failed_login").length, 0);
});

Deno.test("erro ao consumir challenge falha fechado sem atualizar credencial nem emitir sessão", async () => {
  const db = loginDb({
    webauthn_challenges: (op) => op === "select"
      ? { data: { id: "challenge-1", user_id: null, challenge: CHAL_KEY, expires_at: FUTURE }, error: null }
      : { data: null, error: { code: "08006", message: "database unavailable" } },
  });
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db,
    rpcs: { is_account_locked: { data: [{ is_locked: false, locked_until: null, attempts: 0 }], error: null } },
  });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
    verifyAuthenticationAssertion: okVerify,
  });

  assertEquals(res.status, 500);
  assertEquals((await res.json()).error, "Internal server error");
  assertEquals(db.tableCalls.some((t) => t.table === "passkey_credentials" && t.op === "update"), false);
  assertEquals(admin.linkCalls.length, 0);
  assertEquals(db.tableCalls.some((t) => t.table === "audit_logs"), false);
});

Deno.test("falha ao emitir sessão -> 503 e NÃO audita", async () => {
  const db = loginDb();
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db,
    rpcs: {
      is_account_locked: { data: [{ is_locked: false, locked_until: null, attempts: 0 }], error: null },
      clear_login_attempts: { data: null, error: null },
    },
    link: { data: null, error: { message: "GoTrue down" } },
  });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
    verifyAuthenticationAssertion: okVerify,
  });

  assertEquals(res.status, 503);
  assertEquals((await res.json()).error, "Internal server error");
  assertEquals(db.tableCalls.some((t) => t.table === "audit_logs"), false);
});

Deno.test("auditoria falha -> 500 e a sessão NÃO é devolvida (falha fechada)", async () => {
  const db = loginDb({ audit_logs: () => ({ data: null, error: { message: "audit down" } }) });
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db,
    rpcs: {
      is_account_locked: { data: [{ is_locked: false, locked_until: null, attempts: 0 }], error: null },
      clear_login_attempts: { data: null, error: null },
    },
  });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: rl.enforceRateLimit,
    verifyAuthenticationAssertion: okVerify,
  });

  assertEquals(res.status, 500);
  assertEquals((await res.json()).error, "Internal server error");
  assertEquals(admin.linkCalls.length, 1); // gerada, mas não devolvida
});

// ??? E002: origem do servidor, sem enumera??o e com limite de conta ?????????

Deno.test("E002: Origin ausente ou fora da lista ? 403 antes de ler o body", async () => {
  console.log("DBG inicio", db.tableCalls.length, admin.rpcCalls.length);
  const db = fakeDb();
  console.log("DBG antes", db.tableCalls.length, admin.rpcCalls.length, rl.calls.length);
  const admin = fakeAdmin({ policy: allowedPolicy(), db });
  const rl = fakeRateLimit();

  for (const origin of ["https://evil.example", "https://zapp-web-v2.vercel.app.evil.io", ""]) {
    const headers: Record<string, string> = { "x-forwarded-for": IP };
    if (origin) headers.origin = origin;
    const res = await handleWebAuthn(post(authBody(), headers), {
      admin,
      enforceRateLimit: rl.enforceRateLimit,
      verifyAuthenticationAssertion: okVerify,
      resolveOrigin: () => null,
    });
    assertEquals(res.status, 403);
    assertEquals((await res.json()).error, "Origin not allowed");
  }

  // Nenhuma consulta nasce de pedido recusado (a trava de rede roda antes, por
  // desenho R2-AUTH-022, mas nenhuma leitura de desafio/credencial acontece).
  assertEquals(db.tableCalls.length, 0);
  assertEquals(admin.rpcCalls.length, 0);
  assertEquals(rl.calls.length, 0);

  // Sem o injetor, o pr?prio handler recusa (nunca cai em https://localhost).
  const freshDb = loginDb();
  const real = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP, origin: "https://evil.example" }), {
    admin: fakeAdmin({ policy: allowedPolicy(), db: freshDb }),
    enforceRateLimit: rl.enforceRateLimit,
  });
  assertEquals(real.status, 403);
  assertEquals(freshDb.tableCalls.length, 0);
});

Deno.test("E002: rpId e expectedOrigin v?m da allowlist do servidor, n?o do cabe?alho", async () => {
  let seen: { rpId?: string; expectedOrigin?: string; challenge?: string } = {};
  const record = (input: { rpId: string; expectedOrigin: string; challenge: string }) => {
    seen = input;
    return Promise.resolve({ ok: true as const, newCounter: 4 });
  };
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db: loginDb(),
    rpcs: {
      is_account_locked: { data: [{ is_locked: false, locked_until: null, attempts: 0 }], error: null },
      clear_login_attempts: { data: null, error: null },
    },
  });

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: fakeRateLimit().enforceRateLimit,
    verifyAuthenticationAssertion: record,
  });

  assertEquals(res.status, 200);
  assertEquals(seen.rpId, RP_ID);
  assertEquals(seen.expectedOrigin, ORIGIN);
  // O desafio verificado ? o que o cliente ASSINOU (chave `authentication:` ? s? o registro).
  assertEquals(seen.challenge, CHAL_KEY);
});

Deno.test("E002: desafio reutilizado, expirado ou inventado ? recusado sem sess?o", async () => {
  // Nos dois casos o registro do desafio n?o existe: o autenticador n?o devolve
  // nada para um desafio inventado, e o reutilizado j? foi apagado no 1? uso.
  const cases: Array<{ name: string; forged: boolean }> = [
    { name: "reutilizado", forged: false },
    { name: "inventado", forged: true },
  ];

  for (const c of cases) {
    const db = loginDb({
      webauthn_challenges: () => ({ data: null, error: null }),
    });
    const admin = fakeAdmin({
      policy: allowedPolicy(),
      db,
      rpcs: { record_failed_login: { data: [{ is_locked: false, locked_until: null, attempts: 1 }], error: null } },
    });
    let verified = 0;
    const body = c.forged
      ? authBody({
        credential: {
          id: "cred-1",
          type: "public-key",
          response: { clientDataJSON: clientDataJSON("inventado"), authenticatorData: "ad", signature: "sig" },
        },
      })
      : authBody();

    const res = await handleWebAuthn(post(body, { "x-forwarded-for": IP }), {
      admin,
      enforceRateLimit: fakeRateLimit().enforceRateLimit,
      verifyAuthenticationAssertion: () => { verified += 1; return okVerify(); },
    });

    assertEquals(res.status, 401, c.name);
    assertEquals(verified, 0, c.name); // sem desafio vivo, nem verifica
    assertEquals(admin.linkCalls.length, 0, c.name);
  }

  // Expirado: registro presente, mas fora da validade.
  const expiredDb = loginDb({
    webauthn_challenges: (op) => op === "select"
      ? { data: { id: "challenge-1", user_id: null, challenge: CHAL_KEY, expires_at: PAST }, error: null }
      : { data: null, error: null },
  });
  const expiredAdmin = fakeAdmin({
    policy: allowedPolicy(),
    db: expiredDb,
    rpcs: { record_failed_login: { data: [{ is_locked: false, locked_until: null, attempts: 1 }], error: null } },
  });
  const expired = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin: expiredAdmin,
    enforceRateLimit: fakeRateLimit().enforceRateLimit,
    verifyAuthenticationAssertion: okVerify,
  });
  assertEquals(expired.status, 401);
  assertEquals(expiredAdmin.linkCalls.length, 0);
  assertEquals(expiredDb.tableCalls.some((t) => t.table === "passkey_credentials" && t.op === "update"), false);
});

Deno.test("E002: asser??o com origem diferente da do servidor ? recusada", async () => {
  const db = loginDb();
  const admin = fakeAdmin({
    policy: allowedPolicy(),
    db,
    rpcs: { record_failed_login: { data: [{ is_locked: false, locked_until: null, attempts: 1 }], error: null } },
  });
  let originSeen = "";
  const rejectForeignOrigin = (input: { expectedOrigin: string; challenge: string }) => {
    originSeen = input.expectedOrigin;
    // Mesma regra do verificador real: a origem assinada tem de ser a esperada.
    const signed = JSON.parse(atob(clientDataJSON(input.challenge, "https://evil.example").replace(/-/g, "+").replace(/_/g, "/")));
    return Promise.resolve<{ ok: false; reason: string }>({
      ok: false,
      reason: signed.origin === input.expectedOrigin ? "accepted" : "origin mismatch",
    });
  };

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: fakeRateLimit().enforceRateLimit,
    verifyAuthenticationAssertion: rejectForeignOrigin,
  });

  assertEquals(res.status, 401);
  assertEquals(originSeen, ORIGIN);
  assertEquals(admin.linkCalls.length, 0);
});

Deno.test("E002: login sem e-mail ? op??es id?nticas para qualquer valor e o dono sai da credencial", async () => {
  const db = loginDb();
  const admin = fakeAdmin({ policy: allowedPolicy(), db, rpcs: { cleanup_expired_challenges: { data: null, error: null } } });

  const bodies = [
    { action: "authentication-options" },
    { action: "authentication-options", userEmail: "alguem@example.com" },
    { action: "authentication-options", userEmail: "nao-existe@example.com" },
  ];
  const shapes: string[] = [];
  for (const body of bodies) {
    const res = await handleWebAuthn(post(body, { "x-forwarded-for": IP }), {
      admin,
      enforceRateLimit: fakeRateLimit().enforceRateLimit,
    });
    assertEquals(res.status, 200);
    const payload = await res.json();
    // Sem allowCredentials: a resposta n?o revela se a conta existe nem as passkeys.
    assertEquals("allowCredentials" in payload.options, false);
    shapes.push(Object.keys(payload.options).sort().join(","));
    assertEquals(payload.options.rpId, RP_ID);
  }
  assertEquals(shapes[0], shapes[1]);
  assertEquals(shapes[0], shapes[2]);

  // Desafio p?blico (user_id nulo) e NENHUMA leitura de usu?rio/credencial.
  const insert = db.tableCalls.find((t) => t.table === "webauthn_challenges" && t.op === "insert");
  assertEquals(insert !== undefined, true);
  assertEquals(db.tableCalls.some((t) => t.table === "passkey_credentials"), false);
});

Deno.test("E002: limite por conta al?m do IP ? 429 sem consumir o desafio", async () => {
  const db = loginDb();
  const admin = fakeAdmin({ policy: allowedPolicy(), db });
  const rl = fakeRateLimit();

  const res = await handleWebAuthn(post(authBody(), { "x-forwarded-for": IP }), {
    admin,
    enforceRateLimit: async (key: string, max: number, windowMs: number) => {
      // O limite por conta vem DEPOIS do limite por IP e antes da verifica??o.
      if (key.startsWith("webauthn:account:")) {
        rl.calls.push({ key, max, windowMs });
        return { allowed: false };
      }
      return rl.enforceRateLimit(key, max, windowMs);
    },
    verifyAuthenticationAssertion: okVerify,
  });

  assertEquals(res.status, 429);
  assertEquals(rl.calls.map((c) => c.key).includes("webauthn:account:u1"), true);
  assertEquals(admin.linkCalls.length, 0);
  assertEquals(db.tableCalls.some((t) => t.table === "webauthn_challenges" && t.op === "delete"), false);
});
