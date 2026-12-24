/**
 * Shared validation, security, and logging utilities for Edge Functions.
 * Provides input sanitization, rate limiting, structured logging, and standard error responses.
 */

// Re-export HMAC validation utilities
export{ 
  verifyHmacSignature, 
  extractSignatureFromHeaders, 
  WebhookSecurityService, 
  createWebhookValidator 
} from './hmac-validation.ts';

// Política de rede (R2-AUTH-022 / 27.3): converte Request + endpoint canônico
// na decisão da RPC public.resolve_network_policy e produz negação HTTP
// consistente (403 negado / 503 indecidível). Integrada aqui no fluxo requireAuth.
import {
  resolveNetworkPolicy,
  networkPolicyDenialResponse,
  extractCountryCode,
  type NetworkPolicyDecision,
  type NetworkPolicyRpcClient,
} from './request-policy.ts';
import { redactDocumentosValue } from './redact-pii.ts';
import {
  recordRateLimitDenial,
  scheduleRateLimitDenial,
  type RateLimitLogWriter,
} from './rate-limit-log.ts';
import { isAllowedOrigin, FALLBACK_ORIGIN, LOCALHOST_PATTERNS } from './cors-origins.ts';

// ─── Structured Logger ─────────────────────────────────────────

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  fn?: string;
  requestId?: string;
  [key: string]: unknown;
}

/** Structured logger for edge functions with context and timing */
export class Logger {
  private fn: string;
  private requestId: string;
  private startTime: number;
  private bound: Record<string, unknown>;

  constructor(functionName: string, bound: Record<string, unknown> = {}) {
    this.fn = functionName;
    this.requestId = crypto.randomUUID().slice(0, 8);
    this.startTime = Date.now();
    this.bound = bound;
  }

  /**
   * X033 — logger derivado com contexto FIXO anexado a toda entrada: aqui o motor
   * de campanha amarra `campaign_id`/`recipient_id`/`attempt` a cada log do
   * destinatário. Compartilha `fn`/`rid`/startTime do logger original, então a
   * janela de tempo e o request id não se perdem no filho.
   *
   * FIXO é literal: o contexto passado em cada chamada (`log.warn(msg, ctx)`)
   * entra na linha, mas NÃO sobrescreve estas chaves — ver `log()`.
   */
  child(ctx: Record<string, unknown>): Logger {
    const derived = new Logger(this.fn, { ...this.bound, ...ctx });
    derived.requestId = this.requestId;
    derived.startTime = this.startTime;
    return derived;
  }

  private log(level: LogLevel, message: string, ctx?: Record<string, unknown>) {
    const entry = {
      level,
      fn: this.fn,
      rid: this.requestId,
      ms: Date.now() - this.startTime,
      msg: message,
      // Ordem importa: o contexto FIXO do logger (X033 — campaign_id/
      // recipient_id/attempt do destinatário) entra DEPOIS do contexto da
      // chamada e não pode ser sobrescrito por ele. Com `...ctx` por último,
      // o aviso de quarentena do motor TalkX (que repete `attempt` com o valor
      // do banco, a tentativa anterior) apagava o `attempt` do logger filho e
      // a linha saía com uma tentativa diferente das demais do MESMO
      // destinatário (item 475 / R3-DELTA-012).
      ...ctx,
      ...this.bound,
    };
    const serialized = JSON.stringify(redactDocumentosValue(entry));
    if (level === 'error') console.error(serialized);
    else if (level === 'warn') console.warn(serialized);
    else console.log(serialized);
  }

  debug(msg: string, ctx?: Record<string, unknown>) { this.log('debug', msg, ctx); }
  info(msg: string, ctx?: Record<string, unknown>) { this.log('info', msg, ctx); }
  warn(msg: string, ctx?: Record<string, unknown>) { this.log('warn', msg, ctx); }
  error(msg: string, ctx?: Record<string, unknown>) { this.log('error', msg, ctx); }

  /** Log final response with duration */
  done(status: number, ctx?: Record<string, unknown>) {
    this.log(status >= 400 ? 'error' : 'info', `completed ${status}`, {
      status,
      durationMs: Date.now() - this.startTime,
      ...ctx,
    });
  }
}

/** Security headers applied to all responses */
const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Cache-Control': 'no-store',
  'Content-Security-Policy-Report-Only':
    "default-src 'none'; script-src 'none'; object-src 'none'; report-uri /csp-report",
};

/** Build CORS + security headers with origin validation */
export function getCorsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get('origin') || '';
  const allowedOrigin = isAllowedOrigin(origin) ? origin : FALLBACK_ORIGIN;
  const requestId = req?.headers.get('x-request-id') || crypto.randomUUID();
  return {
    ...SECURITY_HEADERS,
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-app-name, x-app-version, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-hub-signature-256, x-signature, x-webhook-signature, x-evolution-signature, x-contract-version, x-request-id, x-correlation-id, traceparent',
    'Access-Control-Expose-Headers': 'x-request-id, x-correlation-id, x-degraded, retry-after',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
    'X-Request-ID': requestId,
  };
}

/** @deprecated Use getCorsHeaders(req) for origin-validated CORS. Kept for backward compat. */
export const corsHeaders = getCorsHeaders();

/** Standard JSON error response (with origin-validated CORS). */
export function errorResponse(message: string, status = 400, req?: Request, retryAfterSeconds?: number) {
  const headers = req ? getCorsHeaders(req) : corsHeaders;
  let body = message;
  if (status >= 500) {
    console.error(JSON.stringify({ level: 'error', source: 'edge', status, msg: message }));
    body = 'Internal server error';
  }
  const responseHeaders: Record<string, string> = { ...headers, 'Content-Type': 'application/json' };
  // Do not invent a retry window: rate limits, provider throttles and daily
  // quotas have different reset times. A caller may pass a known duration.
  if (status === 429 && Number.isFinite(retryAfterSeconds) && retryAfterSeconds! >= 0) {
    responseHeaders['Retry-After'] = String(Math.ceil(retryAfterSeconds!));
  }
  return new Response(
    JSON.stringify({ error: body }),
    { status, headers: responseHeaders }
  );
}

/** Serializes `err` for server-side logging only. Isolates err.message access
 * from the Response construction scope so CodeQL taint analysis does not trace
 * err.message → Response body (js/stack-trace-exposure). */
function logServerError(err: unknown): void {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(JSON.stringify({ level: 'error', source: 'edge', status: 500, msg }));
}

/** Standard JSON 500 error response. Logs the real error server-side; nunca expõe
 * stack trace ou detalhes internos ao client (fecha CodeQL js/stack-trace-exposure).
 * Use no lugar de errorResponse(err.message, 500, req) em todos os catch de 5xx. */
export function internalErrorResponse(err: unknown, req?: Request): Response {
  const headers = req ? getCorsHeaders(req) : corsHeaders;
  logServerError(err);
  return new Response(
    JSON.stringify({ error: 'Internal server error' }),
    { status: 500, headers: { ...headers, 'Content-Type': 'application/json' } }
  );
}

/**
 * Contador de degradacao explicita (CT-19).
 *
 * Existe por um motivo concreto: o limitador da edge falha ABERTO de proposito (o
 * catalogo nao pode cair porque o contador de rate limit esta indisponivel). Mas
 * fail-open silencioso ja mascarou uma medicao inteira — o log registrava o erro e a
 * resposta devolvia 200, entao a leitura ingenua dizia "esta tudo certo". Quem sabe
 * que degradou marca aqui, e `jsonResponse` devolve o total no cabecalho `x-degraded`,
 * para que a degradacao nao passe em silencio numa resposta 200.
 *
 * Aditivo por construcao: sem nenhuma marcacao, nenhum cabecalho novo aparece e nenhuma
 * outra funcao que usa `jsonResponse` muda de comportamento.
 */
const degradacoes = new Map<string, number>();

/** Marca uma degradacao nomeada (ex.: 'rate_limit_store_unavailable'). */
export function markDegraded(motivo: string): void {
  degradacoes.set(motivo, (degradacoes.get(motivo) ?? 0) + 1);
}

/** Total de degradacoes marcadas neste isolate, por motivo (para testes e diagnostico). */
export function degradedCounters(): Record<string, number> {
  return Object.fromEntries(degradacoes);
}

/** Zera o contador — usado pelos testes para isolar cenarios. */
export function resetDegraded(): void {
  degradacoes.clear();
}

/** Standard JSON success response (with origin-validated CORS) */
export function jsonResponse(data: unknown, status = 200, req?: Request) {
  const headers = req ? getCorsHeaders(req) : corsHeaders;
  const degradado: Record<string, string> =
    degradacoes.size > 0
      ? {
          'x-degraded': [...degradacoes.entries()].map(([motivo, total]) => `${motivo}=${total}`).join(';'),
        }
      : {};
  return new Response(
    JSON.stringify(data),
    { status, headers: { ...headers, 'Content-Type': 'application/json', ...degradado } }
  );
}

/** Handle CORS preflight with origin validation */
export function handleCors(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: getCorsHeaders(req) });
  }
  return null;
}

/** Sanitize string input — strip control chars, trim, enforce max length */
export function sanitizeString(input: unknown, maxLength = 10000): string | null {
  if (typeof input !== 'string') return null;
  // Remove control characters except newlines/tabs
  // eslint-disable-next-line no-control-regex
  const cleaned = input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLength) : null;
}

/** Validate UUID format */
export function isValidUUID(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/** In-memory rate limiter (per-isolate, resets on cold start) with auto-cleanup */
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
let lastCleanup = Date.now();

function cleanupRateLimitMap() {
  const now = Date.now();
  if (now - lastCleanup < 60_000) return;
  lastCleanup = now;
  for (const [key, entry] of rateLimitMap) {
    if (now > entry.resetAt) rateLimitMap.delete(key);
  }
}

export function checkRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): { allowed: boolean; remaining: number } {
  cleanupRateLimitMap();
  const now = Date.now();
  const entry = rateLimitMap.get(key);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }

  entry.count++;
  const remaining = Math.max(0, maxRequests - entry.count);
  return { allowed: entry.count <= maxRequests, remaining };
}

interface RateLimitRpcClient {
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: unknown }>;
}
let serviceClientPromise: Promise<RateLimitRpcClient> | null = null;
/** Descarta o client service-role do limiter em cache — usado pelos testes para
 * isolar cenarios no mesmo processo `deno test` (um client criado com o env de
 * outro arquivo sobreviveria ao save/restore de env). Nunca chamado em prod. */
export function resetRateLimitServiceClient(): void {
  serviceClientPromise = null;
}
function getServiceClient(): Promise<RateLimitRpcClient> {
  if (!serviceClientPromise) {
    serviceClientPromise = import("npm:@supabase/supabase-js@2.87.1").then(({ createClient }) =>
      createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
        auth: { persistSession: false },
      })
    ).catch((err) => {
      serviceClientPromise = null;
      throw err;
    });
  }
  return serviceClientPromise;
}

/**
 * Contexto opcional de uma chamada a `enforceRateLimit`, usado SÓ para registrar
 * a negação em `rate_limit_logs` (cartão t_6a08446c). Sem ele ainda grava, com o
 * que dá para derivar (`endpoint` = prefixo da chave, `ip` = "unknown"); com
 * `req` o registro fica completo (IP real, país do header confiável, user-agent).
 * O `writer` é injetável para teste.
 */
export interface EnforceRateLimitContext {
  req?: Request;
  endpoint?: string;
  ip?: string;
  country?: string | null;
  userAgent?: string | null;
  writer?: RateLimitLogWriter;
  /**
   * Client da RPC `consume_rate_limit` injetável (padrão: service_role do
   * `getServiceClient`). Só para teste offline do ramo persistente.
   */
  consumeRpc?: RateLimitRpcClient;
}

/**
 * Endpoint canônico derivado da chave do limiter quando o chamador não passa o
 * `req`. Todas as chaves de `enforceRateLimit` nascem como `<função>:...`
 * (ex.: `auth-login-email:<email>`), então o prefixo antes do primeiro `:` é
 * estável e NÃO vem do cliente. Sem prefixo, cai em "unknown".
 */
function endpointFromRateLimitKey(key: string): string {
  const prefix = key.split(":", 1)[0]?.trim();
  return prefix || "unknown";
}

/**
 * Registra (fire-and-forget, best-effort) uma negação de rate limit (429) em
 * `rate_limit_logs`. Nunca atrasa nem derruba a resposta: `scheduleRateLimitDenial`
 * não é aguardado.
 */
function recordRateLimitDenialFor(
  key: string,
  maxRequests: number,
  ctx: EnforceRateLimitContext,
): void {
  const req = ctx.req;
  const writer = ctx.writer ?? recordRateLimitDenial;
  scheduleRateLimitDenial(writer, {
    ip: ctx.ip ?? (req ? getClientIP(req) : "unknown"),
    endpoint: ctx.endpoint ?? (req ? canonicalEndpointFromUrl(req) : endpointFromRateLimitKey(key)),
    country: ctx.country ?? (req ? extractCountryCode(req) : null),
    userAgent: ctx.userAgent ?? (req ? req.headers.get("user-agent") : null),
    // O limite atingido é determinístico (config), não uma contagem adivinhada.
    requestCount: maxRequests,
    blocked: true,
  });
}

export async function enforceRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60_000,
  ctx: EnforceRateLimitContext = {}
): Promise<{ allowed: boolean; remaining: number; persistent: boolean; unavailable?: boolean }> {
  const local = checkRateLimit(key, maxRequests, windowMs);
  if (!local.allowed) {
    recordRateLimitDenialFor(key, maxRequests, ctx);
    return { ...local, persistent: false };
  }
  try {
    const client = ctx.consumeRpc ?? await getServiceClient();
    const { data, error } = await client.rpc("consume_rate_limit", {
      p_key: key,
      p_max: maxRequests,
      p_window_seconds: Math.max(1, Math.ceil(windowMs / 1000)),
    });
    if (error) throw error;
    const row = (Array.isArray(data) ? data[0] : data) as { allowed?: unknown; remaining?: unknown } | null;
    if (!row || typeof row.allowed !== "boolean") {
      // A RPC respondeu, mas sem o contrato esperado: o contador persistente não
      // vale. Marca `unavailable` para quem precisa falhar FECHADO (auth-login),
      // sem mudar o comportamento de quem aceita o fallback local.
      return { ...local, persistent: false, unavailable: true };
    }
    if (!row.allowed) recordRateLimitDenialFor(key, maxRequests, ctx);
    return {
      allowed: row.allowed,
      remaining: typeof row.remaining === "number" ? row.remaining : 0,
      persistent: true,
    };
  } catch (err) {
    console.warn("[rate-limit] limiter persistente indisponivel; usando contador local:", String(err));
    return { ...local, persistent: false, unavailable: true };
  }
}

/** Extract client IP from request for rate limiting. */
export function getClientIP(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const parts = xff.split(',');
    const rightmost = parts[parts.length - 1]?.trim();
    if (rightmost) return rightmost;
  }
  return req.headers.get('x-real-ip') || 'unknown';
}

/**
 * E002: origem do pr?prio servidor para o WebAuthn (quem o navegador diz ser o
 * RP). Diferente do CORS ? que s? ESCOLHE o cabe?alho de resposta ?, aqui a
 * origem vira valor ESPERADO da asser??o assinada: tem de ser exatamente uma
 * origem da lista do servidor. Cabe?alho ausente, `null` opaco ou fora da lista
 * ? null (recusa), nunca um fallback. localhost/127.0.0.1 s? quando o ambiente
 * n?o ? produ??o, e o mesmo predicado governa o `rpId` (hostname derivado).
 */
export function resolveAllowedOrigin(req: Request): string | null {
  const origin = req.headers.get('origin');
  if (!origin) return null;
  const isProduction = (Deno.env.get('ENVIRONMENT') ?? Deno.env.get('DENO_ENV') ?? '').toLowerCase() === 'production';
  const allowLocalhost = !isProduction;
  if (isAllowedOrigin(origin, allowLocalhost)) return origin;
  if (allowLocalhost && LOCALHOST_PATTERNS.some((pattern) => pattern.test(origin))) return origin;
  return null;
}

/** Get required env var or throw */
export function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`${name} is not configured`);
  }
  return value;
}

/** Resultado de `auth.getUser()` (estrutural — não acopla a uma versão do supabase-js). */
export type AuthUserResult = {
  data: { user: { id: string } | null } | null;
  error: unknown;
};

/** Resultado da leitura de `profiles.is_active` (estrutural; testável offline). */
export type ProfileActiveResult = {
  data: { is_active: boolean | null } | null;
  error: unknown;
};

/** Leitura de `profiles.is_active` pelo `user_id` do usuário autenticado. */
export type ProfileActiveLookup = (userId: string) => PromiseLike<ProfileActiveResult>;

/**
 * Default de produção: resolve `profiles.is_active` por `user_id` (igualdade
 * EXATA em `profiles.user_id`, índice UNIQUE NOT NULL e o MESMO id de
 * `auth.users`). Nunca por `profiles.email` (nullable, sem UNIQUE garantido) nem
 * por `ilike` (curinga do PostgREST). O cast para o builder do supabase-js é
 * local e intencional: expor o builder na assinatura estoura a instanciação de
 * tipos (TS2589).
 */
export function profileActiveFrom(client: RateLimitRpcClient): ProfileActiveLookup {
  const c = client as unknown as {
    from(table: string): {
      select(columns: string): {
        eq(column: string, value: string): {
          maybeSingle(): PromiseLike<ProfileActiveResult>;
        };
      };
    };
  };
  return (userId: string) =>
    c.from("profiles").select("is_active").eq("user_id", userId).maybeSingle();
}

/**
 * Dependências injetáveis de `requireAuth` (para teste offline). Em produção
 * ficam ausentes e `requireAuth` usa o caminho real (esm.sh + env + service_role).
 */
export interface RequireAuthOptions {
  /** Valida o bearer e devolve o usuário (ou erro). Injectable p/ testar sem esm.sh/Deno.env. */
  getUser?: (authHeader: string) => PromiseLike<AuthUserResult>;
  /** Client service_role p/ a política de rede (R2-AUTH-022). Injectable p/ teste. */
  policyRpc?: NetworkPolicyRpcClient;
  /** Obtém o client de política quando `policyRpc` não é injetado (padrão: o
   *  client service_role compartilhado de `getServiceClient`). Injectable p/
   *  testar a falha de CRIAÇÃO do client sem tocar rede/env real. */
  policyRpcFactory?: () => PromiseLike<NetworkPolicyRpcClient>;
  /** Fallback de rate limit quando a RPC não tem regra p/ o endpoint (máximos atuais). */
  defaultMaxRequests?: number;
  defaultWindowSeconds?: number;
  /** Leitura de `profiles.is_active` do usuário autenticado (R2-AUTH-004).
   *  Injectable p/ teste; ausente em produção = client service_role real. */
  getProfileActive?: ProfileActiveLookup;
  /** Writer de negações de rate limit injetável p/ teste (padrão: `recordRateLimitDenial`). */
  rateLimitLogWriter?: RateLimitLogWriter;
}

/**
 * Endpoint canônico derivado de forma estável da URL da Edge Function
 * (R2-AUTH-022 / 27.3). A rota do gateway Supabase é `/functions/v1/<nome>`
 * (ou `/functions/v1/<nome>/...`); o identificador canônico é o NOME da função,
 * nunca algo derivado de body controlado pelo cliente. Domínio sem a barra
 * `functions/v1`: o primeiro segmento do path é o nome. Path sem segmento
 * devolve string vazia — `resolveNetworkPolicy` a trata como endpoint inválido
 * e falha fechado (503).
 */
export function canonicalEndpointFromUrl(req: Request): string {
  const url = new URL(req.url);
  const segments = url.pathname.split("/").filter(Boolean);
  let idx = 0;
  if (segments[0] === "functions" && segments[1] === "v1") idx = 2;
  return segments[idx] ?? "";
}

export async function requireAuth(
  req: Request,
  opts: RequireAuthOptions = {},
): Promise<{ userId: string } | Response> {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return errorResponse("Missing Authorization bearer token", 401, req);
  }

  // 1. Autenticação (401 para token ausente/inválido) — antes de qualquer efeito.
  let userId: string;
  try {
    const result: AuthUserResult = opts.getUser
      ? await opts.getUser(authHeader)
      : await (async (): Promise<AuthUserResult> => {
          const { createClient } = await import("npm:@supabase/supabase-js@2.87.1");
          const supabaseUrl = requireEnv("SUPABASE_URL");
          const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
          const client = createClient(supabaseUrl, anonKey, {
            global: { headers: { Authorization: authHeader } },
            auth: { persistSession: false },
          });
          const { data, error } = await client.auth.getUser();
          return { data: data as AuthUserResult["data"], error };
        })();
    if (result.error || !result.data?.user) {
      return errorResponse("Invalid or expired token", 401, req);
    }
    userId = result.data.user.id;
  } catch (_err) {
    return errorResponse("Authentication failed", 401, req);
  }

  // 2. Política de rede (R2-AUTH-022 / 27.3): JWT válido não basta quando a
  //    política nega — 403 para bloqueio, 503 para decisão indisponível. A
  //    consulta acontece aqui, uma única vez por requisição, ANTES de qualquer
  //    efeito privilegiado do handler; consumidores de requireAuth herdam a
  //    trava sem edição individual.
  const endpoint = canonicalEndpointFromUrl(req);
  // Criação do client de política (import dinâmico + env) e execução da RPC
  // sob o mesmo guarda-chuva: qualquer exceção/rejeição aqui vira negação
  // fechada 503 — requireAuth nunca rejeita a Promise por causa da política.
  let decision: NetworkPolicyDecision;
  try {
    const rpc = opts.policyRpc ?? (await (opts.policyRpcFactory ?? getServiceClient)());
    decision = await resolveNetworkPolicy(req, endpoint, {
      rpc,
      defaultMaxRequests: opts.defaultMaxRequests ?? 30,
      defaultWindowSeconds: opts.defaultWindowSeconds ?? 60,
      // Toda negação 403 deixa uma linha em `rate_limit_logs` (best-effort).
      recordDenial: opts.rateLimitLogWriter ?? recordRateLimitDenial,
    });
  } catch {
    decision = { allowed: false, status: 503 };
  }
  if (!decision.allowed) {
    return networkPolicyDenialResponse(decision, req);
  }

  // 3. R2-AUTH-004 (item 6): perfil inativo/ausente NÃO opera. A checagem roda
  //    DEPOIS da autenticação e da política de rede e ANTES de qualquer efeito
  //    do handler; consumidores de requireAuth herdam a trava sem edição
  //    individual. O perfil é resolvido por `profiles.user_id` (UNIQUE NOT NULL,
  //    o MESMO id de auth.users) — igualdade exata, nunca por e-mail/ilike.
  let profile: ProfileActiveResult;
  try {
    // Criação do client (import dinâmico + env) e execução do lookup sob o mesmo
    // guarda-chuva: exceção/rejeição aqui vira negação fechada, nunca liberação.
    const lookup = opts.getProfileActive ??
      profileActiveFrom(await (opts.policyRpcFactory ?? getServiceClient)());
    profile = await lookup(userId);
  } catch {
    // Fail-closed (indecidível): não dá para provar que o perfil está ativo.
    return errorResponse("Service unavailable", 503, req);
  }
  if (profile.error) {
    // Fail-closed: consulta que falhou não libera a operação.
    return errorResponse("Service unavailable", 503, req);
  }
  // Ausente, inativo (`false`) ou `is_active` nulo: 403 neutro, o MESMO corpo da
  // negação da política de rede — não revela existência nem estado do perfil.
  if (!profile.data || profile.data.is_active !== true) {
    return errorResponse("Access denied", 403, req);
  }
  return { userId };
}

export async function createAuthedClient(req: Request) {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization") || "";
  const { createClient } = await import("npm:@supabase/supabase-js@2.87.1");
  const supabaseUrl = requireEnv("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
  return createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
}
