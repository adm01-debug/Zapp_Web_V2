/**
 * HMAC Webhook Signature Validation
 * 
 * Provides secure validation of webhook payloads using HMAC-SHA256.
 * Uses Web Crypto API for cryptographic operations and implements
 * constant-time comparison to prevent timing attacks.
 */ /**
 * Validates HMAC-SHA256 signature of a webhook payload.
 * 
 * @param payload - Raw request body as string
 * @param signature - Signature from webhook header (hex-encoded or with 'sha256=' prefix)
 * @param secret - Shared secret key
 * @returns true if signature is valid
 */ export async function verifyHmacSignature(payload, signature, secret) {
  if (!payload || !signature || !secret) {
    return false;
  }
  try {
    // Remove 'sha256=' prefix if present (common in GitHub-style webhooks)
    const normalizedSignature = signature.toLowerCase().replace(/^sha256=/, '');
    // Convert secret to key
    const encoder = new TextEncoder();
    const keyData = encoder.encode(secret);
    const cryptoKey = await crypto.subtle.importKey('raw', keyData, {
      name: 'HMAC',
      hash: 'SHA-256'
    }, false, [
      'sign'
    ]);
    // Compute expected signature
    const payloadBytes = encoder.encode(payload);
    const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, payloadBytes);
    // Convert to hex string
    const expectedSignature = Array.from(new Uint8Array(signatureBuffer)).map((b)=>b.toString(16).padStart(2, '0')).join('');
    // Constant-time comparison
    return timingSafeEqual(expectedSignature, normalizedSignature);
  } catch (error) {
    console.error('[HMAC] Signature verification error:', error);
    return false;
  }
}
/**
 * Timing-safe string comparison to prevent timing attacks.
 * Compares strings in constant time regardless of where they differ.
 */ export function timingSafeEqual(a, b) {
  if (a.length !== b.length) {
    // Still do a full comparison to maintain constant time
    let dummy = 0;
    for(let i = 0; i < a.length; i++){
      dummy |= a.charCodeAt(i) ^ (b.charCodeAt(i % b.length) || 0);
    }
    return false;
  }
  let result = 0;
  for(let i = 0; i < a.length; i++){
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}
/**
 * Extracts signature from request headers.
 * Supports multiple common header formats.
 */ export function extractSignatureFromHeaders(headers) {
  // Try common webhook signature headers in order of precedence
  const signatureHeaders = [
    'x-hub-signature-256',
    'x-signature',
    'x-webhook-signature',
    'x-evolution-signature',
    'x-api-signature'
  ];
  for (const header of signatureHeaders){
    const value = headers.get(header);
    if (value) {
      return value;
    }
  }
  return null;
}
/**
 * WebhookSecurityService - Comprehensive webhook security validation.
 * 
 * Usage:
 * ```typescript
 * const security = new WebhookSecurityService('my-secret');
 * const validation = await security.validateRequest(req);
 * if (!validation.valid) {
 *   return new Response('Unauthorized', { status: 401 });
 * }
 * const payload = validation.payload;
 * ```
 */ export class WebhookSecurityService {
  secret;
  strictMode;
  /**
   * @param secret - HMAC secret for signature validation
   * @param strictMode - If true, rejects requests without signatures. Default: false
   */ constructor(secret, strictMode = false){
    this.secret = secret;
    this.strictMode = strictMode;
  }
  /**
   * Validates webhook request signature and returns parsed payload.
   */ async validateRequest(req) {
    const signature = extractSignatureFromHeaders(req.headers);
    const signatureFound = signature !== null;
    // Read body
    let payload;
    try {
      payload = await req.text();
    } catch (error) {
      return {
        valid: false,
        payload: null,
        error: 'Failed to read request body',
        signatureFound,
        signatureValid: false
      };
    }
    // If no signature and strict mode, reject
    if (!signatureFound && this.strictMode) {
      console.warn('[HMAC] Strict mode: rejecting request without signature');
      return {
        valid: false,
        payload,
        error: 'Missing webhook signature',
        signatureFound: false,
        signatureValid: false
      };
    }
    // If no signature and not strict mode, allow (for backwards compatibility)
    if (!signatureFound) {
      console.info('[HMAC] No signature found, allowing request (non-strict mode)');
      return {
        valid: true,
        payload,
        signatureFound: false,
        signatureValid: false
      };
    }
    // Validate signature
    const signatureValid = await verifyHmacSignature(payload, signature, this.secret);
    if (!signatureValid) {
      console.warn('[HMAC] Invalid signature received');
      return {
        valid: false,
        payload,
        error: 'Invalid webhook signature',
        signatureFound: true,
        signatureValid: false
      };
    }
    console.info('[HMAC] Signature validated successfully');
    return {
      valid: true,
      payload,
      signatureFound: true,
      signatureValid: true
    };
  }
  /**
   * Creates a signature for a payload (useful for testing or outgoing webhooks).
   */ async signPayload(payload) {
    const encoder = new TextEncoder();
    const keyData = encoder.encode(this.secret);
    const cryptoKey = await crypto.subtle.importKey('raw', keyData, {
      name: 'HMAC',
      hash: 'SHA-256'
    }, false, [
      'sign'
    ]);
    const payloadBytes = encoder.encode(payload);
    const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, payloadBytes);
    const signature = Array.from(new Uint8Array(signatureBuffer)).map((b)=>b.toString(16).padStart(2, '0')).join('');
    return `sha256=${signature}`;
  }
}
/**
 * Creates a webhook security middleware for Deno serve handlers.
 * 
 * Usage:
 * ```typescript
 * const validateWebhook = createWebhookValidator(Deno.env.get('WEBHOOK_SECRET')!);
 * 
 * serve(async (req) => {
 *   const validation = await validateWebhook(req);
 *   if (!validation.valid) {
 *     return new Response(validation.error, { status: 401 });
 *   }
 *   const payload = JSON.parse(validation.payload!);
 *   // ... handle webhook
 * });
 * ```
 */ export function createWebhookValidator(secret, strictMode = false) {
  const service = new WebhookSecurityService(secret, strictMode);
  return (req)=>service.validateRequest(req);
}
/**
 * Shadow-validates a simple HMAC-SHA256-over-raw-body signature (formats
 * `sha256=<hex>` or bare `<hex>`), found via `extractSignatureFromHeaders`.
 * Suitable for providers that sign the whole payload directly (Evolution
 * API's `x-evolution-signature`, Meta/WhatsApp Cloud's `x-hub-signature-256`).
 *
 * Never blocks — logs the outcome and returns it for callers that want to
 * inspect it (e.g. tests), but the boolean MUST NOT gate the response.
 */ export async function logWebhookAuthShadow(handlerName, headers, payload, secret, expectedHeader) {
  // Sem expectedHeader, extractSignatureFromHeaders escolhe pela ordem de
  // precedencia generica e pode validar o header de outro provedor, produzindo
  // resultado sombra falso. Handlers que sabem seu header passam ele aqui.
  const signature = expectedHeader ? headers.get(expectedHeader) : extractSignatureFromHeaders(headers);
  if (!signature) {
    console.warn(`[WEBHOOK_AUTH_SHADOW] ${handlerName}: assinatura ausente/invalida — modo sombra, requisicao processada mesmo assim`);
    return {
      signaturePresent: false,
      signatureValid: false,
      reason: 'missing_signature'
    };
  }
  if (!secret) {
    console.warn(`[WEBHOOK_AUTH_SHADOW] ${handlerName}: assinatura presente mas secret nao configurado no ambiente — modo sombra, requisicao processada mesmo assim`);
    return {
      signaturePresent: true,
      signatureValid: false,
      reason: 'missing_secret'
    };
  }
  const valid = await verifyHmacSignature(payload, signature, secret);
  if (!valid) {
    console.warn(`[WEBHOOK_AUTH_SHADOW] ${handlerName}: assinatura presente mas invalida — modo sombra, requisicao processada mesmo assim`);
    return {
      signaturePresent: true,
      signatureValid: false,
      reason: 'invalid_signature'
    };
  }
  // Fica em warn porque o eslint do repo so permite console.warn/error em
  // edge functions; o marcador ':' assinatura valida' ja separa este caso dos
  // ramos de anomalia num grep.
  console.warn(`[WEBHOOK_AUTH_SHADOW] ${handlerName}: assinatura valida`);
  return {
    signaturePresent: true,
    signatureValid: true,
    reason: 'valid'
  };
}
/**
 * Shadow-validates ElevenLabs' `ElevenLabs-Signature` header (format
 * `t=<unix_seconds>,v0=<hmac_sha256_hex>`, HMAC computed over
 * `${t}.${payload}` per ElevenLabs' documented HMAC scheme). Falls back to
 * a legacy `xi-signature` header name in case older tooling/docs used it.
 *
 * Never blocks — shadow mode only.
 */ export async function logElevenLabsAuthShadow(headers, payload, secret) {
  const signatureHeader = headers.get('elevenlabs-signature') || headers.get('xi-signature');
  if (!signatureHeader) {
    console.warn('[WEBHOOK_AUTH_SHADOW] elevenlabs-webhook: assinatura ausente/invalida — modo sombra, requisicao processada mesmo assim');
    return {
      signaturePresent: false,
      signatureValid: false,
      reason: 'missing_signature'
    };
  }
  if (!secret) {
    console.warn('[WEBHOOK_AUTH_SHADOW] elevenlabs-webhook: assinatura presente mas secret nao configurado no ambiente — modo sombra, requisicao processada mesmo assim');
    return {
      signaturePresent: true,
      signatureValid: false,
      reason: 'missing_secret'
    };
  }
  try {
    const parts = {};
    for (const part of signatureHeader.split(',')){
      const eqIndex = part.indexOf('=');
      if (eqIndex === -1) continue;
      parts[part.slice(0, eqIndex).trim()] = part.slice(eqIndex + 1).trim();
    }
    const timestamp = parts['t'];
    const v0 = parts['v0'];
    if (!timestamp || !v0) {
      console.warn('[WEBHOOK_AUTH_SHADOW] elevenlabs-webhook: assinatura ausente/invalida — formato inesperado (esperado t=...,v0=...), modo sombra, requisicao processada mesmo assim');
      return {
        signaturePresent: true,
        signatureValid: false,
        reason: 'invalid_signature'
      };
    }
    const valid = await verifyHmacSignature(`${timestamp}.${payload}`, v0, secret);
    if (!valid) {
      console.warn('[WEBHOOK_AUTH_SHADOW] elevenlabs-webhook: assinatura presente mas invalida — modo sombra, requisicao processada mesmo assim');
      return {
        signaturePresent: true,
        signatureValid: false,
        reason: 'invalid_signature'
      };
    }
    console.warn('[WEBHOOK_AUTH_SHADOW] elevenlabs-webhook: assinatura valida');
    return {
      signaturePresent: true,
      signatureValid: true,
      reason: 'valid'
    };
  } catch (error) {
    console.warn('[WEBHOOK_AUTH_SHADOW] elevenlabs-webhook: erro ao processar assinatura — modo sombra, requisicao processada mesmo assim', error);
    return {
      signaturePresent: true,
      signatureValid: false,
      reason: 'invalid_signature'
    };
  }
}
/**
 * Decodes (WITHOUT cryptographically verifying) a Google Pub/Sub OIDC bearer
 * token from the `Authorization` header and logs presence + `aud`/`iss`
 * claims for shadow observation.
 *
 * LIMITATION: this does NOT verify the JWT signature against Google's
 * public keys (JWKS), nor does it validate audience/issuer against expected
 * values. Full OIDC verification is a follow-up iteration — see the PR body
 * for details. This is intentionally log-only for the shadow-mode rollout.
 *
 * Never blocks — shadow mode only.
 */ /**
 * gmail-webhook e publico e este token nao passou por verificacao de
 * assinatura: qualquer um pode escolher aud/iss. Sem sanitizar, um CR/LF no
 * claim forja linhas `[WEBHOOK_AUTH_SHADOW]` inteiras no log.
 */ function sanitizeClaimForLog(value) {
  if (typeof value !== 'string') return value === undefined ? '(ausente)' : '(invalido)';
  const flat = Array.from(value, (ch)=>{
    const code = ch.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f ? ' ' : ch;
  }).join('');
  return flat.length > 200 ? `${flat.slice(0, 200)}…(truncado)` : flat;
}
export function logGmailOidcAuthShadow(headers) {
  const authHeader = headers.get('authorization');
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    console.warn('[WEBHOOK_AUTH_SHADOW] gmail-webhook: assinatura ausente/invalida — header Authorization Bearer (OIDC) ausente, modo sombra, requisicao processada mesmo assim');
    return;
  }
  const token = authHeader.slice(authHeader.indexOf(' ') + 1).trim();
  const segments = token.split('.');
  if (segments.length !== 3) {
    console.warn('[WEBHOOK_AUTH_SHADOW] gmail-webhook: assinatura ausente/invalida — token OIDC malformado (nao e um JWT valido), modo sombra, requisicao processada mesmo assim');
    return;
  }
  try {
    const claims = JSON.parse(decodeJwtSegment(segments[1]));
    console.warn(`[WEBHOOK_AUTH_SHADOW] gmail-webhook: token OIDC presente (assinatura NAO verificada nesta etapa — ver limitacao no PR) aud=${sanitizeClaimForLog(claims.aud)} iss=${sanitizeClaimForLog(claims.iss)}`);
  } catch (error) {
    console.warn('[WEBHOOK_AUTH_SHADOW] gmail-webhook: assinatura ausente/invalida — falha ao decodificar payload do JWT, modo sombra, requisicao processada mesmo assim', error);
  }
}
function decodeJwtSegment(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + (4 - normalized.length % 4) % 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c)=>c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}
function decodeJwtSegmentBytes(segment) {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + (4 - normalized.length % 4) % 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for(let i = 0; i < binary.length; i++)bytes[i] = binary.charCodeAt(i);
  return bytes;
}
/**
 * Verificação bloqueante do `x-hub-signature-256` da Meta/WhatsApp Cloud:
 * HMAC-SHA256 hex do corpo cru com WHATSAPP_APP_SECRET. Sem timestamp no
 * esquema da Meta — o vínculo com o corpo é o que impede replay/adulteração.
 */ export async function verifyMetaWebhookSignature(headers, payload, secret) {
  if (!secret) return {
    ok: false,
    reason: 'missing_secret'
  };
  const header = headers.get('x-hub-signature-256');
  if (!header) return {
    ok: false,
    reason: 'missing_signature'
  };
  if (!/^sha256=[0-9a-f]{64}$/i.test(header.trim())) {
    return {
      ok: false,
      reason: 'malformed_signature'
    };
  }
  const valid = await verifyHmacSignature(payload, header.trim(), secret);
  return valid ? {
    ok: true,
    reason: 'valid'
  } : {
    ok: false,
    reason: 'invalid_signature'
  };
}
/**
 * ---------------------------------------------------------------------------
 * OIDC do Google Pub/Sub (push) — verificação REAL do JWT RS256
 * ---------------------------------------------------------------------------
 * O push do Pub/Sub pode ser configurado com um token OIDC (service account).
 * O token chega em `Authorization: Bearer <jwt>`; a assinatura é verificada
 * contra o JWKS público do Google e os claims conferem issuer, audience
 * (configurada na subscription), janela de validade e identidade do emissor.
 */ const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_OIDC_ISSUERS = new Set([
  'accounts.google.com',
  'https://accounts.google.com'
]);
const OIDC_LEEWAY_SECONDS = 60;
const JWKS_CACHE_TTL_MS = 15 * 60 * 1000;
const googleJwksCache = new Map();
async function fetchGoogleJwks(jwksUrl, fetcher, forceRefresh = false) {
  const cached = googleJwksCache.get(jwksUrl);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) return cached.keys;
  try {
    const res = await fetcher(jwksUrl);
    if (!res.ok) return null;
    const body = await res.json();
    const keys = body?.keys;
    if (!Array.isArray(keys)) return null;
    googleJwksCache.set(jwksUrl, {
      keys: keys,
      expiresAt: Date.now() + JWKS_CACHE_TTL_MS
    });
    return keys;
  } catch  {
    return null;
  }
}
/**
 * Verifica um JWT OIDC do Google (Pub/Sub push): assinatura RS256 contra o
 * JWKS, `iss` Google, `aud` exata, `exp`/`iat` dentro da janela (anti-replay)
 * e identidade do emissor (`email`/`email_verified`).
 */ export async function verifyGoogleOidcToken(token, options) {
  const audience = options.audience || '';
  if (!audience) return {
    ok: false,
    reason: 'missing_audience'
  };
  const expectedEmail = options.expectedEmail || '';
  if (!expectedEmail) return {
    ok: false,
    reason: 'missing_secret'
  };
  const segments = token.split('.');
  if (segments.length !== 3) return {
    ok: false,
    reason: 'malformed_token'
  };
  let header;
  let claims;
  try {
    header = JSON.parse(decodeJwtSegment(segments[0]));
    claims = JSON.parse(decodeJwtSegment(segments[1]));
  } catch  {
    return {
      ok: false,
      reason: 'malformed_token'
    };
  }
  // Só RS256 — qualquer outro alg (incl. "none") é recusado antes de verificar.
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return {
      ok: false,
      reason: 'malformed_token'
    };
  }
  const jwksUrl = options.jwksUrl || GOOGLE_JWKS_URL;
  const fetcher = options.fetcher ?? fetch;
  let keys = await fetchGoogleJwks(jwksUrl, fetcher);
  if (keys === null) return {
    ok: false,
    reason: 'jwks_unavailable'
  };
  let jwk = keys.find((k)=>k.kid === header.kid && (k.kty === 'RSA' || k.kty === undefined));
  if (!jwk) {
    // O Google rotaciona as chaves: um kid desconhecido ganha uma segunda
    // chance fora do cache antes de ser recusado.
    keys = await fetchGoogleJwks(jwksUrl, fetcher, true);
    if (keys === null) return {
      ok: false,
      reason: 'jwks_unavailable'
    };
    jwk = keys.find((k)=>k.kid === header.kid && (k.kty === 'RSA' || k.kty === undefined));
    if (!jwk) return {
      ok: false,
      reason: 'unknown_kid'
    };
  }
  let signatureOk = false;
  try {
    const publicKey = await crypto.subtle.importKey('jwk', jwk, {
      name: 'RSASSA-PKCS1-v1_5',
      hash: 'SHA-256'
    }, false, [
      'verify'
    ]);
    signatureOk = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publicKey, decodeJwtSegmentBytes(segments[2]), new TextEncoder().encode(`${segments[0]}.${segments[1]}`));
  } catch  {
    return {
      ok: false,
      reason: 'invalid_signature'
    };
  }
  if (!signatureOk) return {
    ok: false,
    reason: 'invalid_signature'
  };
  const iss = typeof claims.iss === 'string' ? claims.iss : '';
  if (!GOOGLE_OIDC_ISSUERS.has(iss)) return {
    ok: false,
    reason: 'bad_issuer'
  };
  const aud = claims.aud;
  const audOk = typeof aud === 'string' ? aud === audience : Array.isArray(aud) && aud.includes(audience);
  if (!audOk) return {
    ok: false,
    reason: 'bad_audience'
  };
  const nowSeconds = (options.nowMs ?? Date.now()) / 1000;
  const exp = typeof claims.exp === 'number' ? claims.exp : 0;
  const iat = typeof claims.iat === 'number' ? claims.iat : 0;
  if (exp <= nowSeconds - OIDC_LEEWAY_SECONDS || iat > nowSeconds + OIDC_LEEWAY_SECONDS) {
    return {
      ok: false,
      reason: 'token_expired'
    };
  }
  const email = typeof claims.email === 'string' ? claims.email : '';
  // Match EXATO contra o service account esperado — nunca por sufixo/domínio:
  // `*.gserviceaccount.com` inclui service accounts de projetos alheios.
  if (!email || claims.email_verified !== true || !timingSafeEqual(email, expectedEmail)) {
    return {
      ok: false,
      reason: 'bad_email'
    };
  }
  return {
    ok: true,
    reason: 'valid',
    email
  };
}
/**
 * Extrai o Bearer do `Authorization` e verifica como token OIDC do Google.
 * Header ausente/não-Bearer/vazio já é veredito de recusa.
 */ export async function verifyGmailOidcRequest(headers, options) {
  const authHeader = headers.get('authorization') ?? '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return {
      ok: false,
      reason: 'missing_signature'
    };
  }
  const token = authHeader.slice(7).trim();
  if (!token) return {
    ok: false,
    reason: 'missing_signature'
  };
  return verifyGoogleOidcToken(token, options);
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDIzLWV2b2x1dGlvbi1zY29wZS9zdXBhYmFzZS9mdW5jdGlvbnMvX3NoYXJlZC9obWFjLXZhbGlkYXRpb24udHMiXSwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBITUFDIFdlYmhvb2sgU2lnbmF0dXJlIFZhbGlkYXRpb25cbiAqIFxuICogUHJvdmlkZXMgc2VjdXJlIHZhbGlkYXRpb24gb2Ygd2ViaG9vayBwYXlsb2FkcyB1c2luZyBITUFDLVNIQTI1Ni5cbiAqIFVzZXMgV2ViIENyeXB0byBBUEkgZm9yIGNyeXB0b2dyYXBoaWMgb3BlcmF0aW9ucyBhbmQgaW1wbGVtZW50c1xuICogY29uc3RhbnQtdGltZSBjb21wYXJpc29uIHRvIHByZXZlbnQgdGltaW5nIGF0dGFja3MuXG4gKi9cblxuLyoqXG4gKiBWYWxpZGF0ZXMgSE1BQy1TSEEyNTYgc2lnbmF0dXJlIG9mIGEgd2ViaG9vayBwYXlsb2FkLlxuICogXG4gKiBAcGFyYW0gcGF5bG9hZCAtIFJhdyByZXF1ZXN0IGJvZHkgYXMgc3RyaW5nXG4gKiBAcGFyYW0gc2lnbmF0dXJlIC0gU2lnbmF0dXJlIGZyb20gd2ViaG9vayBoZWFkZXIgKGhleC1lbmNvZGVkIG9yIHdpdGggJ3NoYTI1Nj0nIHByZWZpeClcbiAqIEBwYXJhbSBzZWNyZXQgLSBTaGFyZWQgc2VjcmV0IGtleVxuICogQHJldHVybnMgdHJ1ZSBpZiBzaWduYXR1cmUgaXMgdmFsaWRcbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIHZlcmlmeUhtYWNTaWduYXR1cmUoXG4gIHBheWxvYWQ6IHN0cmluZyxcbiAgc2lnbmF0dXJlOiBzdHJpbmcsXG4gIHNlY3JldDogc3RyaW5nXG4pOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgaWYgKCFwYXlsb2FkIHx8ICFzaWduYXR1cmUgfHwgIXNlY3JldCkge1xuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIHRyeSB7XG4gICAgLy8gUmVtb3ZlICdzaGEyNTY9JyBwcmVmaXggaWYgcHJlc2VudCAoY29tbW9uIGluIEdpdEh1Yi1zdHlsZSB3ZWJob29rcylcbiAgICBjb25zdCBub3JtYWxpemVkU2lnbmF0dXJlID0gc2lnbmF0dXJlLnRvTG93ZXJDYXNlKCkucmVwbGFjZSgvXnNoYTI1Nj0vLCAnJyk7XG5cbiAgICAvLyBDb252ZXJ0IHNlY3JldCB0byBrZXlcbiAgICBjb25zdCBlbmNvZGVyID0gbmV3IFRleHRFbmNvZGVyKCk7XG4gICAgY29uc3Qga2V5RGF0YSA9IGVuY29kZXIuZW5jb2RlKHNlY3JldCk7XG4gICAgXG4gICAgY29uc3QgY3J5cHRvS2V5ID0gYXdhaXQgY3J5cHRvLnN1YnRsZS5pbXBvcnRLZXkoXG4gICAgICAncmF3JyxcbiAgICAgIGtleURhdGEsXG4gICAgICB7IG5hbWU6ICdITUFDJywgaGFzaDogJ1NIQS0yNTYnIH0sXG4gICAgICBmYWxzZSxcbiAgICAgIFsnc2lnbiddXG4gICAgKTtcblxuICAgIC8vIENvbXB1dGUgZXhwZWN0ZWQgc2lnbmF0dXJlXG4gICAgY29uc3QgcGF5bG9hZEJ5dGVzID0gZW5jb2Rlci5lbmNvZGUocGF5bG9hZCk7XG4gICAgY29uc3Qgc2lnbmF0dXJlQnVmZmVyID0gYXdhaXQgY3J5cHRvLnN1YnRsZS5zaWduKCdITUFDJywgY3J5cHRvS2V5LCBwYXlsb2FkQnl0ZXMpO1xuICAgIFxuICAgIC8vIENvbnZlcnQgdG8gaGV4IHN0cmluZ1xuICAgIGNvbnN0IGV4cGVjdGVkU2lnbmF0dXJlID0gQXJyYXkuZnJvbShuZXcgVWludDhBcnJheShzaWduYXR1cmVCdWZmZXIpKVxuICAgICAgLm1hcChiID0+IGIudG9TdHJpbmcoMTYpLnBhZFN0YXJ0KDIsICcwJykpXG4gICAgICAuam9pbignJyk7XG5cbiAgICAvLyBDb25zdGFudC10aW1lIGNvbXBhcmlzb25cbiAgICByZXR1cm4gdGltaW5nU2FmZUVxdWFsKGV4cGVjdGVkU2lnbmF0dXJlLCBub3JtYWxpemVkU2lnbmF0dXJlKTtcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBjb25zb2xlLmVycm9yKCdbSE1BQ10gU2lnbmF0dXJlIHZlcmlmaWNhdGlvbiBlcnJvcjonLCBlcnJvcik7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG59XG5cbi8qKlxuICogVGltaW5nLXNhZmUgc3RyaW5nIGNvbXBhcmlzb24gdG8gcHJldmVudCB0aW1pbmcgYXR0YWNrcy5cbiAqIENvbXBhcmVzIHN0cmluZ3MgaW4gY29uc3RhbnQgdGltZSByZWdhcmRsZXNzIG9mIHdoZXJlIHRoZXkgZGlmZmVyLlxuICovXG5leHBvcnQgZnVuY3Rpb24gdGltaW5nU2FmZUVxdWFsKGE6IHN0cmluZywgYjogc3RyaW5nKTogYm9vbGVhbiB7XG4gIGlmIChhLmxlbmd0aCAhPT0gYi5sZW5ndGgpIHtcbiAgICAvLyBTdGlsbCBkbyBhIGZ1bGwgY29tcGFyaXNvbiB0byBtYWludGFpbiBjb25zdGFudCB0aW1lXG4gICAgbGV0IGR1bW15ID0gMDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGEubGVuZ3RoOyBpKyspIHtcbiAgICAgIGR1bW15IHw9IGEuY2hhckNvZGVBdChpKSBeIChiLmNoYXJDb2RlQXQoaSAlIGIubGVuZ3RoKSB8fCAwKTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgbGV0IHJlc3VsdCA9IDA7XG4gIGZvciAobGV0IGkgPSAwOyBpIDwgYS5sZW5ndGg7IGkrKykge1xuICAgIHJlc3VsdCB8PSBhLmNoYXJDb2RlQXQoaSkgXiBiLmNoYXJDb2RlQXQoaSk7XG4gIH1cbiAgcmV0dXJuIHJlc3VsdCA9PT0gMDtcbn1cblxuLyoqXG4gKiBFeHRyYWN0cyBzaWduYXR1cmUgZnJvbSByZXF1ZXN0IGhlYWRlcnMuXG4gKiBTdXBwb3J0cyBtdWx0aXBsZSBjb21tb24gaGVhZGVyIGZvcm1hdHMuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBleHRyYWN0U2lnbmF0dXJlRnJvbUhlYWRlcnMoaGVhZGVyczogSGVhZGVycyk6IHN0cmluZyB8IG51bGwge1xuICAvLyBUcnkgY29tbW9uIHdlYmhvb2sgc2lnbmF0dXJlIGhlYWRlcnMgaW4gb3JkZXIgb2YgcHJlY2VkZW5jZVxuICBjb25zdCBzaWduYXR1cmVIZWFkZXJzID0gW1xuICAgICd4LWh1Yi1zaWduYXR1cmUtMjU2JywgICAgLy8gR2l0SHViLXN0eWxlXG4gICAgJ3gtc2lnbmF0dXJlJywgICAgICAgICAgICAvLyBHZW5lcmljXG4gICAgJ3gtd2ViaG9vay1zaWduYXR1cmUnLCAgICAvLyBBbHRlcm5hdGl2ZVxuICAgICd4LWV2b2x1dGlvbi1zaWduYXR1cmUnLCAgLy8gRXZvbHV0aW9uIEFQSSBzcGVjaWZpY1xuICAgICd4LWFwaS1zaWduYXR1cmUnLCAgICAgICAgLy8gQVBJIEdhdGV3YXkgc3R5bGVcbiAgXTtcblxuICBmb3IgKGNvbnN0IGhlYWRlciBvZiBzaWduYXR1cmVIZWFkZXJzKSB7XG4gICAgY29uc3QgdmFsdWUgPSBoZWFkZXJzLmdldChoZWFkZXIpO1xuICAgIGlmICh2YWx1ZSkge1xuICAgICAgcmV0dXJuIHZhbHVlO1xuICAgIH1cbiAgfVxuXG4gIHJldHVybiBudWxsO1xufVxuXG4vKipcbiAqIFdlYmhvb2tTZWN1cml0eVNlcnZpY2UgLSBDb21wcmVoZW5zaXZlIHdlYmhvb2sgc2VjdXJpdHkgdmFsaWRhdGlvbi5cbiAqIFxuICogVXNhZ2U6XG4gKiBgYGB0eXBlc2NyaXB0XG4gKiBjb25zdCBzZWN1cml0eSA9IG5ldyBXZWJob29rU2VjdXJpdHlTZXJ2aWNlKCdteS1zZWNyZXQnKTtcbiAqIGNvbnN0IHZhbGlkYXRpb24gPSBhd2FpdCBzZWN1cml0eS52YWxpZGF0ZVJlcXVlc3QocmVxKTtcbiAqIGlmICghdmFsaWRhdGlvbi52YWxpZCkge1xuICogICByZXR1cm4gbmV3IFJlc3BvbnNlKCdVbmF1dGhvcml6ZWQnLCB7IHN0YXR1czogNDAxIH0pO1xuICogfVxuICogY29uc3QgcGF5bG9hZCA9IHZhbGlkYXRpb24ucGF5bG9hZDtcbiAqIGBgYFxuICovXG5leHBvcnQgY2xhc3MgV2ViaG9va1NlY3VyaXR5U2VydmljZSB7XG4gIHByaXZhdGUgc2VjcmV0OiBzdHJpbmc7XG4gIHByaXZhdGUgc3RyaWN0TW9kZTogYm9vbGVhbjtcblxuICAvKipcbiAgICogQHBhcmFtIHNlY3JldCAtIEhNQUMgc2VjcmV0IGZvciBzaWduYXR1cmUgdmFsaWRhdGlvblxuICAgKiBAcGFyYW0gc3RyaWN0TW9kZSAtIElmIHRydWUsIHJlamVjdHMgcmVxdWVzdHMgd2l0aG91dCBzaWduYXR1cmVzLiBEZWZhdWx0OiBmYWxzZVxuICAgKi9cbiAgY29uc3RydWN0b3Ioc2VjcmV0OiBzdHJpbmcsIHN0cmljdE1vZGUgPSBmYWxzZSkge1xuICAgIHRoaXMuc2VjcmV0ID0gc2VjcmV0O1xuICAgIHRoaXMuc3RyaWN0TW9kZSA9IHN0cmljdE1vZGU7XG4gIH1cblxuICAvKipcbiAgICogVmFsaWRhdGVzIHdlYmhvb2sgcmVxdWVzdCBzaWduYXR1cmUgYW5kIHJldHVybnMgcGFyc2VkIHBheWxvYWQuXG4gICAqL1xuICBhc3luYyB2YWxpZGF0ZVJlcXVlc3QocmVxOiBSZXF1ZXN0KTogUHJvbWlzZTx7XG4gICAgdmFsaWQ6IGJvb2xlYW47XG4gICAgcGF5bG9hZDogc3RyaW5nIHwgbnVsbDtcbiAgICBlcnJvcj86IHN0cmluZztcbiAgICBzaWduYXR1cmVGb3VuZDogYm9vbGVhbjtcbiAgICBzaWduYXR1cmVWYWxpZDogYm9vbGVhbjtcbiAgfT4ge1xuICAgIGNvbnN0IHNpZ25hdHVyZSA9IGV4dHJhY3RTaWduYXR1cmVGcm9tSGVhZGVycyhyZXEuaGVhZGVycyk7XG4gICAgY29uc3Qgc2lnbmF0dXJlRm91bmQgPSBzaWduYXR1cmUgIT09IG51bGw7XG5cbiAgICAvLyBSZWFkIGJvZHlcbiAgICBsZXQgcGF5bG9hZDogc3RyaW5nO1xuICAgIHRyeSB7XG4gICAgICBwYXlsb2FkID0gYXdhaXQgcmVxLnRleHQoKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgdmFsaWQ6IGZhbHNlLFxuICAgICAgICBwYXlsb2FkOiBudWxsLFxuICAgICAgICBlcnJvcjogJ0ZhaWxlZCB0byByZWFkIHJlcXVlc3QgYm9keScsXG4gICAgICAgIHNpZ25hdHVyZUZvdW5kLFxuICAgICAgICBzaWduYXR1cmVWYWxpZDogZmFsc2UsXG4gICAgICB9O1xuICAgIH1cblxuICAgIC8vIElmIG5vIHNpZ25hdHVyZSBhbmQgc3RyaWN0IG1vZGUsIHJlamVjdFxuICAgIGlmICghc2lnbmF0dXJlRm91bmQgJiYgdGhpcy5zdHJpY3RNb2RlKSB7XG4gICAgICBjb25zb2xlLndhcm4oJ1tITUFDXSBTdHJpY3QgbW9kZTogcmVqZWN0aW5nIHJlcXVlc3Qgd2l0aG91dCBzaWduYXR1cmUnKTtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHZhbGlkOiBmYWxzZSxcbiAgICAgICAgcGF5bG9hZCxcbiAgICAgICAgZXJyb3I6ICdNaXNzaW5nIHdlYmhvb2sgc2lnbmF0dXJlJyxcbiAgICAgICAgc2lnbmF0dXJlRm91bmQ6IGZhbHNlLFxuICAgICAgICBzaWduYXR1cmVWYWxpZDogZmFsc2UsXG4gICAgICB9O1xuICAgIH1cblxuICAgIC8vIElmIG5vIHNpZ25hdHVyZSBhbmQgbm90IHN0cmljdCBtb2RlLCBhbGxvdyAoZm9yIGJhY2t3YXJkcyBjb21wYXRpYmlsaXR5KVxuICAgIGlmICghc2lnbmF0dXJlRm91bmQpIHtcbiAgICAgIGNvbnNvbGUuaW5mbygnW0hNQUNdIE5vIHNpZ25hdHVyZSBmb3VuZCwgYWxsb3dpbmcgcmVxdWVzdCAobm9uLXN0cmljdCBtb2RlKScpO1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgdmFsaWQ6IHRydWUsXG4gICAgICAgIHBheWxvYWQsXG4gICAgICAgIHNpZ25hdHVyZUZvdW5kOiBmYWxzZSxcbiAgICAgICAgc2lnbmF0dXJlVmFsaWQ6IGZhbHNlLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICAvLyBWYWxpZGF0ZSBzaWduYXR1cmVcbiAgICBjb25zdCBzaWduYXR1cmVWYWxpZCA9IGF3YWl0IHZlcmlmeUhtYWNTaWduYXR1cmUocGF5bG9hZCwgc2lnbmF0dXJlLCB0aGlzLnNlY3JldCk7XG5cbiAgICBpZiAoIXNpZ25hdHVyZVZhbGlkKSB7XG4gICAgICBjb25zb2xlLndhcm4oJ1tITUFDXSBJbnZhbGlkIHNpZ25hdHVyZSByZWNlaXZlZCcpO1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgdmFsaWQ6IGZhbHNlLFxuICAgICAgICBwYXlsb2FkLFxuICAgICAgICBlcnJvcjogJ0ludmFsaWQgd2ViaG9vayBzaWduYXR1cmUnLFxuICAgICAgICBzaWduYXR1cmVGb3VuZDogdHJ1ZSxcbiAgICAgICAgc2lnbmF0dXJlVmFsaWQ6IGZhbHNlLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zb2xlLmluZm8oJ1tITUFDXSBTaWduYXR1cmUgdmFsaWRhdGVkIHN1Y2Nlc3NmdWxseScpO1xuICAgIHJldHVybiB7XG4gICAgICB2YWxpZDogdHJ1ZSxcbiAgICAgIHBheWxvYWQsXG4gICAgICBzaWduYXR1cmVGb3VuZDogdHJ1ZSxcbiAgICAgIHNpZ25hdHVyZVZhbGlkOiB0cnVlLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHNpZ25hdHVyZSBmb3IgYSBwYXlsb2FkICh1c2VmdWwgZm9yIHRlc3Rpbmcgb3Igb3V0Z29pbmcgd2ViaG9va3MpLlxuICAgKi9cbiAgYXN5bmMgc2lnblBheWxvYWQocGF5bG9hZDogc3RyaW5nKTogUHJvbWlzZTxzdHJpbmc+IHtcbiAgICBjb25zdCBlbmNvZGVyID0gbmV3IFRleHRFbmNvZGVyKCk7XG4gICAgY29uc3Qga2V5RGF0YSA9IGVuY29kZXIuZW5jb2RlKHRoaXMuc2VjcmV0KTtcbiAgICBcbiAgICBjb25zdCBjcnlwdG9LZXkgPSBhd2FpdCBjcnlwdG8uc3VidGxlLmltcG9ydEtleShcbiAgICAgICdyYXcnLFxuICAgICAga2V5RGF0YSxcbiAgICAgIHsgbmFtZTogJ0hNQUMnLCBoYXNoOiAnU0hBLTI1NicgfSxcbiAgICAgIGZhbHNlLFxuICAgICAgWydzaWduJ11cbiAgICApO1xuXG4gICAgY29uc3QgcGF5bG9hZEJ5dGVzID0gZW5jb2Rlci5lbmNvZGUocGF5bG9hZCk7XG4gICAgY29uc3Qgc2lnbmF0dXJlQnVmZmVyID0gYXdhaXQgY3J5cHRvLnN1YnRsZS5zaWduKCdITUFDJywgY3J5cHRvS2V5LCBwYXlsb2FkQnl0ZXMpO1xuICAgIFxuICAgIGNvbnN0IHNpZ25hdHVyZSA9IEFycmF5LmZyb20obmV3IFVpbnQ4QXJyYXkoc2lnbmF0dXJlQnVmZmVyKSlcbiAgICAgIC5tYXAoYiA9PiBiLnRvU3RyaW5nKDE2KS5wYWRTdGFydCgyLCAnMCcpKVxuICAgICAgLmpvaW4oJycpO1xuXG4gICAgcmV0dXJuIGBzaGEyNTY9JHtzaWduYXR1cmV9YDtcbiAgfVxufVxuXG4vKipcbiAqIENyZWF0ZXMgYSB3ZWJob29rIHNlY3VyaXR5IG1pZGRsZXdhcmUgZm9yIERlbm8gc2VydmUgaGFuZGxlcnMuXG4gKiBcbiAqIFVzYWdlOlxuICogYGBgdHlwZXNjcmlwdFxuICogY29uc3QgdmFsaWRhdGVXZWJob29rID0gY3JlYXRlV2ViaG9va1ZhbGlkYXRvcihEZW5vLmVudi5nZXQoJ1dFQkhPT0tfU0VDUkVUJykhKTtcbiAqIFxuICogc2VydmUoYXN5bmMgKHJlcSkgPT4ge1xuICogICBjb25zdCB2YWxpZGF0aW9uID0gYXdhaXQgdmFsaWRhdGVXZWJob29rKHJlcSk7XG4gKiAgIGlmICghdmFsaWRhdGlvbi52YWxpZCkge1xuICogICAgIHJldHVybiBuZXcgUmVzcG9uc2UodmFsaWRhdGlvbi5lcnJvciwgeyBzdGF0dXM6IDQwMSB9KTtcbiAqICAgfVxuICogICBjb25zdCBwYXlsb2FkID0gSlNPTi5wYXJzZSh2YWxpZGF0aW9uLnBheWxvYWQhKTtcbiAqICAgLy8gLi4uIGhhbmRsZSB3ZWJob29rXG4gKiB9KTtcbiAqIGBgYFxuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlV2ViaG9va1ZhbGlkYXRvcihzZWNyZXQ6IHN0cmluZywgc3RyaWN0TW9kZSA9IGZhbHNlKSB7XG4gIGNvbnN0IHNlcnZpY2UgPSBuZXcgV2ViaG9va1NlY3VyaXR5U2VydmljZShzZWNyZXQsIHN0cmljdE1vZGUpO1xuICByZXR1cm4gKHJlcTogUmVxdWVzdCkgPT4gc2VydmljZS52YWxpZGF0ZVJlcXVlc3QocmVxKTtcbn1cblxuLyoqXG4gKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAqIFdlYmhvb2sgYXV0aCBTSEFET1cgTU9ERSBoZWxwZXJzXG4gKiAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbiAqIEludHJvZHVjZWQgdG8gb2JzZXJ2ZSwgdmlhIHByb2R1Y3Rpb24gbG9ncywgd2hldGhlciB3ZWJob29rLXNpZ25hdHVyZVxuICogc2VjcmV0cyBhcmUgY29ycmVjdGx5IGNvbmZpZ3VyZWQgb24gYm90aCBzaWRlcyAoU3VwYWJhc2UgU2VjcmV0cyArIHRoZVxuICogZXh0ZXJuYWwgcHJvdmlkZXIpIEJFRk9SRSBhIGZ1dHVyZSBQUiBmbGlwcyB0aGVzZSBjaGVja3MgdG8gZW5mb3JjZW1lbnRcbiAqICg0MDEgb24gaW52YWxpZC9taXNzaW5nIHNpZ25hdHVyZSkuXG4gKlxuICogQ09OVFJBQ1Q6IG5vbmUgb2YgdGhlc2UgaGVscGVycyBldmVyIHRocm93LCBhbmQgdGhlaXIgcmV0dXJuIHZhbHVlIG11c3RcbiAqIE5FVkVSIGJlIHVzZWQgdG8gZ2F0ZS9zaG9ydC1jaXJjdWl0IHRoZSBIVFRQIHJlc3BvbnNlLiBUaGV5IG9ubHkgdmFsaWRhdGVcbiAqICsgbG9nIHdpdGggdGhlIGBbV0VCSE9PS19BVVRIX1NIQURPV11gIG1hcmtlciBzbyBvcHMgY2FuIGdyZXAgbG9ncyBsYXRlci5cbiAqL1xuXG5leHBvcnQgaW50ZXJmYWNlIFdlYmhvb2tBdXRoU2hhZG93UmVzdWx0IHtcbiAgc2lnbmF0dXJlUHJlc2VudDogYm9vbGVhbjtcbiAgc2lnbmF0dXJlVmFsaWQ6IGJvb2xlYW47XG4gIHJlYXNvbjogJ21pc3Npbmdfc2lnbmF0dXJlJyB8ICdtaXNzaW5nX3NlY3JldCcgfCAndmFsaWQnIHwgJ2ludmFsaWRfc2lnbmF0dXJlJztcbn1cblxuLyoqXG4gKiBTaGFkb3ctdmFsaWRhdGVzIGEgc2ltcGxlIEhNQUMtU0hBMjU2LW92ZXItcmF3LWJvZHkgc2lnbmF0dXJlIChmb3JtYXRzXG4gKiBgc2hhMjU2PTxoZXg+YCBvciBiYXJlIGA8aGV4PmApLCBmb3VuZCB2aWEgYGV4dHJhY3RTaWduYXR1cmVGcm9tSGVhZGVyc2AuXG4gKiBTdWl0YWJsZSBmb3IgcHJvdmlkZXJzIHRoYXQgc2lnbiB0aGUgd2hvbGUgcGF5bG9hZCBkaXJlY3RseSAoRXZvbHV0aW9uXG4gKiBBUEkncyBgeC1ldm9sdXRpb24tc2lnbmF0dXJlYCwgTWV0YS9XaGF0c0FwcCBDbG91ZCdzIGB4LWh1Yi1zaWduYXR1cmUtMjU2YCkuXG4gKlxuICogTmV2ZXIgYmxvY2tzIOKAlCBsb2dzIHRoZSBvdXRjb21lIGFuZCByZXR1cm5zIGl0IGZvciBjYWxsZXJzIHRoYXQgd2FudCB0b1xuICogaW5zcGVjdCBpdCAoZS5nLiB0ZXN0cyksIGJ1dCB0aGUgYm9vbGVhbiBNVVNUIE5PVCBnYXRlIHRoZSByZXNwb25zZS5cbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGxvZ1dlYmhvb2tBdXRoU2hhZG93KFxuICBoYW5kbGVyTmFtZTogc3RyaW5nLFxuICBoZWFkZXJzOiBIZWFkZXJzLFxuICBwYXlsb2FkOiBzdHJpbmcsXG4gIHNlY3JldDogc3RyaW5nIHwgdW5kZWZpbmVkIHwgbnVsbCxcbiAgZXhwZWN0ZWRIZWFkZXI/OiBzdHJpbmcsXG4pOiBQcm9taXNlPFdlYmhvb2tBdXRoU2hhZG93UmVzdWx0PiB7XG4gIC8vIFNlbSBleHBlY3RlZEhlYWRlciwgZXh0cmFjdFNpZ25hdHVyZUZyb21IZWFkZXJzIGVzY29saGUgcGVsYSBvcmRlbSBkZVxuICAvLyBwcmVjZWRlbmNpYSBnZW5lcmljYSBlIHBvZGUgdmFsaWRhciBvIGhlYWRlciBkZSBvdXRybyBwcm92ZWRvciwgcHJvZHV6aW5kb1xuICAvLyByZXN1bHRhZG8gc29tYnJhIGZhbHNvLiBIYW5kbGVycyBxdWUgc2FiZW0gc2V1IGhlYWRlciBwYXNzYW0gZWxlIGFxdWkuXG4gIGNvbnN0IHNpZ25hdHVyZSA9IGV4cGVjdGVkSGVhZGVyXG4gICAgPyBoZWFkZXJzLmdldChleHBlY3RlZEhlYWRlcilcbiAgICA6IGV4dHJhY3RTaWduYXR1cmVGcm9tSGVhZGVycyhoZWFkZXJzKTtcblxuICBpZiAoIXNpZ25hdHVyZSkge1xuICAgIGNvbnNvbGUud2FybihgW1dFQkhPT0tfQVVUSF9TSEFET1ddICR7aGFuZGxlck5hbWV9OiBhc3NpbmF0dXJhIGF1c2VudGUvaW52YWxpZGEg4oCUIG1vZG8gc29tYnJhLCByZXF1aXNpY2FvIHByb2Nlc3NhZGEgbWVzbW8gYXNzaW1gKTtcbiAgICByZXR1cm4geyBzaWduYXR1cmVQcmVzZW50OiBmYWxzZSwgc2lnbmF0dXJlVmFsaWQ6IGZhbHNlLCByZWFzb246ICdtaXNzaW5nX3NpZ25hdHVyZScgfTtcbiAgfVxuXG4gIGlmICghc2VjcmV0KSB7XG4gICAgY29uc29sZS53YXJuKGBbV0VCSE9PS19BVVRIX1NIQURPV10gJHtoYW5kbGVyTmFtZX06IGFzc2luYXR1cmEgcHJlc2VudGUgbWFzIHNlY3JldCBuYW8gY29uZmlndXJhZG8gbm8gYW1iaWVudGUg4oCUIG1vZG8gc29tYnJhLCByZXF1aXNpY2FvIHByb2Nlc3NhZGEgbWVzbW8gYXNzaW1gKTtcbiAgICByZXR1cm4geyBzaWduYXR1cmVQcmVzZW50OiB0cnVlLCBzaWduYXR1cmVWYWxpZDogZmFsc2UsIHJlYXNvbjogJ21pc3Npbmdfc2VjcmV0JyB9O1xuICB9XG5cbiAgY29uc3QgdmFsaWQgPSBhd2FpdCB2ZXJpZnlIbWFjU2lnbmF0dXJlKHBheWxvYWQsIHNpZ25hdHVyZSwgc2VjcmV0KTtcbiAgaWYgKCF2YWxpZCkge1xuICAgIGNvbnNvbGUud2FybihgW1dFQkhPT0tfQVVUSF9TSEFET1ddICR7aGFuZGxlck5hbWV9OiBhc3NpbmF0dXJhIHByZXNlbnRlIG1hcyBpbnZhbGlkYSDigJQgbW9kbyBzb21icmEsIHJlcXVpc2ljYW8gcHJvY2Vzc2FkYSBtZXNtbyBhc3NpbWApO1xuICAgIHJldHVybiB7IHNpZ25hdHVyZVByZXNlbnQ6IHRydWUsIHNpZ25hdHVyZVZhbGlkOiBmYWxzZSwgcmVhc29uOiAnaW52YWxpZF9zaWduYXR1cmUnIH07XG4gIH1cblxuICAvLyBGaWNhIGVtIHdhcm4gcG9ycXVlIG8gZXNsaW50IGRvIHJlcG8gc28gcGVybWl0ZSBjb25zb2xlLndhcm4vZXJyb3IgZW1cbiAgLy8gZWRnZSBmdW5jdGlvbnM7IG8gbWFyY2Fkb3IgJzonIGFzc2luYXR1cmEgdmFsaWRhJyBqYSBzZXBhcmEgZXN0ZSBjYXNvIGRvc1xuICAvLyByYW1vcyBkZSBhbm9tYWxpYSBudW0gZ3JlcC5cbiAgY29uc29sZS53YXJuKGBbV0VCSE9PS19BVVRIX1NIQURPV10gJHtoYW5kbGVyTmFtZX06IGFzc2luYXR1cmEgdmFsaWRhYCk7XG4gIHJldHVybiB7IHNpZ25hdHVyZVByZXNlbnQ6IHRydWUsIHNpZ25hdHVyZVZhbGlkOiB0cnVlLCByZWFzb246ICd2YWxpZCcgfTtcbn1cblxuLyoqXG4gKiBTaGFkb3ctdmFsaWRhdGVzIEVsZXZlbkxhYnMnIGBFbGV2ZW5MYWJzLVNpZ25hdHVyZWAgaGVhZGVyIChmb3JtYXRcbiAqIGB0PTx1bml4X3NlY29uZHM+LHYwPTxobWFjX3NoYTI1Nl9oZXg+YCwgSE1BQyBjb21wdXRlZCBvdmVyXG4gKiBgJHt0fS4ke3BheWxvYWR9YCBwZXIgRWxldmVuTGFicycgZG9jdW1lbnRlZCBITUFDIHNjaGVtZSkuIEZhbGxzIGJhY2sgdG9cbiAqIGEgbGVnYWN5IGB4aS1zaWduYXR1cmVgIGhlYWRlciBuYW1lIGluIGNhc2Ugb2xkZXIgdG9vbGluZy9kb2NzIHVzZWQgaXQuXG4gKlxuICogTmV2ZXIgYmxvY2tzIOKAlCBzaGFkb3cgbW9kZSBvbmx5LlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gbG9nRWxldmVuTGFic0F1dGhTaGFkb3coXG4gIGhlYWRlcnM6IEhlYWRlcnMsXG4gIHBheWxvYWQ6IHN0cmluZyxcbiAgc2VjcmV0OiBzdHJpbmcgfCB1bmRlZmluZWQgfCBudWxsLFxuKTogUHJvbWlzZTxXZWJob29rQXV0aFNoYWRvd1Jlc3VsdD4ge1xuICBjb25zdCBzaWduYXR1cmVIZWFkZXIgPSBoZWFkZXJzLmdldCgnZWxldmVubGFicy1zaWduYXR1cmUnKSB8fCBoZWFkZXJzLmdldCgneGktc2lnbmF0dXJlJyk7XG5cbiAgaWYgKCFzaWduYXR1cmVIZWFkZXIpIHtcbiAgICBjb25zb2xlLndhcm4oJ1tXRUJIT09LX0FVVEhfU0hBRE9XXSBlbGV2ZW5sYWJzLXdlYmhvb2s6IGFzc2luYXR1cmEgYXVzZW50ZS9pbnZhbGlkYSDigJQgbW9kbyBzb21icmEsIHJlcXVpc2ljYW8gcHJvY2Vzc2FkYSBtZXNtbyBhc3NpbScpO1xuICAgIHJldHVybiB7IHNpZ25hdHVyZVByZXNlbnQ6IGZhbHNlLCBzaWduYXR1cmVWYWxpZDogZmFsc2UsIHJlYXNvbjogJ21pc3Npbmdfc2lnbmF0dXJlJyB9O1xuICB9XG5cbiAgaWYgKCFzZWNyZXQpIHtcbiAgICBjb25zb2xlLndhcm4oJ1tXRUJIT09LX0FVVEhfU0hBRE9XXSBlbGV2ZW5sYWJzLXdlYmhvb2s6IGFzc2luYXR1cmEgcHJlc2VudGUgbWFzIHNlY3JldCBuYW8gY29uZmlndXJhZG8gbm8gYW1iaWVudGUg4oCUIG1vZG8gc29tYnJhLCByZXF1aXNpY2FvIHByb2Nlc3NhZGEgbWVzbW8gYXNzaW0nKTtcbiAgICByZXR1cm4geyBzaWduYXR1cmVQcmVzZW50OiB0cnVlLCBzaWduYXR1cmVWYWxpZDogZmFsc2UsIHJlYXNvbjogJ21pc3Npbmdfc2VjcmV0JyB9O1xuICB9XG5cbiAgdHJ5IHtcbiAgICBjb25zdCBwYXJ0czogUmVjb3JkPHN0cmluZywgc3RyaW5nPiA9IHt9O1xuICAgIGZvciAoY29uc3QgcGFydCBvZiBzaWduYXR1cmVIZWFkZXIuc3BsaXQoJywnKSkge1xuICAgICAgY29uc3QgZXFJbmRleCA9IHBhcnQuaW5kZXhPZignPScpO1xuICAgICAgaWYgKGVxSW5kZXggPT09IC0xKSBjb250aW51ZTtcbiAgICAgIHBhcnRzW3BhcnQuc2xpY2UoMCwgZXFJbmRleCkudHJpbSgpXSA9IHBhcnQuc2xpY2UoZXFJbmRleCArIDEpLnRyaW0oKTtcbiAgICB9XG4gICAgY29uc3QgdGltZXN0YW1wID0gcGFydHNbJ3QnXTtcbiAgICBjb25zdCB2MCA9IHBhcnRzWyd2MCddO1xuXG4gICAgaWYgKCF0aW1lc3RhbXAgfHwgIXYwKSB7XG4gICAgICBjb25zb2xlLndhcm4oJ1tXRUJIT09LX0FVVEhfU0hBRE9XXSBlbGV2ZW5sYWJzLXdlYmhvb2s6IGFzc2luYXR1cmEgYXVzZW50ZS9pbnZhbGlkYSDigJQgZm9ybWF0byBpbmVzcGVyYWRvIChlc3BlcmFkbyB0PS4uLix2MD0uLi4pLCBtb2RvIHNvbWJyYSwgcmVxdWlzaWNhbyBwcm9jZXNzYWRhIG1lc21vIGFzc2ltJyk7XG4gICAgICByZXR1cm4geyBzaWduYXR1cmVQcmVzZW50OiB0cnVlLCBzaWduYXR1cmVWYWxpZDogZmFsc2UsIHJlYXNvbjogJ2ludmFsaWRfc2lnbmF0dXJlJyB9O1xuICAgIH1cblxuICAgIGNvbnN0IHZhbGlkID0gYXdhaXQgdmVyaWZ5SG1hY1NpZ25hdHVyZShgJHt0aW1lc3RhbXB9LiR7cGF5bG9hZH1gLCB2MCwgc2VjcmV0KTtcbiAgICBpZiAoIXZhbGlkKSB7XG4gICAgICBjb25zb2xlLndhcm4oJ1tXRUJIT09LX0FVVEhfU0hBRE9XXSBlbGV2ZW5sYWJzLXdlYmhvb2s6IGFzc2luYXR1cmEgcHJlc2VudGUgbWFzIGludmFsaWRhIOKAlCBtb2RvIHNvbWJyYSwgcmVxdWlzaWNhbyBwcm9jZXNzYWRhIG1lc21vIGFzc2ltJyk7XG4gICAgICByZXR1cm4geyBzaWduYXR1cmVQcmVzZW50OiB0cnVlLCBzaWduYXR1cmVWYWxpZDogZmFsc2UsIHJlYXNvbjogJ2ludmFsaWRfc2lnbmF0dXJlJyB9O1xuICAgIH1cblxuICAgIGNvbnNvbGUud2FybignW1dFQkhPT0tfQVVUSF9TSEFET1ddIGVsZXZlbmxhYnMtd2ViaG9vazogYXNzaW5hdHVyYSB2YWxpZGEnKTtcbiAgICByZXR1cm4geyBzaWduYXR1cmVQcmVzZW50OiB0cnVlLCBzaWduYXR1cmVWYWxpZDogdHJ1ZSwgcmVhc29uOiAndmFsaWQnIH07XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgY29uc29sZS53YXJuKCdbV0VCSE9PS19BVVRIX1NIQURPV10gZWxldmVubGFicy13ZWJob29rOiBlcnJvIGFvIHByb2Nlc3NhciBhc3NpbmF0dXJhIOKAlCBtb2RvIHNvbWJyYSwgcmVxdWlzaWNhbyBwcm9jZXNzYWRhIG1lc21vIGFzc2ltJywgZXJyb3IpO1xuICAgIHJldHVybiB7IHNpZ25hdHVyZVByZXNlbnQ6IHRydWUsIHNpZ25hdHVyZVZhbGlkOiBmYWxzZSwgcmVhc29uOiAnaW52YWxpZF9zaWduYXR1cmUnIH07XG4gIH1cbn1cblxuLyoqXG4gKiBEZWNvZGVzIChXSVRIT1VUIGNyeXB0b2dyYXBoaWNhbGx5IHZlcmlmeWluZykgYSBHb29nbGUgUHViL1N1YiBPSURDIGJlYXJlclxuICogdG9rZW4gZnJvbSB0aGUgYEF1dGhvcml6YXRpb25gIGhlYWRlciBhbmQgbG9ncyBwcmVzZW5jZSArIGBhdWRgL2Bpc3NgXG4gKiBjbGFpbXMgZm9yIHNoYWRvdyBvYnNlcnZhdGlvbi5cbiAqXG4gKiBMSU1JVEFUSU9OOiB0aGlzIGRvZXMgTk9UIHZlcmlmeSB0aGUgSldUIHNpZ25hdHVyZSBhZ2FpbnN0IEdvb2dsZSdzXG4gKiBwdWJsaWMga2V5cyAoSldLUyksIG5vciBkb2VzIGl0IHZhbGlkYXRlIGF1ZGllbmNlL2lzc3VlciBhZ2FpbnN0IGV4cGVjdGVkXG4gKiB2YWx1ZXMuIEZ1bGwgT0lEQyB2ZXJpZmljYXRpb24gaXMgYSBmb2xsb3ctdXAgaXRlcmF0aW9uIOKAlCBzZWUgdGhlIFBSIGJvZHlcbiAqIGZvciBkZXRhaWxzLiBUaGlzIGlzIGludGVudGlvbmFsbHkgbG9nLW9ubHkgZm9yIHRoZSBzaGFkb3ctbW9kZSByb2xsb3V0LlxuICpcbiAqIE5ldmVyIGJsb2NrcyDigJQgc2hhZG93IG1vZGUgb25seS5cbiAqL1xuLyoqXG4gKiBnbWFpbC13ZWJob29rIGUgcHVibGljbyBlIGVzdGUgdG9rZW4gbmFvIHBhc3NvdSBwb3IgdmVyaWZpY2FjYW8gZGVcbiAqIGFzc2luYXR1cmE6IHF1YWxxdWVyIHVtIHBvZGUgZXNjb2xoZXIgYXVkL2lzcy4gU2VtIHNhbml0aXphciwgdW0gQ1IvTEYgbm9cbiAqIGNsYWltIGZvcmphIGxpbmhhcyBgW1dFQkhPT0tfQVVUSF9TSEFET1ddYCBpbnRlaXJhcyBubyBsb2cuXG4gKi9cbmZ1bmN0aW9uIHNhbml0aXplQ2xhaW1Gb3JMb2codmFsdWU6IHVua25vd24pOiBzdHJpbmcge1xuICBpZiAodHlwZW9mIHZhbHVlICE9PSAnc3RyaW5nJykgcmV0dXJuIHZhbHVlID09PSB1bmRlZmluZWQgPyAnKGF1c2VudGUpJyA6ICcoaW52YWxpZG8pJztcbiAgY29uc3QgZmxhdCA9IEFycmF5LmZyb20odmFsdWUsIChjaCkgPT4ge1xuICAgIGNvbnN0IGNvZGUgPSBjaC5jb2RlUG9pbnRBdCgwKSA/PyAwO1xuICAgIHJldHVybiBjb2RlIDwgMHgyMCB8fCBjb2RlID09PSAweDdmID8gJyAnIDogY2g7XG4gIH0pLmpvaW4oJycpO1xuICByZXR1cm4gZmxhdC5sZW5ndGggPiAyMDAgPyBgJHtmbGF0LnNsaWNlKDAsIDIwMCl94oCmKHRydW5jYWRvKWAgOiBmbGF0O1xufVxuXG5leHBvcnQgZnVuY3Rpb24gbG9nR21haWxPaWRjQXV0aFNoYWRvdyhoZWFkZXJzOiBIZWFkZXJzKTogdm9pZCB7XG4gIGNvbnN0IGF1dGhIZWFkZXIgPSBoZWFkZXJzLmdldCgnYXV0aG9yaXphdGlvbicpO1xuXG4gIGlmICghYXV0aEhlYWRlciB8fCAhYXV0aEhlYWRlci50b0xvd2VyQ2FzZSgpLnN0YXJ0c1dpdGgoJ2JlYXJlciAnKSkge1xuICAgIGNvbnNvbGUud2FybignW1dFQkhPT0tfQVVUSF9TSEFET1ddIGdtYWlsLXdlYmhvb2s6IGFzc2luYXR1cmEgYXVzZW50ZS9pbnZhbGlkYSDigJQgaGVhZGVyIEF1dGhvcml6YXRpb24gQmVhcmVyIChPSURDKSBhdXNlbnRlLCBtb2RvIHNvbWJyYSwgcmVxdWlzaWNhbyBwcm9jZXNzYWRhIG1lc21vIGFzc2ltJyk7XG4gICAgcmV0dXJuO1xuICB9XG5cbiAgY29uc3QgdG9rZW4gPSBhdXRoSGVhZGVyLnNsaWNlKGF1dGhIZWFkZXIuaW5kZXhPZignICcpICsgMSkudHJpbSgpO1xuICBjb25zdCBzZWdtZW50cyA9IHRva2VuLnNwbGl0KCcuJyk7XG4gIGlmIChzZWdtZW50cy5sZW5ndGggIT09IDMpIHtcbiAgICBjb25zb2xlLndhcm4oJ1tXRUJIT09LX0FVVEhfU0hBRE9XXSBnbWFpbC13ZWJob29rOiBhc3NpbmF0dXJhIGF1c2VudGUvaW52YWxpZGEg4oCUIHRva2VuIE9JREMgbWFsZm9ybWFkbyAobmFvIGUgdW0gSldUIHZhbGlkbyksIG1vZG8gc29tYnJhLCByZXF1aXNpY2FvIHByb2Nlc3NhZGEgbWVzbW8gYXNzaW0nKTtcbiAgICByZXR1cm47XG4gIH1cblxuICB0cnkge1xuICAgIGNvbnN0IGNsYWltcyA9IEpTT04ucGFyc2UoZGVjb2RlSnd0U2VnbWVudChzZWdtZW50c1sxXSkpIGFzIHsgYXVkPzogc3RyaW5nOyBpc3M/OiBzdHJpbmcgfTtcbiAgICBjb25zb2xlLndhcm4oXG4gICAgICBgW1dFQkhPT0tfQVVUSF9TSEFET1ddIGdtYWlsLXdlYmhvb2s6IHRva2VuIE9JREMgcHJlc2VudGUgKGFzc2luYXR1cmEgTkFPIHZlcmlmaWNhZGEgbmVzdGEgZXRhcGEg4oCUIHZlciBsaW1pdGFjYW8gbm8gUFIpIGF1ZD0ke3Nhbml0aXplQ2xhaW1Gb3JMb2coY2xhaW1zLmF1ZCl9IGlzcz0ke3Nhbml0aXplQ2xhaW1Gb3JMb2coY2xhaW1zLmlzcyl9YFxuICAgICk7XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgY29uc29sZS53YXJuKCdbV0VCSE9PS19BVVRIX1NIQURPV10gZ21haWwtd2ViaG9vazogYXNzaW5hdHVyYSBhdXNlbnRlL2ludmFsaWRhIOKAlCBmYWxoYSBhbyBkZWNvZGlmaWNhciBwYXlsb2FkIGRvIEpXVCwgbW9kbyBzb21icmEsIHJlcXVpc2ljYW8gcHJvY2Vzc2FkYSBtZXNtbyBhc3NpbScsIGVycm9yKTtcbiAgfVxufVxuXG5mdW5jdGlvbiBkZWNvZGVKd3RTZWdtZW50KHNlZ21lbnQ6IHN0cmluZyk6IHN0cmluZyB7XG4gIGNvbnN0IG5vcm1hbGl6ZWQgPSBzZWdtZW50LnJlcGxhY2UoLy0vZywgJysnKS5yZXBsYWNlKC9fL2csICcvJyk7XG4gIGNvbnN0IHBhZGRlZCA9IG5vcm1hbGl6ZWQucGFkRW5kKG5vcm1hbGl6ZWQubGVuZ3RoICsgKCg0IC0gKG5vcm1hbGl6ZWQubGVuZ3RoICUgNCkpICUgNCksICc9Jyk7XG4gIGNvbnN0IGJpbmFyeSA9IGF0b2IocGFkZGVkKTtcbiAgY29uc3QgYnl0ZXMgPSBVaW50OEFycmF5LmZyb20oYmluYXJ5LCAoYykgPT4gYy5jaGFyQ29kZUF0KDApKTtcbiAgcmV0dXJuIG5ldyBUZXh0RGVjb2RlcigndXRmLTgnKS5kZWNvZGUoYnl0ZXMpO1xufVxuXG5mdW5jdGlvbiBkZWNvZGVKd3RTZWdtZW50Qnl0ZXMoc2VnbWVudDogc3RyaW5nKTogVWludDhBcnJheTxBcnJheUJ1ZmZlcj4ge1xuICBjb25zdCBub3JtYWxpemVkID0gc2VnbWVudC5yZXBsYWNlKC8tL2csICcrJykucmVwbGFjZSgvXy9nLCAnLycpO1xuICBjb25zdCBwYWRkZWQgPSBub3JtYWxpemVkLnBhZEVuZChub3JtYWxpemVkLmxlbmd0aCArICgoNCAtIChub3JtYWxpemVkLmxlbmd0aCAlIDQpKSAlIDQpLCAnPScpO1xuICBjb25zdCBiaW5hcnkgPSBhdG9iKHBhZGRlZCk7XG4gIGNvbnN0IGJ5dGVzID0gbmV3IFVpbnQ4QXJyYXkoYmluYXJ5Lmxlbmd0aCk7XG4gIGZvciAobGV0IGkgPSAwOyBpIDwgYmluYXJ5Lmxlbmd0aDsgaSsrKSBieXRlc1tpXSA9IGJpbmFyeS5jaGFyQ29kZUF0KGkpO1xuICByZXR1cm4gYnl0ZXM7XG59XG5cbi8qKlxuICogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gKiBWZXJpZmljYcOnw6NvIEJMT1FVRUFOVEUgZGUgYXV0ZW50aWNpZGFkZSAoUjItQVBJLTAyMSlcbiAqIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuICogQW8gY29udHLDoXJpbyBkb3MgaGVscGVycyBbV0VCSE9PS19BVVRIX1NIQURPV10gYWNpbWEg4oCUIHF1ZSBwb3IgY29udHJhdG8gbnVuY2FcbiAqIGJsb3F1ZWlhbSDigJQgbyB2ZXJlZGl0byBkZXN0YXMgZnVuw6fDtWVzIERFQ0lERSBhIHJlc3Bvc3RhOiBxdWVtIGNoYW1hIHJlamVpdGFcbiAqIGNvbSA0MDEgcXVhbmRvIGBva2AgbsOjbyDDqSB0cnVlLCBhbnRlcyBkZSBxdWFscXVlciBlZmVpdG8gKGJhbmNvL3Byb3ZlZG9yKS5cbiAqIFRvZGFzIGZhbGhhbSBmZWNoYWRvOiBzZW0gYSBjcmVkZW5jaWFsIGVzcGVyYWRhIGNvbmZpZ3VyYWRhIChzZWNyZXQsIEpXS1MsXG4gKiBhdWRpZW5jZSksIGEgcmVxdWlzacOnw6NvIMOpIHJlY3VzYWRhLCBudW5jYSBwcm9jZXNzYWRhLlxuICovXG5cbmV4cG9ydCB0eXBlIFdlYmhvb2tBdXRoRmFpbHVyZVJlYXNvbiA9XG4gIHwgJ21pc3Npbmdfc2VjcmV0J1xuICB8ICdtaXNzaW5nX2F1ZGllbmNlJ1xuICB8ICdtaXNzaW5nX3NpZ25hdHVyZSdcbiAgfCAnbWFsZm9ybWVkX3NpZ25hdHVyZSdcbiAgfCAnaW52YWxpZF9zaWduYXR1cmUnXG4gIHwgJ21hbGZvcm1lZF90b2tlbidcbiAgfCAnandrc191bmF2YWlsYWJsZSdcbiAgfCAndW5rbm93bl9raWQnXG4gIHwgJ2JhZF9pc3N1ZXInXG4gIHwgJ2JhZF9hdWRpZW5jZSdcbiAgfCAndG9rZW5fZXhwaXJlZCdcbiAgfCAnYmFkX2VtYWlsJztcblxuZXhwb3J0IHR5cGUgV2ViaG9va0F1dGhWZXJkaWN0ID1cbiAgfCB7IG9rOiB0cnVlOyByZWFzb246ICd2YWxpZCc7IGVtYWlsPzogc3RyaW5nIH1cbiAgfCB7IG9rOiBmYWxzZTsgcmVhc29uOiBXZWJob29rQXV0aEZhaWx1cmVSZWFzb24gfTtcblxuLyoqXG4gKiBWZXJpZmljYcOnw6NvIGJsb3F1ZWFudGUgZG8gYHgtaHViLXNpZ25hdHVyZS0yNTZgIGRhIE1ldGEvV2hhdHNBcHAgQ2xvdWQ6XG4gKiBITUFDLVNIQTI1NiBoZXggZG8gY29ycG8gY3J1IGNvbSBXSEFUU0FQUF9BUFBfU0VDUkVULiBTZW0gdGltZXN0YW1wIG5vXG4gKiBlc3F1ZW1hIGRhIE1ldGEg4oCUIG8gdsOtbmN1bG8gY29tIG8gY29ycG8gw6kgbyBxdWUgaW1wZWRlIHJlcGxheS9hZHVsdGVyYcOnw6NvLlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gdmVyaWZ5TWV0YVdlYmhvb2tTaWduYXR1cmUoXG4gIGhlYWRlcnM6IEhlYWRlcnMsXG4gIHBheWxvYWQ6IHN0cmluZyxcbiAgc2VjcmV0OiBzdHJpbmcgfCB1bmRlZmluZWQgfCBudWxsLFxuKTogUHJvbWlzZTxXZWJob29rQXV0aFZlcmRpY3Q+IHtcbiAgaWYgKCFzZWNyZXQpIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiAnbWlzc2luZ19zZWNyZXQnIH07XG5cbiAgY29uc3QgaGVhZGVyID0gaGVhZGVycy5nZXQoJ3gtaHViLXNpZ25hdHVyZS0yNTYnKTtcbiAgaWYgKCFoZWFkZXIpIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiAnbWlzc2luZ19zaWduYXR1cmUnIH07XG5cbiAgaWYgKCEvXnNoYTI1Nj1bMC05YS1mXXs2NH0kL2kudGVzdChoZWFkZXIudHJpbSgpKSkge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiAnbWFsZm9ybWVkX3NpZ25hdHVyZScgfTtcbiAgfVxuXG4gIGNvbnN0IHZhbGlkID0gYXdhaXQgdmVyaWZ5SG1hY1NpZ25hdHVyZShwYXlsb2FkLCBoZWFkZXIudHJpbSgpLCBzZWNyZXQpO1xuICByZXR1cm4gdmFsaWRcbiAgICA/IHsgb2s6IHRydWUsIHJlYXNvbjogJ3ZhbGlkJyB9XG4gICAgOiB7IG9rOiBmYWxzZSwgcmVhc29uOiAnaW52YWxpZF9zaWduYXR1cmUnIH07XG59XG5cbi8qKlxuICogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gKiBPSURDIGRvIEdvb2dsZSBQdWIvU3ViIChwdXNoKSDigJQgdmVyaWZpY2HDp8OjbyBSRUFMIGRvIEpXVCBSUzI1NlxuICogLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4gKiBPIHB1c2ggZG8gUHViL1N1YiBwb2RlIHNlciBjb25maWd1cmFkbyBjb20gdW0gdG9rZW4gT0lEQyAoc2VydmljZSBhY2NvdW50KS5cbiAqIE8gdG9rZW4gY2hlZ2EgZW0gYEF1dGhvcml6YXRpb246IEJlYXJlciA8and0PmA7IGEgYXNzaW5hdHVyYSDDqSB2ZXJpZmljYWRhXG4gKiBjb250cmEgbyBKV0tTIHDDumJsaWNvIGRvIEdvb2dsZSBlIG9zIGNsYWltcyBjb25mZXJlbSBpc3N1ZXIsIGF1ZGllbmNlXG4gKiAoY29uZmlndXJhZGEgbmEgc3Vic2NyaXB0aW9uKSwgamFuZWxhIGRlIHZhbGlkYWRlIGUgaWRlbnRpZGFkZSBkbyBlbWlzc29yLlxuICovXG5cbmNvbnN0IEdPT0dMRV9KV0tTX1VSTCA9ICdodHRwczovL3d3dy5nb29nbGVhcGlzLmNvbS9vYXV0aDIvdjMvY2VydHMnO1xuY29uc3QgR09PR0xFX09JRENfSVNTVUVSUyA9IG5ldyBTZXQoWydhY2NvdW50cy5nb29nbGUuY29tJywgJ2h0dHBzOi8vYWNjb3VudHMuZ29vZ2xlLmNvbSddKTtcbmNvbnN0IE9JRENfTEVFV0FZX1NFQ09ORFMgPSA2MDtcbmNvbnN0IEpXS1NfQ0FDSEVfVFRMX01TID0gMTUgKiA2MCAqIDEwMDA7XG5cbnR5cGUgR29vZ2xlSndrID0gSnNvbldlYktleSAmIHsga2lkPzogc3RyaW5nIH07XG5cbmNvbnN0IGdvb2dsZUp3a3NDYWNoZSA9IG5ldyBNYXA8c3RyaW5nLCB7IGtleXM6IEdvb2dsZUp3a1tdOyBleHBpcmVzQXQ6IG51bWJlciB9PigpO1xuXG5hc3luYyBmdW5jdGlvbiBmZXRjaEdvb2dsZUp3a3MoXG4gIGp3a3NVcmw6IHN0cmluZyxcbiAgZmV0Y2hlcjogdHlwZW9mIGZldGNoLFxuICBmb3JjZVJlZnJlc2ggPSBmYWxzZSxcbik6IFByb21pc2U8R29vZ2xlSndrW10gfCBudWxsPiB7XG4gIGNvbnN0IGNhY2hlZCA9IGdvb2dsZUp3a3NDYWNoZS5nZXQoandrc1VybCk7XG4gIGlmICghZm9yY2VSZWZyZXNoICYmIGNhY2hlZCAmJiBjYWNoZWQuZXhwaXJlc0F0ID4gRGF0ZS5ub3coKSkgcmV0dXJuIGNhY2hlZC5rZXlzO1xuXG4gIHRyeSB7XG4gICAgY29uc3QgcmVzID0gYXdhaXQgZmV0Y2hlcihqd2tzVXJsKTtcbiAgICBpZiAoIXJlcy5vaykgcmV0dXJuIG51bGw7XG4gICAgY29uc3QgYm9keTogdW5rbm93biA9IGF3YWl0IHJlcy5qc29uKCk7XG4gICAgY29uc3Qga2V5cyA9IChib2R5IGFzIHsga2V5cz86IHVua25vd24gfSk/LmtleXM7XG4gICAgaWYgKCFBcnJheS5pc0FycmF5KGtleXMpKSByZXR1cm4gbnVsbDtcbiAgICBnb29nbGVKd2tzQ2FjaGUuc2V0KGp3a3NVcmwsIHsga2V5czoga2V5cyBhcyBHb29nbGVKd2tbXSwgZXhwaXJlc0F0OiBEYXRlLm5vdygpICsgSldLU19DQUNIRV9UVExfTVMgfSk7XG4gICAgcmV0dXJuIGtleXMgYXMgR29vZ2xlSndrW107XG4gIH0gY2F0Y2gge1xuICAgIHJldHVybiBudWxsO1xuICB9XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgR29vZ2xlT2lkY1ZlcmlmeU9wdGlvbnMge1xuICAvKipcbiAgICogYGF1ZGAgZXNwZXJhZG8g4oCUIGEgYXVkaWVuY2UgY29uZmlndXJhZGEgbmEgcHVzaCBzdWJzY3JpcHRpb24gZG8gUHViL1N1YlxuICAgKiAoZW0gZ2VyYWwgYSBVUkwgcMO6YmxpY2EgZG8gZW5kcG9pbnQpLiBPYnJpZ2F0w7NyaW86IHNlbSBlbGUgYSB2ZXJpZmljYcOnw6NvXG4gICAqIGZhbGhhIGZlY2hhZGEuXG4gICAqL1xuICBhdWRpZW5jZTogc3RyaW5nIHwgdW5kZWZpbmVkIHwgbnVsbDtcbiAgLyoqXG4gICAqIGBlbWFpbGAgZXhhdG8gZG8gc2VydmljZSBhY2NvdW50IGVtaXNzb3IgKGNsYWltIGBlbWFpbGAgZG8gdG9rZW4pLlxuICAgKiBPYnJpZ2F0w7NyaW86IHNlbSBlbGUgYSB2ZXJpZmljYcOnw6NvIGZhbGhhIGZlY2hhZGEgKGBtaXNzaW5nX3NlY3JldGApIOKAlFxuICAgKiB1bSBKV1QgR29vZ2xlIHbDoWxpZG8gY29tIGBhdWRgIGNvcnJldGEgTsODTyBwcm92YSBhIG9yaWdlbSwgcG9ycXVlXG4gICAqIHF1YWxxdWVyIHNlcnZpY2UgYWNjb3VudCBkZSBxdWFscXVlciBwcm9qZXRvIEdDUCBlbWl0ZSB0b2tlbiBjb21cbiAgICogYXVkaWVuY2UgYXJiaXRyw6FyaWEgKGEgYXVkaWVuY2Ugw6kgYSBVUkwgcMO6YmxpY2EsIGNvbmhlY2lkYSkuXG4gICAqL1xuICBleHBlY3RlZEVtYWlsPzogc3RyaW5nIHwgbnVsbDtcbiAgLyoqIFVSTCBkbyBKV0tTIOKAlCBwYWRyw6NvOiBlbmRwb2ludCBvZmljaWFsIGRvIEdvb2dsZS4gKi9cbiAgandrc1VybD86IHN0cmluZztcbiAgLyoqIGZldGNoIGluamV0w6F2ZWwgcGFyYSB0ZXN0ZS4gKi9cbiAgZmV0Y2hlcj86IHR5cGVvZiBmZXRjaDtcbiAgLyoqIHJlbMOzZ2lvIGluamV0w6F2ZWwgcGFyYSB0ZXN0ZS4gKi9cbiAgbm93TXM/OiBudW1iZXI7XG59XG5cbi8qKlxuICogVmVyaWZpY2EgdW0gSldUIE9JREMgZG8gR29vZ2xlIChQdWIvU3ViIHB1c2gpOiBhc3NpbmF0dXJhIFJTMjU2IGNvbnRyYSBvXG4gKiBKV0tTLCBgaXNzYCBHb29nbGUsIGBhdWRgIGV4YXRhLCBgZXhwYC9gaWF0YCBkZW50cm8gZGEgamFuZWxhIChhbnRpLXJlcGxheSlcbiAqIGUgaWRlbnRpZGFkZSBkbyBlbWlzc29yIChgZW1haWxgL2BlbWFpbF92ZXJpZmllZGApLlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gdmVyaWZ5R29vZ2xlT2lkY1Rva2VuKFxuICB0b2tlbjogc3RyaW5nLFxuICBvcHRpb25zOiBHb29nbGVPaWRjVmVyaWZ5T3B0aW9ucyxcbik6IFByb21pc2U8V2ViaG9va0F1dGhWZXJkaWN0PiB7XG4gIGNvbnN0IGF1ZGllbmNlID0gb3B0aW9ucy5hdWRpZW5jZSB8fCAnJztcbiAgaWYgKCFhdWRpZW5jZSkgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246ICdtaXNzaW5nX2F1ZGllbmNlJyB9O1xuXG4gIGNvbnN0IGV4cGVjdGVkRW1haWwgPSBvcHRpb25zLmV4cGVjdGVkRW1haWwgfHwgJyc7XG4gIGlmICghZXhwZWN0ZWRFbWFpbCkgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246ICdtaXNzaW5nX3NlY3JldCcgfTtcblxuICBjb25zdCBzZWdtZW50cyA9IHRva2VuLnNwbGl0KCcuJyk7XG4gIGlmIChzZWdtZW50cy5sZW5ndGggIT09IDMpIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiAnbWFsZm9ybWVkX3Rva2VuJyB9O1xuXG4gIGxldCBoZWFkZXI6IHsgYWxnPzogc3RyaW5nOyBraWQ/OiBzdHJpbmcgfTtcbiAgbGV0IGNsYWltczogUmVjb3JkPHN0cmluZywgdW5rbm93bj47XG4gIHRyeSB7XG4gICAgaGVhZGVyID0gSlNPTi5wYXJzZShkZWNvZGVKd3RTZWdtZW50KHNlZ21lbnRzWzBdKSk7XG4gICAgY2xhaW1zID0gSlNPTi5wYXJzZShkZWNvZGVKd3RTZWdtZW50KHNlZ21lbnRzWzFdKSk7XG4gIH0gY2F0Y2gge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiAnbWFsZm9ybWVkX3Rva2VuJyB9O1xuICB9XG4gIC8vIFPDsyBSUzI1NiDigJQgcXVhbHF1ZXIgb3V0cm8gYWxnIChpbmNsLiBcIm5vbmVcIikgw6kgcmVjdXNhZG8gYW50ZXMgZGUgdmVyaWZpY2FyLlxuICBpZiAoaGVhZGVyLmFsZyAhPT0gJ1JTMjU2JyB8fCB0eXBlb2YgaGVhZGVyLmtpZCAhPT0gJ3N0cmluZycgfHwgIWhlYWRlci5raWQpIHtcbiAgICByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogJ21hbGZvcm1lZF90b2tlbicgfTtcbiAgfVxuXG4gIGNvbnN0IGp3a3NVcmwgPSBvcHRpb25zLmp3a3NVcmwgfHwgR09PR0xFX0pXS1NfVVJMO1xuICBjb25zdCBmZXRjaGVyID0gb3B0aW9ucy5mZXRjaGVyID8/IGZldGNoO1xuXG4gIGxldCBrZXlzID0gYXdhaXQgZmV0Y2hHb29nbGVKd2tzKGp3a3NVcmwsIGZldGNoZXIpO1xuICBpZiAoa2V5cyA9PT0gbnVsbCkgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246ICdqd2tzX3VuYXZhaWxhYmxlJyB9O1xuICBsZXQgandrID0ga2V5cy5maW5kKChrKSA9PiBrLmtpZCA9PT0gaGVhZGVyLmtpZCAmJiAoay5rdHkgPT09ICdSU0EnIHx8IGsua3R5ID09PSB1bmRlZmluZWQpKTtcbiAgaWYgKCFqd2spIHtcbiAgICAvLyBPIEdvb2dsZSByb3RhY2lvbmEgYXMgY2hhdmVzOiB1bSBraWQgZGVzY29uaGVjaWRvIGdhbmhhIHVtYSBzZWd1bmRhXG4gICAgLy8gY2hhbmNlIGZvcmEgZG8gY2FjaGUgYW50ZXMgZGUgc2VyIHJlY3VzYWRvLlxuICAgIGtleXMgPSBhd2FpdCBmZXRjaEdvb2dsZUp3a3Moandrc1VybCwgZmV0Y2hlciwgdHJ1ZSk7XG4gICAgaWYgKGtleXMgPT09IG51bGwpIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiAnandrc191bmF2YWlsYWJsZScgfTtcbiAgICBqd2sgPSBrZXlzLmZpbmQoKGspID0+IGsua2lkID09PSBoZWFkZXIua2lkICYmIChrLmt0eSA9PT0gJ1JTQScgfHwgay5rdHkgPT09IHVuZGVmaW5lZCkpO1xuICAgIGlmICghandrKSByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogJ3Vua25vd25fa2lkJyB9O1xuICB9XG5cbiAgbGV0IHNpZ25hdHVyZU9rID0gZmFsc2U7XG4gIHRyeSB7XG4gICAgY29uc3QgcHVibGljS2V5ID0gYXdhaXQgY3J5cHRvLnN1YnRsZS5pbXBvcnRLZXkoXG4gICAgICAnandrJywgandrLCB7IG5hbWU6ICdSU0FTU0EtUEtDUzEtdjFfNScsIGhhc2g6ICdTSEEtMjU2JyB9LCBmYWxzZSwgWyd2ZXJpZnknXSxcbiAgICApO1xuICAgIHNpZ25hdHVyZU9rID0gYXdhaXQgY3J5cHRvLnN1YnRsZS52ZXJpZnkoXG4gICAgICAnUlNBU1NBLVBLQ1MxLXYxXzUnLCBwdWJsaWNLZXksXG4gICAgICBkZWNvZGVKd3RTZWdtZW50Qnl0ZXMoc2VnbWVudHNbMl0pLFxuICAgICAgbmV3IFRleHRFbmNvZGVyKCkuZW5jb2RlKGAke3NlZ21lbnRzWzBdfS4ke3NlZ21lbnRzWzFdfWApLFxuICAgICk7XG4gIH0gY2F0Y2gge1xuICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiAnaW52YWxpZF9zaWduYXR1cmUnIH07XG4gIH1cbiAgaWYgKCFzaWduYXR1cmVPaykgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246ICdpbnZhbGlkX3NpZ25hdHVyZScgfTtcblxuICBjb25zdCBpc3MgPSB0eXBlb2YgY2xhaW1zLmlzcyA9PT0gJ3N0cmluZycgPyBjbGFpbXMuaXNzIDogJyc7XG4gIGlmICghR09PR0xFX09JRENfSVNTVUVSUy5oYXMoaXNzKSkgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246ICdiYWRfaXNzdWVyJyB9O1xuXG4gIGNvbnN0IGF1ZCA9IGNsYWltcy5hdWQ7XG4gIGNvbnN0IGF1ZE9rID0gdHlwZW9mIGF1ZCA9PT0gJ3N0cmluZydcbiAgICA/IGF1ZCA9PT0gYXVkaWVuY2VcbiAgICA6IEFycmF5LmlzQXJyYXkoYXVkKSAmJiBhdWQuaW5jbHVkZXMoYXVkaWVuY2UpO1xuICBpZiAoIWF1ZE9rKSByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogJ2JhZF9hdWRpZW5jZScgfTtcblxuICBjb25zdCBub3dTZWNvbmRzID0gKG9wdGlvbnMubm93TXMgPz8gRGF0ZS5ub3coKSkgLyAxMDAwO1xuICBjb25zdCBleHAgPSB0eXBlb2YgY2xhaW1zLmV4cCA9PT0gJ251bWJlcicgPyBjbGFpbXMuZXhwIDogMDtcbiAgY29uc3QgaWF0ID0gdHlwZW9mIGNsYWltcy5pYXQgPT09ICdudW1iZXInID8gY2xhaW1zLmlhdCA6IDA7XG4gIGlmIChleHAgPD0gbm93U2Vjb25kcyAtIE9JRENfTEVFV0FZX1NFQ09ORFMgfHwgaWF0ID4gbm93U2Vjb25kcyArIE9JRENfTEVFV0FZX1NFQ09ORFMpIHtcbiAgICByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogJ3Rva2VuX2V4cGlyZWQnIH07XG4gIH1cblxuICBjb25zdCBlbWFpbCA9IHR5cGVvZiBjbGFpbXMuZW1haWwgPT09ICdzdHJpbmcnID8gY2xhaW1zLmVtYWlsIDogJyc7XG4gIC8vIE1hdGNoIEVYQVRPIGNvbnRyYSBvIHNlcnZpY2UgYWNjb3VudCBlc3BlcmFkbyDigJQgbnVuY2EgcG9yIHN1Zml4by9kb23DrW5pbzpcbiAgLy8gYCouZ3NlcnZpY2VhY2NvdW50LmNvbWAgaW5jbHVpIHNlcnZpY2UgYWNjb3VudHMgZGUgcHJvamV0b3MgYWxoZWlvcy5cbiAgaWYgKCFlbWFpbCB8fCBjbGFpbXMuZW1haWxfdmVyaWZpZWQgIT09IHRydWUgfHwgIXRpbWluZ1NhZmVFcXVhbChlbWFpbCwgZXhwZWN0ZWRFbWFpbCkpIHtcbiAgICByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogJ2JhZF9lbWFpbCcgfTtcbiAgfVxuXG4gIHJldHVybiB7IG9rOiB0cnVlLCByZWFzb246ICd2YWxpZCcsIGVtYWlsIH07XG59XG5cbi8qKlxuICogRXh0cmFpIG8gQmVhcmVyIGRvIGBBdXRob3JpemF0aW9uYCBlIHZlcmlmaWNhIGNvbW8gdG9rZW4gT0lEQyBkbyBHb29nbGUuXG4gKiBIZWFkZXIgYXVzZW50ZS9uw6NvLUJlYXJlci92YXppbyBqw6Egw6kgdmVyZWRpdG8gZGUgcmVjdXNhLlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gdmVyaWZ5R21haWxPaWRjUmVxdWVzdChcbiAgaGVhZGVyczogSGVhZGVycyxcbiAgb3B0aW9uczogR29vZ2xlT2lkY1ZlcmlmeU9wdGlvbnMsXG4pOiBQcm9taXNlPFdlYmhvb2tBdXRoVmVyZGljdD4ge1xuICBjb25zdCBhdXRoSGVhZGVyID0gaGVhZGVycy5nZXQoJ2F1dGhvcml6YXRpb24nKSA/PyAnJztcbiAgaWYgKCFhdXRoSGVhZGVyLnRvTG93ZXJDYXNlKCkuc3RhcnRzV2l0aCgnYmVhcmVyICcpKSB7XG4gICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246ICdtaXNzaW5nX3NpZ25hdHVyZScgfTtcbiAgfVxuICBjb25zdCB0b2tlbiA9IGF1dGhIZWFkZXIuc2xpY2UoNykudHJpbSgpO1xuICBpZiAoIXRva2VuKSByZXR1cm4geyBvazogZmFsc2UsIHJlYXNvbjogJ21pc3Npbmdfc2lnbmF0dXJlJyB9O1xuICByZXR1cm4gdmVyaWZ5R29vZ2xlT2lkY1Rva2VuKHRva2VuLCBvcHRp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
// denoCacheMetadata=4849437976080276418,4225963777245314300