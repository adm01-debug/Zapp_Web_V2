/**
 * Shared validation, security, and logging utilities for Edge Functions.
 * Provides input sanitization, rate limiting, structured logging, and standard error responses.
 */ // Re-export HMAC validation utilities
export { verifyHmacSignature, extractSignatureFromHeaders, WebhookSecurityService, createWebhookValidator } from './hmac-validation.ts';
// Política de rede (R2-AUTH-022 / 27.3): converte Request + endpoint canônico
// na decisão da RPC public.resolve_network_policy e produz negação HTTP
// consistente (403 negado / 503 indecidível). Integrada aqui no fluxo requireAuth.
import { resolveNetworkPolicy, networkPolicyDenialResponse, extractCountryCode } from './request-policy.ts';
import { redactDocumentosValue } from './redact-pii.ts';
import { recordRateLimitDenial, scheduleRateLimitDenial } from './rate-limit-log.ts';
import { isAllowedOrigin, FALLBACK_ORIGIN } from './cors-origins.ts';
/** Structured logger for edge functions with context and timing */ export class Logger {
  fn;
  requestId;
  startTime;
  bound;
  constructor(functionName, bound = {}){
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
   */ child(ctx) {
    const derived = new Logger(this.fn, {
      ...this.bound,
      ...ctx
    });
    derived.requestId = this.requestId;
    derived.startTime = this.startTime;
    return derived;
  }
  log(level, message, ctx) {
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
      ...this.bound
    };
    const serialized = JSON.stringify(redactDocumentosValue(entry));
    if (level === 'error') console.error(serialized);
    else if (level === 'warn') console.warn(serialized);
    else console.log(serialized);
  }
  debug(msg, ctx) {
    this.log('debug', msg, ctx);
  }
  info(msg, ctx) {
    this.log('info', msg, ctx);
  }
  warn(msg, ctx) {
    this.log('warn', msg, ctx);
  }
  error(msg, ctx) {
    this.log('error', msg, ctx);
  }
  /** Log final response with duration */ done(status, ctx) {
    this.log(status >= 400 ? 'error' : 'info', `completed ${status}`, {
      status,
      durationMs: Date.now() - this.startTime,
      ...ctx
    });
  }
}
/** Security headers applied to all responses */ const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Cache-Control': 'no-store',
  'Content-Security-Policy-Report-Only': "default-src 'none'; script-src 'none'; object-src 'none'; report-uri /csp-report"
};
/** Build CORS + security headers with origin validation */ export function getCorsHeaders(req) {
  const origin = req?.headers.get('origin') || '';
  const allowedOrigin = isAllowedOrigin(origin) ? origin : FALLBACK_ORIGIN;
  const requestId = req?.headers.get('x-request-id') || crypto.randomUUID();
  return {
    ...SECURITY_HEADERS,
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-app-name, x-app-version, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-hub-signature-256, x-signature, x-webhook-signature, x-evolution-signature, x-contract-version, x-request-id, x-correlation-id, traceparent',
    'Access-Control-Expose-Headers': 'x-request-id, x-correlation-id, x-degraded, retry-after',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
    'X-Request-ID': requestId
  };
}
/** @deprecated Use getCorsHeaders(req) for origin-validated CORS. Kept for backward compat. */ export const corsHeaders = getCorsHeaders();
/** Standard JSON error response (with origin-validated CORS). */ export function errorResponse(message, status = 400, req, retryAfterSeconds) {
  const headers = req ? getCorsHeaders(req) : corsHeaders;
  let body = message;
  if (status >= 500) {
    console.error(JSON.stringify({
      level: 'error',
      source: 'edge',
      status,
      msg: message
    }));
    body = 'Internal server error';
  }
  const responseHeaders = {
    ...headers,
    'Content-Type': 'application/json'
  };
  // Do not invent a retry window: rate limits, provider throttles and daily
  // quotas have different reset times. A caller may pass a known duration.
  if (status === 429 && Number.isFinite(retryAfterSeconds) && retryAfterSeconds >= 0) {
    responseHeaders['Retry-After'] = String(Math.ceil(retryAfterSeconds));
  }
  return new Response(JSON.stringify({
    error: body
  }), {
    status,
    headers: responseHeaders
  });
}
/** Serializes `err` for server-side logging only. Isolates err.message access
 * from the Response construction scope so CodeQL taint analysis does not trace
 * err.message → Response body (js/stack-trace-exposure). */ function logServerError(err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(JSON.stringify({
    level: 'error',
    source: 'edge',
    status: 500,
    msg
  }));
}
/** Standard JSON 500 error response. Logs the real error server-side; nunca expõe
 * stack trace ou detalhes internos ao client (fecha CodeQL js/stack-trace-exposure).
 * Use no lugar de errorResponse(err.message, 500, req) em todos os catch de 5xx. */ export function internalErrorResponse(err, req) {
  const headers = req ? getCorsHeaders(req) : corsHeaders;
  logServerError(err);
  return new Response(JSON.stringify({
    error: 'Internal server error'
  }), {
    status: 500,
    headers: {
      ...headers,
      'Content-Type': 'application/json'
    }
  });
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
 */ const degradacoes = new Map();
/** Marca uma degradacao nomeada (ex.: 'rate_limit_store_unavailable'). */ export function markDegraded(motivo) {
  degradacoes.set(motivo, (degradacoes.get(motivo) ?? 0) + 1);
}
/** Total de degradacoes marcadas neste isolate, por motivo (para testes e diagnostico). */ export function degradedCounters() {
  return Object.fromEntries(degradacoes);
}
/** Zera o contador — usado pelos testes para isolar cenarios. */ export function resetDegraded() {
  degradacoes.clear();
}
/** Standard JSON success response (with origin-validated CORS) */ export function jsonResponse(data, status = 200, req) {
  const headers = req ? getCorsHeaders(req) : corsHeaders;
  const degradado = degradacoes.size > 0 ? {
    'x-degraded': [
      ...degradacoes.entries()
    ].map(([motivo, total])=>`${motivo}=${total}`).join(';')
  } : {};
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...headers,
      'Content-Type': 'application/json',
      ...degradado
    }
  });
}
/** Handle CORS preflight with origin validation */ export function handleCors(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: getCorsHeaders(req)
    });
  }
  return null;
}
/** Sanitize string input — strip control chars, trim, enforce max length */ export function sanitizeString(input, maxLength = 10000) {
  if (typeof input !== 'string') return null;
  // Remove control characters except newlines/tabs
  // eslint-disable-next-line no-control-regex
  const cleaned = input.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLength) : null;
}
/** Validate UUID format */ export function isValidUUID(value) {
  if (typeof value !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
/** In-memory rate limiter (per-isolate, resets on cold start) with auto-cleanup */ const rateLimitMap = new Map();
let lastCleanup = Date.now();
function cleanupRateLimitMap() {
  const now = Date.now();
  if (now - lastCleanup < 60_000) return;
  lastCleanup = now;
  for (const [key, entry] of rateLimitMap){
    if (now > entry.resetAt) rateLimitMap.delete(key);
  }
}
export function checkRateLimit(key, maxRequests = 30, windowMs = 60_000) {
  cleanupRateLimitMap();
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, {
      count: 1,
      resetAt: now + windowMs
    });
    return {
      allowed: true,
      remaining: maxRequests - 1
    };
  }
  entry.count++;
  const remaining = Math.max(0, maxRequests - entry.count);
  return {
    allowed: entry.count <= maxRequests,
    remaining
  };
}
let serviceClientPromise = null;
/** Descarta o client service-role do limiter em cache — usado pelos testes para
 * isolar cenarios no mesmo processo `deno test` (um client criado com o env de
 * outro arquivo sobreviveria ao save/restore de env). Nunca chamado em prod. */ export function resetRateLimitServiceClient() {
  serviceClientPromise = null;
}
function getServiceClient() {
  if (!serviceClientPromise) {
    serviceClientPromise = import("npm:@supabase/supabase-js@2.87.1").then(({ createClient })=>createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
        auth: {
          persistSession: false
        }
      })).catch((err)=>{
      serviceClientPromise = null;
      throw err;
    });
  }
  return serviceClientPromise;
}
/**
 * Endpoint canônico derivado da chave do limiter quando o chamador não passa o
 * `req`. Todas as chaves de `enforceRateLimit` nascem como `<função>:...`
 * (ex.: `auth-login-email:<email>`), então o prefixo antes do primeiro `:` é
 * estável e NÃO vem do cliente. Sem prefixo, cai em "unknown".
 */ function endpointFromRateLimitKey(key) {
  const prefix = key.split(":", 1)[0]?.trim();
  return prefix || "unknown";
}
/**
 * Registra (fire-and-forget, best-effort) uma negação de rate limit (429) em
 * `rate_limit_logs`. Nunca atrasa nem derruba a resposta: `scheduleRateLimitDenial`
 * não é aguardado.
 */ function recordRateLimitDenialFor(key, maxRequests, ctx) {
  const req = ctx.req;
  const writer = ctx.writer ?? recordRateLimitDenial;
  scheduleRateLimitDenial(writer, {
    ip: ctx.ip ?? (req ? getClientIP(req) : "unknown"),
    endpoint: ctx.endpoint ?? (req ? canonicalEndpointFromUrl(req) : endpointFromRateLimitKey(key)),
    country: ctx.country ?? (req ? extractCountryCode(req) : null),
    userAgent: ctx.userAgent ?? (req ? req.headers.get("user-agent") : null),
    // O limite atingido é determinístico (config), não uma contagem adivinhada.
    requestCount: maxRequests,
    blocked: true
  });
}
export async function enforceRateLimit(key, maxRequests = 30, windowMs = 60_000, ctx = {}) {
  const local = checkRateLimit(key, maxRequests, windowMs);
  if (!local.allowed) {
    recordRateLimitDenialFor(key, maxRequests, ctx);
    return {
      ...local,
      persistent: false
    };
  }
  try {
    const client = ctx.consumeRpc ?? await getServiceClient();
    const { data, error } = await client.rpc("consume_rate_limit", {
      p_key: key,
      p_max: maxRequests,
      p_window_seconds: Math.max(1, Math.ceil(windowMs / 1000))
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row.allowed !== "boolean") {
      // A RPC respondeu, mas sem o contrato esperado: o contador persistente não
      // vale. Marca `unavailable` para quem precisa falhar FECHADO (auth-login),
      // sem mudar o comportamento de quem aceita o fallback local.
      return {
        ...local,
        persistent: false,
        unavailable: true
      };
    }
    if (!row.allowed) recordRateLimitDenialFor(key, maxRequests, ctx);
    return {
      allowed: row.allowed,
      remaining: typeof row.remaining === "number" ? row.remaining : 0,
      persistent: true
    };
  } catch (err) {
    console.warn("[rate-limit] limiter persistente indisponivel; usando contador local:", String(err));
    return {
      ...local,
      persistent: false,
      unavailable: true
    };
  }
}
/** Extract client IP from request for rate limiting. */ export function getClientIP(req) {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const parts = xff.split(',');
    const rightmost = parts[parts.length - 1]?.trim();
    if (rightmost) return rightmost;
  }
  return req.headers.get('x-real-ip') || 'unknown';
}
/** Get required env var or throw */ export function requireEnv(name) {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`${name} is not configured`);
  }
  return value;
}
/**
 * Default de produção: resolve `profiles.is_active` por `user_id` (igualdade
 * EXATA em `profiles.user_id`, índice UNIQUE NOT NULL e o MESMO id de
 * `auth.users`). Nunca por `profiles.email` (nullable, sem UNIQUE garantido) nem
 * por `ilike` (curinga do PostgREST). O cast para o builder do supabase-js é
 * local e intencional: expor o builder na assinatura estoura a instanciação de
 * tipos (TS2589).
 */ export function profileActiveFrom(client) {
  const c = client;
  return (userId)=>c.from("profiles").select("is_active").eq("user_id", userId).maybeSingle();
}
/**
 * Endpoint canônico derivado de forma estável da URL da Edge Function
 * (R2-AUTH-022 / 27.3). A rota do gateway Supabase é `/functions/v1/<nome>`
 * (ou `/functions/v1/<nome>/...`); o identificador canônico é o NOME da função,
 * nunca algo derivado de body controlado pelo cliente. Domínio sem a barra
 * `functions/v1`: o primeiro segmento do path é o nome. Path sem segmento
 * devolve string vazia — `resolveNetworkPolicy` a trata como endpoint inválido
 * e falha fechado (503).
 */ export function canonicalEndpointFromUrl(req) {
  const url = new URL(req.url);
  const segments = url.pathname.split("/").filter(Boolean);
  let idx = 0;
  if (segments[0] === "functions" && segments[1] === "v1") idx = 2;
  return segments[idx] ?? "";
}
export async function requireAuth(req, opts = {}) {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return errorResponse("Missing Authorization bearer token", 401, req);
  }
  // 1. Autenticação (401 para token ausente/inválido) — antes de qualquer efeito.
  let userId;
  try {
    const result = opts.getUser ? await opts.getUser(authHeader) : await (async ()=>{
      const { createClient } = await import("npm:@supabase/supabase-js@2.87.1");
      const supabaseUrl = requireEnv("SUPABASE_URL");
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
      const client = createClient(supabaseUrl, anonKey, {
        global: {
          headers: {
            Authorization: authHeader
          }
        },
        auth: {
          persistSession: false
        }
      });
      const { data, error } = await client.auth.getUser();
      return {
        data: data,
        error
      };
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
  let decision;
  try {
    const rpc = opts.policyRpc ?? await (opts.policyRpcFactory ?? getServiceClient)();
    decision = await resolveNetworkPolicy(req, endpoint, {
      rpc,
      defaultMaxRequests: opts.defaultMaxRequests ?? 30,
      defaultWindowSeconds: opts.defaultWindowSeconds ?? 60,
      // Toda negação 403 deixa uma linha em `rate_limit_logs` (best-effort).
      recordDenial: opts.rateLimitLogWriter ?? recordRateLimitDenial
    });
  } catch  {
    decision = {
      allowed: false,
      status: 503
    };
  }
  if (!decision.allowed) {
    return networkPolicyDenialResponse(decision, req);
  }
  // 3. R2-AUTH-004 (item 6): perfil inativo/ausente NÃO opera. A checagem roda
  //    DEPOIS da autenticação e da política de rede e ANTES de qualquer efeito
  //    do handler; consumidores de requireAuth herdam a trava sem edição
  //    individual. O perfil é resolvido por `profiles.user_id` (UNIQUE NOT NULL,
  //    o MESMO id de auth.users) — igualdade exata, nunca por e-mail/ilike.
  let profile;
  try {
    // Criação do client (import dinâmico + env) e execução do lookup sob o mesmo
    // guarda-chuva: exceção/rejeição aqui vira negação fechada, nunca liberação.
    const lookup = opts.getProfileActive ?? profileActiveFrom(await (opts.policyRpcFactory ?? getServiceClient)());
    profile = await lookup(userId);
  } catch  {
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
  return {
    userId
  };
}
export async function createAuthedClient(req) {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization") || "";
  const { createClient } = await import("npm:@supabase/supabase-js@2.87.1");
  const supabaseUrl = requireEnv("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
  return createClient(supabaseUrl, anonKey, {
    global: {
      headers: {
        Authorization: authHeader
      }
    },
    auth: {
      persistSession: false
    }
  });
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDIzLWV2b2x1dGlvbi1zY29wZS9zdXBhYmFzZS9mdW5jdGlvbnMvX3NoYXJlZC92YWxpZGF0aW9uLnRzIl0sInNvdXJjZXNDb250ZW50IjpbIi8qKlxuICogU2hhcmVkIHZhbGlkYXRpb24sIHNlY3VyaXR5LCBhbmQgbG9nZ2luZyB1dGlsaXRpZXMgZm9yIEVkZ2UgRnVuY3Rpb25zLlxuICogUHJvdmlkZXMgaW5wdXQgc2FuaXRpemF0aW9uLCByYXRlIGxpbWl0aW5nLCBzdHJ1Y3R1cmVkIGxvZ2dpbmcsIGFuZCBzdGFuZGFyZCBlcnJvciByZXNwb25zZXMuXG4gKi9cblxuLy8gUmUtZXhwb3J0IEhNQUMgdmFsaWRhdGlvbiB1dGlsaXRpZXNcbmV4cG9ydHsgXG4gIHZlcmlmeUhtYWNTaWduYXR1cmUsIFxuICBleHRyYWN0U2lnbmF0dXJlRnJvbUhlYWRlcnMsIFxuICBXZWJob29rU2VjdXJpdHlTZXJ2aWNlLCBcbiAgY3JlYXRlV2ViaG9va1ZhbGlkYXRvciBcbn0gZnJvbSAnLi9obWFjLXZhbGlkYXRpb24udHMnO1xuXG4vLyBQb2zDrXRpY2EgZGUgcmVkZSAoUjItQVVUSC0wMjIgLyAyNy4zKTogY29udmVydGUgUmVxdWVzdCArIGVuZHBvaW50IGNhbsO0bmljb1xuLy8gbmEgZGVjaXPDo28gZGEgUlBDIHB1YmxpYy5yZXNvbHZlX25ldHdvcmtfcG9saWN5IGUgcHJvZHV6IG5lZ2HDp8OjbyBIVFRQXG4vLyBjb25zaXN0ZW50ZSAoNDAzIG5lZ2FkbyAvIDUwMyBpbmRlY2lkw612ZWwpLiBJbnRlZ3JhZGEgYXF1aSBubyBmbHV4byByZXF1aXJlQXV0aC5cbmltcG9ydCB7XG4gIHJlc29sdmVOZXR3b3JrUG9saWN5LFxuICBuZXR3b3JrUG9saWN5RGVuaWFsUmVzcG9uc2UsXG4gIGV4dHJhY3RDb3VudHJ5Q29kZSxcbiAgdHlwZSBOZXR3b3JrUG9saWN5RGVjaXNpb24sXG4gIHR5cGUgTmV0d29ya1BvbGljeVJwY0NsaWVudCxcbn0gZnJvbSAnLi9yZXF1ZXN0LXBvbGljeS50cyc7XG5pbXBvcnQgeyByZWRhY3REb2N1bWVudG9zVmFsdWUgfSBmcm9tICcuL3JlZGFjdC1waWkudHMnO1xuaW1wb3J0IHtcbiAgcmVjb3JkUmF0ZUxpbWl0RGVuaWFsLFxuICBzY2hlZHVsZVJhdGVMaW1pdERlbmlhbCxcbiAgdHlwZSBSYXRlTGltaXRMb2dXcml0ZXIsXG59IGZyb20gJy4vcmF0ZS1saW1pdC1sb2cudHMnO1xuaW1wb3J0IHsgaXNBbGxvd2VkT3JpZ2luLCBGQUxMQkFDS19PUklHSU4gfSBmcm9tICcuL2NvcnMtb3JpZ2lucy50cyc7XG5cbi8vIOKUgOKUgOKUgCBTdHJ1Y3R1cmVkIExvZ2dlciDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIDilIBcblxudHlwZSBMb2dMZXZlbCA9ICdkZWJ1ZycgfCAnaW5mbycgfCAnd2FybicgfCAnZXJyb3InO1xuXG5pbnRlcmZhY2UgTG9nQ29udGV4dCB7XG4gIGZuPzogc3RyaW5nO1xuICByZXF1ZXN0SWQ/OiBzdHJpbmc7XG4gIFtrZXk6IHN0cmluZ106IHVua25vd247XG59XG5cbi8qKiBTdHJ1Y3R1cmVkIGxvZ2dlciBmb3IgZWRnZSBmdW5jdGlvbnMgd2l0aCBjb250ZXh0IGFuZCB0aW1pbmcgKi9cbmV4cG9ydCBjbGFzcyBMb2dnZXIge1xuICBwcml2YXRlIGZuOiBzdHJpbmc7XG4gIHByaXZhdGUgcmVxdWVzdElkOiBzdHJpbmc7XG4gIHByaXZhdGUgc3RhcnRUaW1lOiBudW1iZXI7XG4gIHByaXZhdGUgYm91bmQ6IFJlY29yZDxzdHJpbmcsIHVua25vd24+O1xuXG4gIGNvbnN0cnVjdG9yKGZ1bmN0aW9uTmFtZTogc3RyaW5nLCBib3VuZDogUmVjb3JkPHN0cmluZywgdW5rbm93bj4gPSB7fSkge1xuICAgIHRoaXMuZm4gPSBmdW5jdGlvbk5hbWU7XG4gICAgdGhpcy5yZXF1ZXN0SWQgPSBjcnlwdG8ucmFuZG9tVVVJRCgpLnNsaWNlKDAsIDgpO1xuICAgIHRoaXMuc3RhcnRUaW1lID0gRGF0ZS5ub3coKTtcbiAgICB0aGlzLmJvdW5kID0gYm91bmQ7XG4gIH1cblxuICAvKipcbiAgICogWDAzMyDigJQgbG9nZ2VyIGRlcml2YWRvIGNvbSBjb250ZXh0byBGSVhPIGFuZXhhZG8gYSB0b2RhIGVudHJhZGE6IGFxdWkgbyBtb3RvclxuICAgKiBkZSBjYW1wYW5oYSBhbWFycmEgYGNhbXBhaWduX2lkYC9gcmVjaXBpZW50X2lkYC9gYXR0ZW1wdGAgYSBjYWRhIGxvZyBkb1xuICAgKiBkZXN0aW5hdMOhcmlvLiBDb21wYXJ0aWxoYSBgZm5gL2ByaWRgL3N0YXJ0VGltZSBkbyBsb2dnZXIgb3JpZ2luYWwsIGVudMOjbyBhXG4gICAqIGphbmVsYSBkZSB0ZW1wbyBlIG8gcmVxdWVzdCBpZCBuw6NvIHNlIHBlcmRlbSBubyBmaWxoby5cbiAgICpcbiAgICogRklYTyDDqSBsaXRlcmFsOiBvIGNvbnRleHRvIHBhc3NhZG8gZW0gY2FkYSBjaGFtYWRhIChgbG9nLndhcm4obXNnLCBjdHgpYClcbiAgICogZW50cmEgbmEgbGluaGEsIG1hcyBOw4NPIHNvYnJlc2NyZXZlIGVzdGFzIGNoYXZlcyDigJQgdmVyIGBsb2coKWAuXG4gICAqL1xuICBjaGlsZChjdHg6IFJlY29yZDxzdHJpbmcsIHVua25vd24+KTogTG9nZ2VyIHtcbiAgICBjb25zdCBkZXJpdmVkID0gbmV3IExvZ2dlcih0aGlzLmZuLCB7IC4uLnRoaXMuYm91bmQsIC4uLmN0eCB9KTtcbiAgICBkZXJpdmVkLnJlcXVlc3RJZCA9IHRoaXMucmVxdWVzdElkO1xuICAgIGRlcml2ZWQuc3RhcnRUaW1lID0gdGhpcy5zdGFydFRpbWU7XG4gICAgcmV0dXJuIGRlcml2ZWQ7XG4gIH1cblxuICBwcml2YXRlIGxvZyhsZXZlbDogTG9nTGV2ZWwsIG1lc3NhZ2U6IHN0cmluZywgY3R4PzogUmVjb3JkPHN0cmluZywgdW5rbm93bj4pIHtcbiAgICBjb25zdCBlbnRyeSA9IHtcbiAgICAgIGxldmVsLFxuICAgICAgZm46IHRoaXMuZm4sXG4gICAgICByaWQ6IHRoaXMucmVxdWVzdElkLFxuICAgICAgbXM6IERhdGUubm93KCkgLSB0aGlzLnN0YXJ0VGltZSxcbiAgICAgIG1zZzogbWVzc2FnZSxcbiAgICAgIC8vIE9yZGVtIGltcG9ydGE6IG8gY29udGV4dG8gRklYTyBkbyBsb2dnZXIgKFgwMzMg4oCUIGNhbXBhaWduX2lkL1xuICAgICAgLy8gcmVjaXBpZW50X2lkL2F0dGVtcHQgZG8gZGVzdGluYXTDoXJpbykgZW50cmEgREVQT0lTIGRvIGNvbnRleHRvIGRhXG4gICAgICAvLyBjaGFtYWRhIGUgbsOjbyBwb2RlIHNlciBzb2JyZXNjcml0byBwb3IgZWxlLiBDb20gYC4uLmN0eGAgcG9yIMO6bHRpbW8sXG4gICAgICAvLyBvIGF2aXNvIGRlIHF1YXJlbnRlbmEgZG8gbW90b3IgVGFsa1ggKHF1ZSByZXBldGUgYGF0dGVtcHRgIGNvbSBvIHZhbG9yXG4gICAgICAvLyBkbyBiYW5jbywgYSB0ZW50YXRpdmEgYW50ZXJpb3IpIGFwYWdhdmEgbyBgYXR0ZW1wdGAgZG8gbG9nZ2VyIGZpbGhvIGVcbiAgICAgIC8vIGEgbGluaGEgc2HDrWEgY29tIHVtYSB0ZW50YXRpdmEgZGlmZXJlbnRlIGRhcyBkZW1haXMgZG8gTUVTTU9cbiAgICAgIC8vIGRlc3RpbmF0w6FyaW8gKGl0ZW0gNDc1IC8gUjMtREVMVEEtMDEyKS5cbiAgICAgIC4uLmN0eCxcbiAgICAgIC4uLnRoaXMuYm91bmQsXG4gICAgfTtcbiAgICBjb25zdCBzZXJpYWxpemVkID0gSlNPTi5zdHJpbmdpZnkocmVkYWN0RG9jdW1lbnRvc1ZhbHVlKGVudHJ5KSk7XG4gICAgaWYgKGxldmVsID09PSAnZXJyb3InKSBjb25zb2xlLmVycm9yKHNlcmlhbGl6ZWQpO1xuICAgIGVsc2UgaWYgKGxldmVsID09PSAnd2FybicpIGNvbnNvbGUud2FybihzZXJpYWxpemVkKTtcbiAgICBlbHNlIGNvbnNvbGUubG9nKHNlcmlhbGl6ZWQpO1xuICB9XG5cbiAgZGVidWcobXNnOiBzdHJpbmcsIGN0eD86IFJlY29yZDxzdHJpbmcsIHVua25vd24+KSB7IHRoaXMubG9nKCdkZWJ1ZycsIG1zZywgY3R4KTsgfVxuICBpbmZvKG1zZzogc3RyaW5nLCBjdHg/OiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPikgeyB0aGlzLmxvZygnaW5mbycsIG1zZywgY3R4KTsgfVxuICB3YXJuKG1zZzogc3RyaW5nLCBjdHg/OiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPikgeyB0aGlzLmxvZygnd2FybicsIG1zZywgY3R4KTsgfVxuICBlcnJvcihtc2c6IHN0cmluZywgY3R4PzogUmVjb3JkPHN0cmluZywgdW5rbm93bj4pIHsgdGhpcy5sb2coJ2Vycm9yJywgbXNnLCBjdHgpOyB9XG5cbiAgLyoqIExvZyBmaW5hbCByZXNwb25zZSB3aXRoIGR1cmF0aW9uICovXG4gIGRvbmUoc3RhdHVzOiBudW1iZXIsIGN0eD86IFJlY29yZDxzdHJpbmcsIHVua25vd24+KSB7XG4gICAgdGhpcy5sb2coc3RhdHVzID49IDQwMCA/ICdlcnJvcicgOiAnaW5mbycsIGBjb21wbGV0ZWQgJHtzdGF0dXN9YCwge1xuICAgICAgc3RhdHVzLFxuICAgICAgZHVyYXRpb25NczogRGF0ZS5ub3coKSAtIHRoaXMuc3RhcnRUaW1lLFxuICAgICAgLi4uY3R4LFxuICAgIH0pO1xuICB9XG59XG5cbi8qKiBTZWN1cml0eSBoZWFkZXJzIGFwcGxpZWQgdG8gYWxsIHJlc3BvbnNlcyAqL1xuY29uc3QgU0VDVVJJVFlfSEVBREVSUzogUmVjb3JkPHN0cmluZywgc3RyaW5nPiA9IHtcbiAgJ1gtQ29udGVudC1UeXBlLU9wdGlvbnMnOiAnbm9zbmlmZicsXG4gICdYLUZyYW1lLU9wdGlvbnMnOiAnREVOWScsXG4gICdYLVhTUy1Qcm90ZWN0aW9uJzogJzE7IG1vZGU9YmxvY2snLFxuICAnUmVmZXJyZXItUG9saWN5JzogJ3N0cmljdC1vcmlnaW4td2hlbi1jcm9zcy1vcmlnaW4nLFxuICAnUGVybWlzc2lvbnMtUG9saWN5JzogJ2NhbWVyYT0oKSwgbWljcm9waG9uZT0oKSwgZ2VvbG9jYXRpb249KCknLFxuICAnU3RyaWN0LVRyYW5zcG9ydC1TZWN1cml0eSc6ICdtYXgtYWdlPTMxNTM2MDAwOyBpbmNsdWRlU3ViRG9tYWlucycsXG4gICdDYWNoZS1Db250cm9sJzogJ25vLXN0b3JlJyxcbiAgJ0NvbnRlbnQtU2VjdXJpdHktUG9saWN5LVJlcG9ydC1Pbmx5JzpcbiAgICBcImRlZmF1bHQtc3JjICdub25lJzsgc2NyaXB0LXNyYyAnbm9uZSc7IG9iamVjdC1zcmMgJ25vbmUnOyByZXBvcnQtdXJpIC9jc3AtcmVwb3J0XCIsXG59O1xuXG4vKiogQnVpbGQgQ09SUyArIHNlY3VyaXR5IGhlYWRlcnMgd2l0aCBvcmlnaW4gdmFsaWRhdGlvbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGdldENvcnNIZWFkZXJzKHJlcT86IFJlcXVlc3QpOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+IHtcbiAgY29uc3Qgb3JpZ2luID0gcmVxPy5oZWFkZXJzLmdldCgnb3JpZ2luJykgfHwgJyc7XG4gIGNvbnN0IGFsbG93ZWRPcmlnaW4gPSBpc0FsbG93ZWRPcmlnaW4ob3JpZ2luKSA/IG9yaWdpbiA6IEZBTExCQUNLX09SSUdJTjtcbiAgY29uc3QgcmVxdWVzdElkID0gcmVxPy5oZWFkZXJzLmdldCgneC1yZXF1ZXN0LWlkJykgfHwgY3J5cHRvLnJhbmRvbVVVSUQoKTtcbiAgcmV0dXJuIHtcbiAgICAuLi5TRUNVUklUWV9IRUFERVJTLFxuICAgICdBY2Nlc3MtQ29udHJvbC1BbGxvdy1PcmlnaW4nOiBhbGxvd2VkT3JpZ2luLFxuICAgICdBY2Nlc3MtQ29udHJvbC1BbGxvdy1NZXRob2RzJzogJ0dFVCwgUE9TVCwgUFVULCBQQVRDSCwgREVMRVRFLCBPUFRJT05TJyxcbiAgICAnQWNjZXNzLUNvbnRyb2wtQWxsb3ctSGVhZGVycyc6XG4gICAgICAnYXV0aG9yaXphdGlvbiwgeC1jbGllbnQtaW5mbywgYXBpa2V5LCBjb250ZW50LXR5cGUsIHgtYXBwLW5hbWUsIHgtYXBwLXZlcnNpb24sIHgtc3VwYWJhc2UtY2xpZW50LXBsYXRmb3JtLCB4LXN1cGFiYXNlLWNsaWVudC1wbGF0Zm9ybS12ZXJzaW9uLCB4LXN1cGFiYXNlLWNsaWVudC1ydW50aW1lLCB4LXN1cGFiYXNlLWNsaWVudC1ydW50aW1lLXZlcnNpb24sIHgtaHViLXNpZ25hdHVyZS0yNTYsIHgtc2lnbmF0dXJlLCB4LXdlYmhvb2stc2lnbmF0dXJlLCB4LWV2b2x1dGlvbi1zaWduYXR1cmUsIHgtY29udHJhY3QtdmVyc2lvbiwgeC1yZXF1ZXN0LWlkLCB4LWNvcnJlbGF0aW9uLWlkLCB0cmFjZXBhcmVudCcsXG4gICAgJ0FjY2Vzcy1Db250cm9sLUV4cG9zZS1IZWFkZXJzJzogJ3gtcmVxdWVzdC1pZCwgeC1jb3JyZWxhdGlvbi1pZCwgeC1kZWdyYWRlZCwgcmV0cnktYWZ0ZXInLFxuICAgICdBY2Nlc3MtQ29udHJvbC1NYXgtQWdlJzogJzg2NDAwJyxcbiAgICBWYXJ5OiAnT3JpZ2luJyxcbiAgICAnWC1SZXF1ZXN0LUlEJzogcmVxdWVzdElkLFxuICB9O1xufVxuXG4vKiogQGRlcHJlY2F0ZWQgVXNlIGdldENvcnNIZWFkZXJzKHJlcSkgZm9yIG9yaWdpbi12YWxpZGF0ZWQgQ09SUy4gS2VwdCBmb3IgYmFja3dhcmQgY29tcGF0LiAqL1xuZXhwb3J0IGNvbnN0IGNvcnNIZWFkZXJzID0gZ2V0Q29yc0hlYWRlcnMoKTtcblxuLyoqIFN0YW5kYXJkIEpTT04gZXJyb3IgcmVzcG9uc2UgKHdpdGggb3JpZ2luLXZhbGlkYXRlZCBDT1JTKS4gKi9cbmV4cG9ydCBmdW5jdGlvbiBlcnJvclJlc3BvbnNlKG1lc3NhZ2U6IHN0cmluZywgc3RhdHVzID0gNDAwLCByZXE/OiBSZXF1ZXN0LCByZXRyeUFmdGVyU2Vjb25kcz86IG51bWJlcikge1xuICBjb25zdCBoZWFkZXJzID0gcmVxID8gZ2V0Q29yc0hlYWRlcnMocmVxKSA6IGNvcnNIZWFkZXJzO1xuICBsZXQgYm9keSA9IG1lc3NhZ2U7XG4gIGlmIChzdGF0dXMgPj0gNTAwKSB7XG4gICAgY29uc29sZS5lcnJvcihKU09OLnN0cmluZ2lmeSh7IGxldmVsOiAnZXJyb3InLCBzb3VyY2U6ICdlZGdlJywgc3RhdHVzLCBtc2c6IG1lc3NhZ2UgfSkpO1xuICAgIGJvZHkgPSAnSW50ZXJuYWwgc2VydmVyIGVycm9yJztcbiAgfVxuICBjb25zdCByZXNwb25zZUhlYWRlcnM6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4gPSB7IC4uLmhlYWRlcnMsICdDb250ZW50LVR5cGUnOiAnYXBwbGljYXRpb24vanNvbicgfTtcbiAgLy8gRG8gbm90IGludmVudCBhIHJldHJ5IHdpbmRvdzogcmF0ZSBsaW1pdHMsIHByb3ZpZGVyIHRocm90dGxlcyBhbmQgZGFpbHlcbiAgLy8gcXVvdGFzIGhhdmUgZGlmZmVyZW50IHJlc2V0IHRpbWVzLiBBIGNhbGxlciBtYXkgcGFzcyBhIGtub3duIGR1cmF0aW9uLlxuICBpZiAoc3RhdHVzID09PSA0MjkgJiYgTnVtYmVyLmlzRmluaXRlKHJldHJ5QWZ0ZXJTZWNvbmRzKSAmJiByZXRyeUFmdGVyU2Vjb25kcyEgPj0gMCkge1xuICAgIHJlc3BvbnNlSGVhZGVyc1snUmV0cnktQWZ0ZXInXSA9IFN0cmluZyhNYXRoLmNlaWwocmV0cnlBZnRlclNlY29uZHMhKSk7XG4gIH1cbiAgcmV0dXJuIG5ldyBSZXNwb25zZShcbiAgICBKU09OLnN0cmluZ2lmeSh7IGVycm9yOiBib2R5IH0pLFxuICAgIHsgc3RhdHVzLCBoZWFkZXJzOiByZXNwb25zZUhlYWRlcnMgfVxuICApO1xufVxuXG4vKiogU2VyaWFsaXplcyBgZXJyYCBmb3Igc2VydmVyLXNpZGUgbG9nZ2luZyBvbmx5LiBJc29sYXRlcyBlcnIubWVzc2FnZSBhY2Nlc3NcbiAqIGZyb20gdGhlIFJlc3BvbnNlIGNvbnN0cnVjdGlvbiBzY29wZSBzbyBDb2RlUUwgdGFpbnQgYW5hbHlzaXMgZG9lcyBub3QgdHJhY2VcbiAqIGVyci5tZXNzYWdlIOKGkiBSZXNwb25zZSBib2R5IChqcy9zdGFjay10cmFjZS1leHBvc3VyZSkuICovXG5mdW5jdGlvbiBsb2dTZXJ2ZXJFcnJvcihlcnI6IHVua25vd24pOiB2b2lkIHtcbiAgY29uc3QgbXNnID0gZXJyIGluc3RhbmNlb2YgRXJyb3IgPyBlcnIubWVzc2FnZSA6IFN0cmluZyhlcnIpO1xuICBjb25zb2xlLmVycm9yKEpTT04uc3RyaW5naWZ5KHsgbGV2ZWw6ICdlcnJvcicsIHNvdXJjZTogJ2VkZ2UnLCBzdGF0dXM6IDUwMCwgbXNnIH0pKTtcbn1cblxuLyoqIFN0YW5kYXJkIEpTT04gNTAwIGVycm9yIHJlc3BvbnNlLiBMb2dzIHRoZSByZWFsIGVycm9yIHNlcnZlci1zaWRlOyBudW5jYSBleHDDtWVcbiAqIHN0YWNrIHRyYWNlIG91IGRldGFsaGVzIGludGVybm9zIGFvIGNsaWVudCAoZmVjaGEgQ29kZVFMIGpzL3N0YWNrLXRyYWNlLWV4cG9zdXJlKS5cbiAqIFVzZSBubyBsdWdhciBkZSBlcnJvclJlc3BvbnNlKGVyci5tZXNzYWdlLCA1MDAsIHJlcSkgZW0gdG9kb3Mgb3MgY2F0Y2ggZGUgNXh4LiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGludGVybmFsRXJyb3JSZXNwb25zZShlcnI6IHVua25vd24sIHJlcT86IFJlcXVlc3QpOiBSZXNwb25zZSB7XG4gIGNvbnN0IGhlYWRlcnMgPSByZXEgPyBnZXRDb3JzSGVhZGVycyhyZXEpIDogY29yc0hlYWRlcnM7XG4gIGxvZ1NlcnZlckVycm9yKGVycik7XG4gIHJldHVybiBuZXcgUmVzcG9uc2UoXG4gICAgSlNPTi5zdHJpbmdpZnkoeyBlcnJvcjogJ0ludGVybmFsIHNlcnZlciBlcnJvcicgfSksXG4gICAgeyBzdGF0dXM6IDUwMCwgaGVhZGVyczogeyAuLi5oZWFkZXJzLCAnQ29udGVudC1UeXBlJzogJ2FwcGxpY2F0aW9uL2pzb24nIH0gfVxuICApO1xufVxuXG4vKipcbiAqIENvbnRhZG9yIGRlIGRlZ3JhZGFjYW8gZXhwbGljaXRhIChDVC0xOSkuXG4gKlxuICogRXhpc3RlIHBvciB1bSBtb3Rpdm8gY29uY3JldG86IG8gbGltaXRhZG9yIGRhIGVkZ2UgZmFsaGEgQUJFUlRPIGRlIHByb3Bvc2l0byAob1xuICogY2F0YWxvZ28gbmFvIHBvZGUgY2FpciBwb3JxdWUgbyBjb250YWRvciBkZSByYXRlIGxpbWl0IGVzdGEgaW5kaXNwb25pdmVsKS4gTWFzXG4gKiBmYWlsLW9wZW4gc2lsZW5jaW9zbyBqYSBtYXNjYXJvdSB1bWEgbWVkaWNhbyBpbnRlaXJhIOKAlCBvIGxvZyByZWdpc3RyYXZhIG8gZXJybyBlIGFcbiAqIHJlc3Bvc3RhIGRldm9sdmlhIDIwMCwgZW50YW8gYSBsZWl0dXJhIGluZ2VudWEgZGl6aWEgXCJlc3RhIHR1ZG8gY2VydG9cIi4gUXVlbSBzYWJlXG4gKiBxdWUgZGVncmFkb3UgbWFyY2EgYXF1aSwgZSBganNvblJlc3BvbnNlYCBkZXZvbHZlIG8gdG90YWwgbm8gY2FiZWNhbGhvIGB4LWRlZ3JhZGVkYCxcbiAqIHBhcmEgcXVlIGEgZGVncmFkYWNhbyBuYW8gcGFzc2UgZW0gc2lsZW5jaW8gbnVtYSByZXNwb3N0YSAyMDAuXG4gKlxuICogQWRpdGl2byBwb3IgY29uc3RydWNhbzogc2VtIG5lbmh1bWEgbWFyY2FjYW8sIG5lbmh1bSBjYWJlY2FsaG8gbm92byBhcGFyZWNlIGUgbmVuaHVtYVxuICogb3V0cmEgZnVuY2FvIHF1ZSB1c2EgYGpzb25SZXNwb25zZWAgbXVkYSBkZSBjb21wb3J0YW1lbnRvLlxuICovXG5jb25zdCBkZWdyYWRhY29lcyA9IG5ldyBNYXA8c3RyaW5nLCBudW1iZXI+KCk7XG5cbi8qKiBNYXJjYSB1bWEgZGVncmFkYWNhbyBub21lYWRhIChleC46ICdyYXRlX2xpbWl0X3N0b3JlX3VuYXZhaWxhYmxlJykuICovXG5leHBvcnQgZnVuY3Rpb24gbWFya0RlZ3JhZGVkKG1vdGl2bzogc3RyaW5nKTogdm9pZCB7XG4gIGRlZ3JhZGFjb2VzLnNldChtb3Rpdm8sIChkZWdyYWRhY29lcy5nZXQobW90aXZvKSA/PyAwKSArIDEpO1xufVxuXG4vKiogVG90YWwgZGUgZGVncmFkYWNvZXMgbWFyY2FkYXMgbmVzdGUgaXNvbGF0ZSwgcG9yIG1vdGl2byAocGFyYSB0ZXN0ZXMgZSBkaWFnbm9zdGljbykuICovXG5leHBvcnQgZnVuY3Rpb24gZGVncmFkZWRDb3VudGVycygpOiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+IHtcbiAgcmV0dXJuIE9iamVjdC5mcm9tRW50cmllcyhkZWdyYWRhY29lcyk7XG59XG5cbi8qKiBaZXJhIG8gY29udGFkb3Ig4oCUIHVzYWRvIHBlbG9zIHRlc3RlcyBwYXJhIGlzb2xhciBjZW5hcmlvcy4gKi9cbmV4cG9ydCBmdW5jdGlvbiByZXNldERlZ3JhZGVkKCk6IHZvaWQge1xuICBkZWdyYWRhY29lcy5jbGVhcigpO1xufVxuXG4vKiogU3RhbmRhcmQgSlNPTiBzdWNjZXNzIHJlc3BvbnNlICh3aXRoIG9yaWdpbi12YWxpZGF0ZWQgQ09SUykgKi9cbmV4cG9ydCBmdW5jdGlvbiBqc29uUmVzcG9uc2UoZGF0YTogdW5rbm93biwgc3RhdHVzID0gMjAwLCByZXE/OiBSZXF1ZXN0KSB7XG4gIGNvbnN0IGhlYWRlcnMgPSByZXEgPyBnZXRDb3JzSGVhZGVycyhyZXEpIDogY29yc0hlYWRlcnM7XG4gIGNvbnN0IGRlZ3JhZGFkbzogUmVjb3JkPHN0cmluZywgc3RyaW5nPiA9XG4gICAgZGVncmFkYWNvZXMuc2l6ZSA+IDBcbiAgICAgID8ge1xuICAgICAgICAgICd4LWRlZ3JhZGVkJzogWy4uLmRlZ3JhZGFjb2VzLmVudHJpZXMoKV0ubWFwKChbbW90aXZvLCB0b3RhbF0pID0+IGAke21vdGl2b309JHt0b3RhbH1gKS5qb2luKCc7JyksXG4gICAgICAgIH1cbiAgICAgIDoge307XG4gIHJldHVybiBuZXcgUmVzcG9uc2UoXG4gICAgSlNPTi5zdHJpbmdpZnkoZGF0YSksXG4gICAgeyBzdGF0dXMsIGhlYWRlcnM6IHsgLi4uaGVhZGVycywgJ0NvbnRlbnQtVHlwZSc6ICdhcHBsaWNhdGlvbi9qc29uJywgLi4uZGVncmFkYWRvIH0gfVxuICApO1xufVxuXG4vKiogSGFuZGxlIENPUlMgcHJlZmxpZ2h0IHdpdGggb3JpZ2luIHZhbGlkYXRpb24gKi9cbmV4cG9ydCBmdW5jdGlvbiBoYW5kbGVDb3JzKHJlcTogUmVxdWVzdCk6IFJlc3BvbnNlIHwgbnVsbCB7XG4gIGlmIChyZXEubWV0aG9kID09PSAnT1BUSU9OUycpIHtcbiAgICByZXR1cm4gbmV3IFJlc3BvbnNlKG51bGwsIHsgaGVhZGVyczogZ2V0Q29yc0hlYWRlcnMocmVxKSB9KTtcbiAgfVxuICByZXR1cm4gbnVsbDtcbn1cblxuLyoqIFNhbml0aXplIHN0cmluZyBpbnB1dCDigJQgc3RyaXAgY29udHJvbCBjaGFycywgdHJpbSwgZW5mb3JjZSBtYXggbGVuZ3RoICovXG5leHBvcnQgZnVuY3Rpb24gc2FuaXRpemVTdHJpbmcoaW5wdXQ6IHVua25vd24sIG1heExlbmd0aCA9IDEwMDAwKTogc3RyaW5nIHwgbnVsbCB7XG4gIGlmICh0eXBlb2YgaW5wdXQgIT09ICdzdHJpbmcnKSByZXR1cm4gbnVsbDtcbiAgLy8gUmVtb3ZlIGNvbnRyb2wgY2hhcmFjdGVycyBleGNlcHQgbmV3bGluZXMvdGFic1xuICAvLyBlc2xpbnQtZGlzYWJsZS1uZXh0LWxpbmUgbm8tY29udHJvbC1yZWdleFxuICBjb25zdCBjbGVhbmVkID0gaW5wdXQucmVwbGFjZSgvW1xceDAwLVxceDA4XFx4MEJcXHgwQ1xceDBFLVxceDFGXFx4N0ZdL2csICcnKS50cmltKCk7XG4gIHJldHVybiBjbGVhbmVkLmxlbmd0aCA+IDAgPyBjbGVhbmVkLnNsaWNlKDAsIG1heExlbmd0aCkgOiBudWxsO1xufVxuXG4vKiogVmFsaWRhdGUgVVVJRCBmb3JtYXQgKi9cbmV4cG9ydCBmdW5jdGlvbiBpc1ZhbGlkVVVJRCh2YWx1ZTogdW5rbm93bik6IGJvb2xlYW4ge1xuICBpZiAodHlwZW9mIHZhbHVlICE9PSAnc3RyaW5nJykgcmV0dXJuIGZhbHNlO1xuICByZXR1cm4gL15bMC05YS1mXXs4fS1bMC05YS1mXXs0fS1bMC05YS1mXXs0fS1bMC05YS1mXXs0fS1bMC05YS1mXXsxMn0kL2kudGVzdCh2YWx1ZSk7XG59XG5cbi8qKiBJbi1tZW1vcnkgcmF0ZSBsaW1pdGVyIChwZXItaXNvbGF0ZSwgcmVzZXRzIG9uIGNvbGQgc3RhcnQpIHdpdGggYXV0by1jbGVhbnVwICovXG5jb25zdCByYXRlTGltaXRNYXAgPSBuZXcgTWFwPHN0cmluZywgeyBjb3VudDogbnVtYmVyOyByZXNldEF0OiBudW1iZXIgfT4oKTtcbmxldCBsYXN0Q2xlYW51cCA9IERhdGUubm93KCk7XG5cbmZ1bmN0aW9uIGNsZWFudXBSYXRlTGltaXRNYXAoKSB7XG4gIGNvbnN0IG5vdyA9IERhdGUubm93KCk7XG4gIGlmIChub3cgLSBsYXN0Q2xlYW51cCA8IDYwXzAwMCkgcmV0dXJuO1xuICBsYXN0Q2xlYW51cCA9IG5vdztcbiAgZm9yIChjb25zdCBba2V5LCBlbnRyeV0gb2YgcmF0ZUxpbWl0TWFwKSB7XG4gICAgaWYgKG5vdyA+IGVudHJ5LnJlc2V0QXQpIHJhdGVMaW1pdE1hcC5kZWxldGUoa2V5KTtcbiAgfVxufVxuXG5leHBvcnQgZnVuY3Rpb24gY2hlY2tSYXRlTGltaXQoXG4gIGtleTogc3RyaW5nLFxuICBtYXhSZXF1ZXN0cyA9IDMwLFxuICB3aW5kb3dNcyA9IDYwXzAwMFxuKTogeyBhbGxvd2VkOiBib29sZWFuOyByZW1haW5pbmc6IG51bWJlciB9IHtcbiAgY2xlYW51cFJhdGVMaW1pdE1hcCgpO1xuICBjb25zdCBub3cgPSBEYXRlLm5vdygpO1xuICBjb25zdCBlbnRyeSA9IHJhdGVMaW1pdE1hcC5nZXQoa2V5KTtcblxuICBpZiAoIWVudHJ5IHx8IG5vdyA+IGVudHJ5LnJlc2V0QXQpIHtcbiAgICByYXRlTGltaXRNYXAuc2V0KGtleSwgeyBjb3VudDogMSwgcmVzZXRBdDogbm93ICsgd2luZG93TXMgfSk7XG4gICAgcmV0dXJuIHsgYWxsb3dlZDogdHJ1ZSwgcmVtYWluaW5nOiBtYXhSZXF1ZXN0cyAtIDEgfTtcbiAgfVxuXG4gIGVudHJ5LmNvdW50Kys7XG4gIGNvbnN0IHJlbWFpbmluZyA9IE1hdGgubWF4KDAsIG1heFJlcXVlc3RzIC0gZW50cnkuY291bnQpO1xuICByZXR1cm4geyBhbGxvd2VkOiBlbnRyeS5jb3VudCA8PSBtYXhSZXF1ZXN0cywgcmVtYWluaW5nIH07XG59XG5cbmludGVyZmFjZSBSYXRlTGltaXRScGNDbGllbnQge1xuICBycGM6IChcbiAgICBmbjogc3RyaW5nLFxuICAgIGFyZ3M6IFJlY29yZDxzdHJpbmcsIHVua25vd24+XG4gICkgPT4gUHJvbWlzZUxpa2U8eyBkYXRhOiB1bmtub3duOyBlcnJvcjogdW5rbm93biB9Pjtcbn1cbmxldCBzZXJ2aWNlQ2xpZW50UHJvbWlzZTogUHJvbWlzZTxSYXRlTGltaXRScGNDbGllbnQ+IHwgbnVsbCA9IG51bGw7XG4vKiogRGVzY2FydGEgbyBjbGllbnQgc2VydmljZS1yb2xlIGRvIGxpbWl0ZXIgZW0gY2FjaGUg4oCUIHVzYWRvIHBlbG9zIHRlc3RlcyBwYXJhXG4gKiBpc29sYXIgY2VuYXJpb3Mgbm8gbWVzbW8gcHJvY2Vzc28gYGRlbm8gdGVzdGAgKHVtIGNsaWVudCBjcmlhZG8gY29tIG8gZW52IGRlXG4gKiBvdXRybyBhcnF1aXZvIHNvYnJldml2ZXJpYSBhbyBzYXZlL3Jlc3RvcmUgZGUgZW52KS4gTnVuY2EgY2hhbWFkbyBlbSBwcm9kLiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHJlc2V0UmF0ZUxpbWl0U2VydmljZUNsaWVudCgpOiB2b2lkIHtcbiAgc2VydmljZUNsaWVudFByb21pc2UgPSBudWxsO1xufVxuZnVuY3Rpb24gZ2V0U2VydmljZUNsaWVudCgpOiBQcm9taXNlPFJhdGVMaW1pdFJwY0NsaWVudD4ge1xuICBpZiAoIXNlcnZpY2VDbGllbnRQcm9taXNlKSB7XG4gICAgc2VydmljZUNsaWVudFByb21pc2UgPSBpbXBvcnQoXCJucG06QHN1cGFiYXNlL3N1cGFiYXNlLWpzQDIuODcuMVwiKS50aGVuKCh7IGNyZWF0ZUNsaWVudCB9KSA9PlxuICAgICAgY3JlYXRlQ2xpZW50KHJlcXVpcmVFbnYoXCJTVVBBQkFTRV9VUkxcIiksIHJlcXVpcmVFbnYoXCJTVVBBQkFTRV9TRVJWSUNFX1JPTEVfS0VZXCIpLCB7XG4gICAgICAgIGF1dGg6IHsgcGVyc2lzdFNlc3Npb246IGZhbHNlIH0sXG4gICAgICB9KVxuICAgICkuY2F0Y2goKGVycikgPT4ge1xuICAgICAgc2VydmljZUNsaWVudFByb21pc2UgPSBudWxsO1xuICAgICAgdGhyb3cgZXJyO1xuICAgIH0pO1xuICB9XG4gIHJldHVybiBzZXJ2aWNlQ2xpZW50UHJvbWlzZTtcbn1cblxuLyoqXG4gKiBDb250ZXh0byBvcGNpb25hbCBkZSB1bWEgY2hhbWFkYSBhIGBlbmZvcmNlUmF0ZUxpbWl0YCwgdXNhZG8gU8OTIHBhcmEgcmVnaXN0cmFyXG4gKiBhIG5lZ2HDp8OjbyBlbSBgcmF0ZV9saW1pdF9sb2dzYCAoY2FydMOjbyB0XzZhMDg0NDZjKS4gU2VtIGVsZSBhaW5kYSBncmF2YSwgY29tIG9cbiAqIHF1ZSBkw6EgcGFyYSBkZXJpdmFyIChgZW5kcG9pbnRgID0gcHJlZml4byBkYSBjaGF2ZSwgYGlwYCA9IFwidW5rbm93blwiKTsgY29tXG4gKiBgcmVxYCBvIHJlZ2lzdHJvIGZpY2EgY29tcGxldG8gKElQIHJlYWwsIHBhw61zIGRvIGhlYWRlciBjb25macOhdmVsLCB1c2VyLWFnZW50KS5cbiAqIE8gYHdyaXRlcmAgw6kgaW5qZXTDoXZlbCBwYXJhIHRlc3RlLlxuICovXG5leHBvcnQgaW50ZXJmYWNlIEVuZm9yY2VSYXRlTGltaXRDb250ZXh0IHtcbiAgcmVxPzogUmVxdWVzdDtcbiAgZW5kcG9pbnQ/OiBzdHJpbmc7XG4gIGlwPzogc3RyaW5nO1xuICBjb3VudHJ5Pzogc3RyaW5nIHwgbnVsbDtcbiAgdXNlckFnZW50Pzogc3RyaW5nIHwgbnVsbDtcbiAgd3JpdGVyPzogUmF0ZUxpbWl0TG9nV3JpdGVyO1xuICAvKipcbiAgICogQ2xpZW50IGRhIFJQQyBgY29uc3VtZV9yYXRlX2xpbWl0YCBpbmpldMOhdmVsIChwYWRyw6NvOiBzZXJ2aWNlX3JvbGUgZG9cbiAgICogYGdldFNlcnZpY2VDbGllbnRgKS4gU8OzIHBhcmEgdGVzdGUgb2ZmbGluZSBkbyByYW1vIHBlcnNpc3RlbnRlLlxuICAgKi9cbiAgY29uc3VtZVJwYz86IFJhdGVMaW1pdFJwY0NsaWVudDtcbn1cblxuLyoqXG4gKiBFbmRwb2ludCBjYW7DtG5pY28gZGVyaXZhZG8gZGEgY2hhdmUgZG8gbGltaXRlciBxdWFuZG8gbyBjaGFtYWRvciBuw6NvIHBhc3NhIG9cbiAqIGByZXFgLiBUb2RhcyBhcyBjaGF2ZXMgZGUgYGVuZm9yY2VSYXRlTGltaXRgIG5hc2NlbSBjb21vIGA8ZnVuw6fDo28+Oi4uLmBcbiAqIChleC46IGBhdXRoLWxvZ2luLWVtYWlsOjxlbWFpbD5gKSwgZW50w6NvIG8gcHJlZml4byBhbnRlcyBkbyBwcmltZWlybyBgOmAgw6lcbiAqIGVzdMOhdmVsIGUgTsODTyB2ZW0gZG8gY2xpZW50ZS4gU2VtIHByZWZpeG8sIGNhaSBlbSBcInVua25vd25cIi5cbiAqL1xuZnVuY3Rpb24gZW5kcG9pbnRGcm9tUmF0ZUxpbWl0S2V5KGtleTogc3RyaW5nKTogc3RyaW5nIHtcbiAgY29uc3QgcHJlZml4ID0ga2V5LnNwbGl0KFwiOlwiLCAxKVswXT8udHJpbSgpO1xuICByZXR1cm4gcHJlZml4IHx8IFwidW5rbm93blwiO1xufVxuXG4vKipcbiAqIFJlZ2lzdHJhIChmaXJlLWFuZC1mb3JnZXQsIGJlc3QtZWZmb3J0KSB1bWEgbmVnYcOnw6NvIGRlIHJhdGUgbGltaXQgKDQyOSkgZW1cbiAqIGByYXRlX2xpbWl0X2xvZ3NgLiBOdW5jYSBhdHJhc2EgbmVtIGRlcnJ1YmEgYSByZXNwb3N0YTogYHNjaGVkdWxlUmF0ZUxpbWl0RGVuaWFsYFxuICogbsOjbyDDqSBhZ3VhcmRhZG8uXG4gKi9cbmZ1bmN0aW9uIHJlY29yZFJhdGVMaW1pdERlbmlhbEZvcihcbiAga2V5OiBzdHJpbmcsXG4gIG1heFJlcXVlc3RzOiBudW1iZXIsXG4gIGN0eDogRW5mb3JjZVJhdGVMaW1pdENvbnRleHQsXG4pOiB2b2lkIHtcbiAgY29uc3QgcmVxID0gY3R4LnJlcTtcbiAgY29uc3Qgd3JpdGVyID0gY3R4LndyaXRlciA/PyByZWNvcmRSYXRlTGltaXREZW5pYWw7XG4gIHNjaGVkdWxlUmF0ZUxpbWl0RGVuaWFsKHdyaXRlciwge1xuICAgIGlwOiBjdHguaXAgPz8gKHJlcSA/IGdldENsaWVudElQKHJlcSkgOiBcInVua25vd25cIiksXG4gICAgZW5kcG9pbnQ6IGN0eC5lbmRwb2ludCA/PyAocmVxID8gY2Fub25pY2FsRW5kcG9pbnRGcm9tVXJsKHJlcSkgOiBlbmRwb2ludEZyb21SYXRlTGltaXRLZXkoa2V5KSksXG4gICAgY291bnRyeTogY3R4LmNvdW50cnkgPz8gKHJlcSA/IGV4dHJhY3RDb3VudHJ5Q29kZShyZXEpIDogbnVsbCksXG4gICAgdXNlckFnZW50OiBjdHgudXNlckFnZW50ID8/IChyZXEgPyByZXEuaGVhZGVycy5nZXQoXCJ1c2VyLWFnZW50XCIpIDogbnVsbCksXG4gICAgLy8gTyBsaW1pdGUgYXRpbmdpZG8gw6kgZGV0ZXJtaW7DrXN0aWNvIChjb25maWcpLCBuw6NvIHVtYSBjb250YWdlbSBhZGl2aW5oYWRhLlxuICAgIHJlcXVlc3RDb3VudDogbWF4UmVxdWVzdHMsXG4gICAgYmxvY2tlZDogdHJ1ZSxcbiAgfSk7XG59XG5cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBlbmZvcmNlUmF0ZUxpbWl0KFxuICBrZXk6IHN0cmluZyxcbiAgbWF4UmVxdWVzdHMgPSAzMCxcbiAgd2luZG93TXMgPSA2MF8wMDAsXG4gIGN0eDogRW5mb3JjZVJhdGVMaW1pdENvbnRleHQgPSB7fVxuKTogUHJvbWlzZTx7IGFsbG93ZWQ6IGJvb2xlYW47IHJlbWFpbmluZzogbnVtYmVyOyBwZXJzaXN0ZW50OiBib29sZWFuOyB1bmF2YWlsYWJsZT86IGJvb2xlYW4gfT4ge1xuICBjb25zdCBsb2NhbCA9IGNoZWNrUmF0ZUxpbWl0KGtleSwgbWF4UmVxdWVzdHMsIHdpbmRvd01zKTtcbiAgaWYgKCFsb2NhbC5hbGxvd2VkKSB7XG4gICAgcmVjb3JkUmF0ZUxpbWl0RGVuaWFsRm9yKGtleSwgbWF4UmVxdWVzdHMsIGN0eCk7XG4gICAgcmV0dXJuIHsgLi4ubG9jYWwsIHBlcnNpc3RlbnQ6IGZhbHNlIH07XG4gIH1cbiAgdHJ5IHtcbiAgICBjb25zdCBjbGllbnQgPSBjdHguY29uc3VtZVJwYyA/PyBhd2FpdCBnZXRTZXJ2aWNlQ2xpZW50KCk7XG4gICAgY29uc3QgeyBkYXRhLCBlcnJvciB9ID0gYXdhaXQgY2xpZW50LnJwYyhcImNvbnN1bWVfcmF0ZV9saW1pdFwiLCB7XG4gICAgICBwX2tleToga2V5LFxuICAgICAgcF9tYXg6IG1heFJlcXVlc3RzLFxuICAgICAgcF93aW5kb3dfc2Vjb25kczogTWF0aC5tYXgoMSwgTWF0aC5jZWlsKHdpbmRvd01zIC8gMTAwMCkpLFxuICAgIH0pO1xuICAgIGlmIChlcnJvcikgdGhyb3cgZXJyb3I7XG4gICAgY29uc3Qgcm93ID0gKEFycmF5LmlzQXJyYXkoZGF0YSkgPyBkYXRhWzBdIDogZGF0YSkgYXMgeyBhbGxvd2VkPzogdW5rbm93bjsgcmVtYWluaW5nPzogdW5rbm93biB9IHwgbnVsbDtcbiAgICBpZiAoIXJvdyB8fCB0eXBlb2Ygcm93LmFsbG93ZWQgIT09IFwiYm9vbGVhblwiKSB7XG4gICAgICAvLyBBIFJQQyByZXNwb25kZXUsIG1hcyBzZW0gbyBjb250cmF0byBlc3BlcmFkbzogbyBjb250YWRvciBwZXJzaXN0ZW50ZSBuw6NvXG4gICAgICAvLyB2YWxlLiBNYXJjYSBgdW5hdmFpbGFibGVgIHBhcmEgcXVlbSBwcmVjaXNhIGZhbGhhciBGRUNIQURPIChhdXRoLWxvZ2luKSxcbiAgICAgIC8vIHNlbSBtdWRhciBvIGNvbXBvcnRhbWVudG8gZGUgcXVlbSBhY2VpdGEgbyBmYWxsYmFjayBsb2NhbC5cbiAgICAgIHJldHVybiB7IC4uLmxvY2FsLCBwZXJzaXN0ZW50OiBmYWxzZSwgdW5hdmFpbGFibGU6IHRydWUgfTtcbiAgICB9XG4gICAgaWYgKCFyb3cuYWxsb3dlZCkgcmVjb3JkUmF0ZUxpbWl0RGVuaWFsRm9yKGtleSwgbWF4UmVxdWVzdHMsIGN0eCk7XG4gICAgcmV0dXJuIHtcbiAgICAgIGFsbG93ZWQ6IHJvdy5hbGxvd2VkLFxuICAgICAgcmVtYWluaW5nOiB0eXBlb2Ygcm93LnJlbWFpbmluZyA9PT0gXCJudW1iZXJcIiA/IHJvdy5yZW1haW5pbmcgOiAwLFxuICAgICAgcGVyc2lzdGVudDogdHJ1ZSxcbiAgICB9O1xuICB9IGNhdGNoIChlcnIpIHtcbiAgICBjb25zb2xlLndhcm4oXCJbcmF0ZS1saW1pdF0gbGltaXRlciBwZXJzaXN0ZW50ZSBpbmRpc3Bvbml2ZWw7IHVzYW5kbyBjb250YWRvciBsb2NhbDpcIiwgU3RyaW5nKGVycikpO1xuICAgIHJldHVybiB7IC4uLmxvY2FsLCBwZXJzaXN0ZW50OiBmYWxzZSwgdW5hdmFpbGFibGU6IHRydWUgfTtcbiAgfVxufVxuXG4vKiogRXh0cmFjdCBjbGllbnQgSVAgZnJvbSByZXF1ZXN0IGZvciByYXRlIGxpbWl0aW5nLiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGdldENsaWVudElQKHJlcTogUmVxdWVzdCk6IHN0cmluZyB7XG4gIGNvbnN0IHhmZiA9IHJlcS5oZWFkZXJzLmdldCgneC1mb3J3YXJkZWQtZm9yJyk7XG4gIGlmICh4ZmYpIHtcbiAgICBjb25zdCBwYXJ0cyA9IHhmZi5zcGxpdCgnLCcpO1xuICAgIGNvbnN0IHJpZ2h0bW9zdCA9IHBhcnRzW3BhcnRzLmxlbmd0aCAtIDFdPy50cmltKCk7XG4gICAgaWYgKHJpZ2h0bW9zdCkgcmV0dXJuIHJpZ2h0bW9zdDtcbiAgfVxuICByZXR1cm4gcmVxLmhlYWRlcnMuZ2V0KCd4LXJlYWwtaXAnKSB8fCAndW5rbm93bic7XG59XG5cbi8qKiBHZXQgcmVxdWlyZWQgZW52IHZhciBvciB0aHJvdyAqL1xuZXhwb3J0IGZ1bmN0aW9uIHJlcXVpcmVFbnYobmFtZTogc3RyaW5nKTogc3RyaW5nIHtcbiAgY29uc3QgdmFsdWUgPSBEZW5vLmVudi5nZXQobmFtZSk7XG4gIGlmICghdmFsdWUpIHtcbiAgICB0aHJvdyBuZXcgRXJyb3IoYCR7bmFtZX0gaXMgbm90IGNvbmZpZ3VyZWRgKTtcbiAgfVxuICByZXR1cm4gdmFsdWU7XG59XG5cbi8qKiBSZXN1bHRhZG8gZGUgYGF1dGguZ2V0VXNlcigpYCAoZXN0cnV0dXJhbCDigJQgbsOjbyBhY29wbGEgYSB1bWEgdmVyc8OjbyBkbyBzdXBhYmFzZS1qcykuICovXG5leHBvcnQgdHlwZSBBdXRoVXNlclJlc3VsdCA9IHtcbiAgZGF0YTogeyB1c2VyOiB7IGlkOiBzdHJpbmcgfSB8IG51bGwgfSB8IG51bGw7XG4gIGVycm9yOiB1bmtub3duO1xufTtcblxuLyoqIFJlc3VsdGFkbyBkYSBsZWl0dXJhIGRlIGBwcm9maWxlcy5pc19hY3RpdmVgIChlc3RydXR1cmFsOyB0ZXN0w6F2ZWwgb2ZmbGluZSkuICovXG5leHBvcnQgdHlwZSBQcm9maWxlQWN0aXZlUmVzdWx0ID0ge1xuICBkYXRhOiB7IGlzX2FjdGl2ZTogYm9vbGVhbiB8IG51bGwgfSB8IG51bGw7XG4gIGVycm9yOiB1bmtub3duO1xufTtcblxuLyoqIExlaXR1cmEgZGUgYHByb2ZpbGVzLmlzX2FjdGl2ZWAgcGVsbyBgdXNlcl9pZGAgZG8gdXN1w6FyaW8gYXV0ZW50aWNhZG8uICovXG5leHBvcnQgdHlwZSBQcm9maWxlQWN0aXZlTG9va3VwID0gKHVzZXJJZDogc3RyaW5nKSA9PiBQcm9taXNlTGlrZTxQcm9maWxlQWN0aXZlUmVzdWx0PjtcblxuLyoqXG4gKiBEZWZhdWx0IGRlIHByb2R1w6fDo286IHJlc29sdmUgYHByb2ZpbGVzLmlzX2FjdGl2ZWAgcG9yIGB1c2VyX2lkYCAoaWd1YWxkYWRlXG4gKiBFWEFUQSBlbSBgcHJvZmlsZXMudXNlcl9pZGAsIMOtbmRpY2UgVU5JUVVFIE5PVCBOVUxMIGUgbyBNRVNNTyBpZCBkZVxuICogYGF1dGgudXNlcnNgKS4gTnVuY2EgcG9yIGBwcm9maWxlcy5lbWFpbGAgKG51bGxhYmxlLCBzZW0gVU5JUVVFIGdhcmFudGlkbykgbmVtXG4gKiBwb3IgYGlsaWtlYCAoY3VyaW5nYSBkbyBQb3N0Z1JFU1QpLiBPIGNhc3QgcGFyYSBvIGJ1aWxkZXIgZG8gc3VwYWJhc2UtanMgw6lcbiAqIGxvY2FsIGUgaW50ZW5jaW9uYWw6IGV4cG9yIG8gYnVpbGRlciBuYSBhc3NpbmF0dXJhIGVzdG91cmEgYSBpbnN0YW5jaWHDp8OjbyBkZVxuICogdGlwb3MgKFRTMjU4OSkuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBwcm9maWxlQWN0aXZlRnJvbShjbGllbnQ6IFJhdGVMaW1pdFJwY0NsaWVudCk6IFByb2ZpbGVBY3RpdmVMb29rdXAge1xuICBjb25zdCBjID0gY2xpZW50IGFzIHVua25vd24gYXMge1xuICAgIGZyb20odGFibGU6IHN0cmluZyk6IHtcbiAgICAgIHNlbGVjdChjb2x1bW5zOiBzdHJpbmcpOiB7XG4gICAgICAgIGVxKGNvbHVtbjogc3RyaW5nLCB2YWx1ZTogc3RyaW5nKToge1xuICAgICAgICAgIG1heWJlU2luZ2xlKCk6IFByb21pc2VMaWtlPFByb2ZpbGVBY3RpdmVSZXN1bHQ+O1xuICAgICAgICB9O1xuICAgICAgfTtcbiAgICB9O1xuICB9O1xuICByZXR1cm4gKHVzZXJJZDogc3RyaW5nKSA9PlxuICAgIGMuZnJvbShcInByb2ZpbGVzXCIpLnNlbGVjdChcImlzX2FjdGl2ZVwiKS5lcShcInVzZXJfaWRcIiwgdXNlcklkKS5tYXliZVNpbmdsZSgpO1xufVxuXG4vKipcbiAqIERlcGVuZMOqbmNpYXMgaW5qZXTDoXZlaXMgZGUgYHJlcXVpcmVBdXRoYCAocGFyYSB0ZXN0ZSBvZmZsaW5lKS4gRW0gcHJvZHXDp8Ojb1xuICogZmljYW0gYXVzZW50ZXMgZSBgcmVxdWlyZUF1dGhgIHVzYSBvIGNhbWluaG8gcmVhbCAoZXNtLnNoICsgZW52ICsgc2VydmljZV9yb2xlKS5cbiAqL1xuZXhwb3J0IGludGVyZmFjZSBSZXF1aXJlQXV0aE9wdGlvbnMge1xuICAvKiogVmFsaWRhIG8gYmVhcmVyIGUgZGV2b2x2ZSBvIHVzdcOhcmlvIChvdSBlcnJvKS4gSW5qZWN0YWJsZSBwLyB0ZXN0YXIgc2VtIGVzbS5zaC9EZW5vLmVudi4gKi9cbiAgZ2V0VXNlcj86IChhdXRoSGVhZGVyOiBzdHJpbmcpID0+IFByb21pc2VMaWtlPEF1dGhVc2VyUmVzdWx0PjtcbiAgLyoqIENsaWVudCBzZXJ2aWNlX3JvbGUgcC8gYSBwb2zDrXRpY2EgZGUgcmVkZSAoUjItQVVUSC0wMjIpLiBJbmplY3RhYmxlIHAvIHRlc3RlLiAqL1xuICBwb2xpY3lScGM/OiBOZXR3b3JrUG9saWN5UnBjQ2xpZW50O1xuICAvKiogT2J0w6ltIG8gY2xpZW50IGRlIHBvbMOtdGljYSBxdWFuZG8gYHBvbGljeVJwY2AgbsOjbyDDqSBpbmpldGFkbyAocGFkcsOjbzogb1xuICAgKiAgY2xpZW50IHNlcnZpY2Vfcm9sZSBjb21wYXJ0aWxoYWRvIGRlIGBnZXRTZXJ2aWNlQ2xpZW50YCkuIEluamVjdGFibGUgcC9cbiAgICogIHRlc3RhciBhIGZhbGhhIGRlIENSSUHDh8ODTyBkbyBjbGllbnQgc2VtIHRvY2FyIHJlZGUvZW52IHJlYWwuICovXG4gIHBvbGljeVJwY0ZhY3Rvcnk/OiAoKSA9PiBQcm9taXNlTGlrZTxOZXR3b3JrUG9saWN5UnBjQ2xpZW50PjtcbiAgLyoqIEZhbGxiYWNrIGRlIHJhdGUgbGltaXQgcXVhbmRvIGEgUlBDIG7Do28gdGVtIHJlZ3JhIHAvIG8gZW5kcG9pbnQgKG3DoXhpbW9zIGF0dWFpcykuICovXG4gIGRlZmF1bHRNYXhSZXF1ZXN0cz86IG51bWJlcjtcbiAgZGVmYXVsdFdpbmRvd1NlY29uZHM/OiBudW1iZXI7XG4gIC8qKiBMZWl0dXJhIGRlIGBwcm9maWxlcy5pc19hY3RpdmVgIGRvIHVzdcOhcmlvIGF1dGVudGljYWRvIChSMi1BVVRILTAwNCkuXG4gICAqICBJbmplY3RhYmxlIHAvIHRlc3RlOyBhdXNlbnRlIGVtIHByb2R1w6fDo28gPSBjbGllbnQgc2VydmljZV9yb2xlIHJlYWwuICovXG4gIGdldFByb2ZpbGVBY3RpdmU/OiBQcm9maWxlQWN0aXZlTG9va3VwO1xuICAvKiogV3JpdGVyIGRlIG5lZ2HDp8O1ZXMgZGUgcmF0ZSBsaW1pdCBpbmpldMOhdmVsIHAvIHRlc3RlIChwYWRyw6NvOiBgcmVjb3JkUmF0ZUxpbWl0RGVuaWFsYCkuICovXG4gIHJhdGVMaW1pdExvZ1dyaXRlcj86IFJhdGVMaW1pdExvZ1dyaXRlcjtcbn1cblxuLyoqXG4gKiBFbmRwb2ludCBjYW7DtG5pY28gZGVyaXZhZG8gZGUgZm9ybWEgZXN0w6F2ZWwgZGEgVVJMIGRhIEVkZ2UgRnVuY3Rpb25cbiAqIChSMi1BVVRILTAyMiAvIDI3LjMpLiBBIHJvdGEgZG8gZ2F0ZXdheSBTdXBhYmFzZSDDqSBgL2Z1bmN0aW9ucy92MS88bm9tZT5gXG4gKiAob3UgYC9mdW5jdGlvbnMvdjEvPG5vbWU+Ly4uLmApOyBvIGlkZW50aWZpY2Fkb3IgY2Fuw7RuaWNvIMOpIG8gTk9NRSBkYSBmdW7Dp8OjbyxcbiAqIG51bmNhIGFsZ28gZGVyaXZhZG8gZGUgYm9keSBjb250cm9sYWRvIHBlbG8gY2xpZW50ZS4gRG9tw61uaW8gc2VtIGEgYmFycmFcbiAqIGBmdW5jdGlvbnMvdjFgOiBvIHByaW1laXJvIHNlZ21lbnRvIGRvIHBhdGggw6kgbyBub21lLiBQYXRoIHNlbSBzZWdtZW50b1xuICogZGV2b2x2ZSBzdHJpbmcgdmF6aWEg4oCUIGByZXNvbHZlTmV0d29ya1BvbGljeWAgYSB0cmF0YSBjb21vIGVuZHBvaW50IGludsOhbGlkb1xuICogZSBmYWxoYSBmZWNoYWRvICg1MDMpLlxuICovXG5leHBvcnQgZnVuY3Rpb24gY2Fub25pY2FsRW5kcG9pbnRGcm9tVXJsKHJlcTogUmVxdWVzdCk6IHN0cmluZyB7XG4gIGNvbnN0IHVybCA9IG5ldyBVUkwocmVxLnVybCk7XG4gIGNvbnN0IHNlZ21lbnRzID0gdXJsLnBhdGhuYW1lLnNwbGl0KFwiL1wiKS5maWx0ZXIoQm9vbGVhbik7XG4gIGxldCBpZHggPSAwO1xuICBpZiAoc2VnbWVudHNbMF0gPT09IFwiZnVuY3Rpb25zXCIgJiYgc2VnbWVudHNbMV0gPT09IFwidjFcIikgaWR4ID0gMjtcbiAgcmV0dXJuIHNlZ21lbnRzW2lkeF0gPz8gXCJcIjtcbn1cblxuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIHJlcXVpcmVBdXRoKFxuICByZXE6IFJlcXVlc3QsXG4gIG9wdHM6IFJlcXVpcmVBdXRoT3B0aW9ucyA9IHt9LFxuKTogUHJvbWlzZTx7IHVzZXJJZDogc3RyaW5nIH0gfCBSZXNwb25zZT4ge1xuICBjb25zdCBhdXRoSGVhZGVyID0gcmVxLmhlYWRlcnMuZ2V0KFwiQXV0aG9yaXphdGlvblwiKSB8fCByZXEuaGVhZGVycy5nZXQoXCJhdXRob3JpemF0aW9uXCIpO1xuICBpZiAoIWF1dGhIZWFkZXIgfHwgIWF1dGhIZWFkZXIudG9Mb3dlckNhc2UoKS5zdGFydHNXaXRoKFwiYmVhcmVyIFwiKSkge1xuICAgIHJldHVybiBlcnJvclJlc3BvbnNlKFwiTWlzc2luZyBBdXRob3JpemF0aW9uIGJlYXJlciB0b2tlblwiLCA0MDEsIHJlcSk7XG4gIH1cblxuICAvLyAxLiBBdXRlbnRpY2HDp8OjbyAoNDAxIHBhcmEgdG9rZW4gYXVzZW50ZS9pbnbDoWxpZG8pIOKAlCBhbnRlcyBkZSBxdWFscXVlciBlZmVpdG8uXG4gIGxldCB1c2VySWQ6IHN0cmluZztcbiAgdHJ5IHtcbiAgICBjb25zdCByZXN1bHQ6IEF1dGhVc2VyUmVzdWx0ID0gb3B0cy5nZXRVc2VyXG4gICAgICA/IGF3YWl0IG9wdHMuZ2V0VXNlcihhdXRoSGVhZGVyKVxuICAgICAgOiBhd2FpdCAoYXN5bmMgKCk6IFByb21pc2U8QXV0aFVzZXJSZXN1bHQ+ID0+IHtcbiAgICAgICAgICBjb25zdCB7IGNyZWF0ZUNsaWVudCB9ID0gYXdhaXQgaW1wb3J0KFwibnBtOkBzdXBhYmFzZS9zdXBhYmFzZS1qc0AyLjg3LjFcIik7XG4gICAgICAgICAgY29uc3Qgc3VwYWJhc2VVcmwgPSByZXF1aXJlRW52KFwiU1VQQUJBU0VfVVJMXCIpO1xuICAgICAgICAgIGNvbnN0IGFub25LZXkgPSBEZW5vLmVudi5nZXQoXCJTVVBBQkFTRV9BTk9OX0tFWVwiKSB8fCBEZW5vLmVudi5nZXQoXCJTVVBBQkFTRV9QVUJMSVNIQUJMRV9LRVlcIikgfHwgXCJcIjtcbiAgICAgICAgICBjb25zdCBjbGllbnQgPSBjcmVhdGVDbGllbnQoc3VwYWJhc2VVcmwsIGFub25LZXksIHtcbiAgICAgICAgICAgIGdsb2JhbDogeyBoZWFkZXJzOiB7IEF1dGhvcml6YXRpb246IGF1dGhIZWFkZXIgfSB9LFxuICAgICAgICAgICAgYXV0aDogeyBwZXJzaXN0U2Vzc2lvbjogZmFsc2UgfSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICBjb25zdCB7IGRhdGEsIGVycm9yIH0gPSBhd2FpdCBjbGllbnQuYXV0aC5nZXRVc2VyKCk7XG4gICAgICAgICAgcmV0dXJuIHsgZGF0YTogZGF0YSBhcyBBdXRoVXNlclJlc3VsdFtcImRhdGFcIl0sIGVycm9yIH07XG4gICAgICAgIH0pKCk7XG4gICAgaWYgKHJlc3VsdC5lcnJvciB8fCAhcmVzdWx0LmRhdGE/LnVzZXIpIHtcbiAgICAgIHJldHVybiBlcnJvclJlc3BvbnNlKFwiSW52YWxpZCBvciBleHBpcmVkIHRva2VuXCIsIDQwMSwgcmVxKTtcbiAgICB9XG4gICAgdXNlcklkID0gcmVzdWx0LmRhdGEudXNlci5pZDtcbiAgfSBjYXRjaCAoX2Vycikge1xuICAgIHJldHVybiBlcnJvclJlc3BvbnNlKFwiQXV0aGVudGljYXRpb24gZmFpbGVkXCIsIDQwMSwgcmVxKTtcbiAgfVxuXG4gIC8vIDIuIFBvbMOtdGljYSBkZSByZWRlIChSMi1BVVRILTAyMiAvIDI3LjMpOiBKV1QgdsOhbGlkbyBuw6NvIGJhc3RhIHF1YW5kbyBhXG4gIC8vICAgIHBvbMOtdGljYSBuZWdhIOKAlCA0MDMgcGFyYSBibG9xdWVpbywgNTAzIHBhcmEgZGVjaXPDo28gaW5kaXNwb27DrXZlbC4gQVxuICAvLyAgICBjb25zdWx0YSBhY29udGVjZSBhcXVpLCB1bWEgw7puaWNhIHZleiBwb3IgcmVxdWlzacOnw6NvLCBBTlRFUyBkZSBxdWFscXVlclxuICAvLyAgICBlZmVpdG8gcHJpdmlsZWdpYWRvIGRvIGhhbmRsZXI7IGNvbnN1bWlkb3JlcyBkZSByZXF1aXJlQXV0aCBoZXJkYW0gYVxuICAvLyAgICB0cmF2YSBzZW0gZWRpw6fDo28gaW5kaXZpZHVhbC5cbiAgY29uc3QgZW5kcG9pbnQgPSBjYW5vbmljYWxFbmRwb2ludEZyb21VcmwocmVxKTtcbiAgLy8gQ3JpYcOnw6NvIGRvIGNsaWVudCBkZSBwb2zDrXRpY2EgKGltcG9ydCBkaW7Dom1pY28gKyBlbnYpIGUgZXhlY3XDp8OjbyBkYSBSUENcbiAgLy8gc29iIG8gbWVzbW8gZ3VhcmRhLWNodXZhOiBxdWFscXVlciBleGNlw6fDo28vcmVqZWnDp8OjbyBhcXVpIHZpcmEgbmVnYcOnw6NvXG4gIC8vIGZlY2hhZGEgNTAzIOKAlCByZXF1aXJlQXV0aCBudW5jYSByZWplaXRhIGEgUHJvbWlzZSBwb3IgY2F1c2EgZGEgcG9sw610aWNhLlxuICBsZXQgZGVjaXNpb246IE5ldHdvcmtQb2xpY3lEZWNpc2lvbjtcbiAgdHJ5IHtcbiAgICBjb25zdCBycGMgPSBvcHRzLnBvbGljeVJwYyA/PyAoYXdhaXQgKG9wdHMucG9saWN5UnBjRmFjdG9yeSA/PyBnZXRTZXJ2aWNlQ2xpZW50KSgpKTtcbiAgICBkZWNpc2lvbiA9IGF3YWl0IHJlc29sdmVOZXR3b3JrUG9saWN5KHJlcSwgZW5kcG9pbnQsIHtcbiAgICAgIHJwYyxcbiAgICAgIGRlZmF1bHRNYXhSZXF1ZXN0czogb3B0cy5kZWZhdWx0TWF4UmVxdWVzdHMgPz8gMzAsXG4gICAgICBkZWZhdWx0V2luZG93U2Vjb25kczogb3B0cy5kZWZhdWx0V2luZG93U2Vjb25kcyA/PyA2MCxcbiAgICAgIC8vIFRvZGEgbmVnYcOnw6NvIDQwMyBkZWl4YSB1bWEgbGluaGEgZW0gYHJhdGVfbGltaXRfbG9nc2AgKGJlc3QtZWZmb3J0KS5cbiAgICAgIHJlY29yZERlbmlhbDogb3B0cy5yYXRlTGltaXRMb2dXcml0ZXIgPz8gcmVjb3JkUmF0ZUxpbWl0RGVuaWFsLFxuICAgIH0pO1xuICB9IGNhdGNoIHtcbiAgICBkZWNpc2lvbiA9IHsgYWxsb3dlZDogZmFsc2UsIHN0YXR1czogNTAzIH07XG4gIH1cbiAgaWYgKCFkZWNpc2lvbi5hbGxvd2VkKSB7XG4gICAgcmV0dXJuIG5ldHdvcmtQb2xpY3lEZW5pYWxSZXNwb25zZShkZWNpc2lvbiwgcmVxKTtcbiAgfVxuXG4gIC8vIDMuIFIyLUFVVEgtMDA0IChpdGVtIDYpOiBwZXJmaWwgaW5hdGl2by9hdXNlbnRlIE7Dg08gb3BlcmEuIEEgY2hlY2FnZW0gcm9kYVxuICAvLyAgICBERVBPSVMgZGEgYXV0ZW50aWNhw6fDo28gZSBkYSBwb2zDrXRpY2EgZGUgcmVkZSBlIEFOVEVTIGRlIHF1YWxxdWVyIGVmZWl0b1xuICAvLyAgICBkbyBoYW5kbGVyOyBjb25zdW1pZG9yZXMgZGUgcmVxdWlyZUF1dGggaGVyZGFtIGEgdHJhdmEgc2VtIGVkacOnw6NvXG4gIC8vICAgIGluZGl2aWR1YWwuIE8gcGVyZmlsIMOpIHJlc29sdmlkbyBwb3IgYHByb2ZpbGVzLnVzZXJfaWRgIChVTklRVUUgTk9UIE5VTEwsXG4gIC8vICAgIG8gTUVTTU8gaWQgZGUgYXV0aC51c2Vycykg4oCUIGlndWFsZGFkZSBleGF0YSwgbnVuY2EgcG9yIGUtbWFpbC9pbGlrZS5cbiAgbGV0IHByb2ZpbGU6IFByb2ZpbGVBY3RpdmVSZXN1bHQ7XG4gIHRyeSB7XG4gICAgLy8gQ3JpYcOnw6NvIGRvIGNsaWVudCAoaW1wb3J0IGRpbsOibWljbyArIGVudikgZSBleGVjdcOnw6NvIGRvIGxvb2t1cCBzb2IgbyBtZXNtb1xuICAgIC8vIGd1YXJkYS1jaHV2YTogZXhjZcOnw6NvL3JlamVpw6fDo28gYXF1aSB2aXJhIG5lZ2HDp8OjbyBmZWNoYWRhLCBudW5jYSBsaWJlcmHDp8Ojby5cbiAgICBjb25zdCBsb29rdXAgPSBvcHRzLmdldFByb2ZpbGVBY3RpdmUgPz9cbiAgICAgIHByb2ZpbGVBY3RpdmVGcm9tKGF3YWl0IChvcHRzLnBvbGljeVJwY0ZhY3RvcnkgPz8gZ2V0U2VydmljZUNsaWVudCkoKSk7XG4gICAgcHJvZmlsZSA9IGF3YWl0IGxvb2t1cCh1c2VySWQpO1xuICB9IGNhdGNoIHtcbiAgICAvLyBGYWlsLWNsb3NlZCAoaW5kZWNpZMOtdmVsKTogbsOjbyBkw6EgcGFyYSBwcm92YXIgcXVlIG8gcGVyZmlsIGVzdMOhIGF0aXZvLlxuICAgIHJldHVybiBlcnJvclJlc3BvbnNlKFwiU2VydmljZSB1bmF2YWlsYWJsZVwiLCA1MDMsIHJlcSk7XG4gIH1cbiAgaWYgKHByb2ZpbGUuZXJyb3IpIHtcbiAgICAvLyBGYWlsLWNsb3NlZDogY29uc3VsdGEgcXVlIGZhbGhvdSBuw6NvIGxpYmVyYSBhIG9wZXJhw6fDo28uXG4gICAgcmV0dXJuIGVycm9yUmVzcG9uc2UoXCJTZXJ2aWNlIHVuYXZhaWxhYmxlXCIsIDUwMywgcmVxKTtcbiAgfVxuICAvLyBBdXNlbnRlLCBpbmF0aXZvIChgZmFsc2VgKSBvdSBgaXNfYWN0aXZlYCBudWxvOiA0MDMgbmV1dHJvLCBvIE1FU01PIGNvcnBvIGRhXG4gIC8vIG5lZ2HDp8OjbyBkYSBwb2zDrXRpY2EgZGUgcmVkZSDigJQgbsOjbyByZXZlbGEgZXhpc3TDqm5jaWEgbmVtIGVzdGFkbyBkbyBwZXJmaWwuXG4gIGlmICghcHJvZmlsZS5kYXRhIHx8IHByb2ZpbGUuZGF0YS5pc19hY3RpdmUgIT09IHRydWUpIHtcbiAgICByZXR1cm4gZXJyb3JSZXNwb25zZShcIkFjY2VzcyBkZW5pZWRcIiwgNDAzLCByZXEpO1xuICB9XG4gIHJldHVybiB7IHVzZXJJZCB9O1xufVxuXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gY3JlYXRlQXV0aGVkQ2xpZW50KHJlcTogUmVxdWVzdCkge1xuICBjb25zdCBhdXRoSGVhZGVyID0gcmVxLmhlYWRlcnMuZ2V0KFwiQXV0aG9yaXphdGlvblwiKSB8fCByZXEuaGVhZGVycy5nZXQoXCJhdXRob3JpemF0aW9uXCIpIHx8IFwiXCI7XG4gIGNvbnN0IHsgY3JlYXRlQ2xpZW50IH0gPSBhd2FpdCBpbXBvcnQoXCJucG06QHN1cGFiYXNlL3N1cGFiYXNlLWpzQDIuODcuMVwiKTtcbiAgY29uc3Qgc3VwYWJhc2VVcmwgPSByZXF1aXJlRW52KFwiU1VQQUJBU0VfVVJMXCIpO1xuICBjb25zdCBhbm9uS2V5ID0gRGVuby5lbnYuZ2V0KFwiU1VQQUJBU0VfQU5PTl9LRVlcIikgfHwgRGVuby5lbnYuZ2V0KFwiU1VQQUJBU0VfUFVCTElTSEFCTEVfS0VZXCIpIHx8IFwiXCI7XG4gIHJldHVybiBjcmVhdGVDbGllbnQoc3VwYWJhc2VVcmwsIGFub25LZXksIHtcbiAgICBnbG9iYWw6IHsgaGVhZGVyczogeyBBdXRob3JpemF0aW9uOiBhdXRoSGVhZGVyIH0gfSxcbiAgICBhdXRoOiB7IHBlcnNpc3RTZXNzaW9uOiBmYWxzZSB9LFxuICB9KTtcbn1cbiJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQTs7O0NBR0MsR0FFRCxzQ0FBc0M7QUFDdEMsU0FDRSxtQkFBbUIsRUFDbkIsMkJBQTJCLEVBQzNCLHNCQUFzQixFQUN0QixzQkFBc0IsUUFDakIsdUJBQXVCO0FBRTlCLDhFQUE4RTtBQUM5RSx3RUFBd0U7QUFDeEUsbUZBQW1GO0FBQ25GLFNBQ0Usb0JBQW9CLEVBQ3BCLDJCQUEyQixFQUMzQixrQkFBa0IsUUFHYixzQkFBc0I7QUFDN0IsU0FBUyxxQkFBcUIsUUFBUSxrQkFBa0I7QUFDeEQsU0FDRSxxQkFBcUIsRUFDckIsdUJBQXVCLFFBRWxCLHNCQUFzQjtBQUM3QixTQUFTLGVBQWUsRUFBRSxlQUFlLFFBQVEsb0JBQW9CO0FBWXJFLGlFQUFpRSxHQUNqRSxPQUFPLE1BQU07RUFDSCxHQUFXO0VBQ1gsVUFBa0I7RUFDbEIsVUFBa0I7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
// denoCacheMetadata=6955524799634269899,14973879934681632443