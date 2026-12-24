import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { handleCors, errorResponse, jsonResponse, requireEnv, Logger, getCorsHeaders, enforceRateLimit, getClientIP, resolveAllowedOrigin } from "../_shared/validation.ts";
import { WebAuthnActionSchema, parseBody, validationErrorResponse } from "../_shared/schemas.ts";
import {
  verifyAuthenticationAssertion,
  extractCredentialPublicKey,
  bytesToBase64url,
  type AssertionInput,
  type AssertionResult,
} from "./verify.ts";
import {
  resolveNetworkPolicy,
  networkPolicyDenialResponse,
  type NetworkPolicyRpcClient,
} from "../_shared/request-policy.ts";

function base64URLEncode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function base64URLDecode(str: string): Uint8Array {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((4 - base64.length % 4) % 4);
  const binary = atob(base64 + padding);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function generateChallenge(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64URLEncode(array.buffer);
}

/**
 * E002: `rpId` sai da origem J? VALIDADA contra a lista do servidor, nunca do
 * cabe?alho cru. O registro e a asser??o s?o verificados contra esse mesmo par
 * (origem + hostname), ent?o uma Origem forjada que passe pelo CORS n?o consegue
 * fazer o RP ser outro: o desafio, a assinatura e o `rpIdHash` divergem.
 */
function getRpId(validatedOrigin: string): string {
  return new URL(validatedOrigin).hostname;
}

/**
 * E002: extrai `challenge` e `origin` do `clientDataJSON` que o autenticador
 * ASSINOU. O desafio de login n?o pode vir do cliente em campo pr?prio (sen?o o
 * atacante escolhe o desafio que quer ver verificado); ele ? lido da assinatura e
 * s? ent?o procurado no banco, pela chave `authentication:<challenge>`.
 */
function readClientData(
  credential: unknown,
): { challenge: string | null; origin: string | null } {
  const response = (credential as { response?: { clientDataJSON?: unknown } } | null)?.response;
  const encoded = response?.clientDataJSON;
  if (typeof encoded !== 'string' || !encoded) return { challenge: null, origin: null };
  try {
    const parsed = JSON.parse(new TextDecoder().decode(base64URLDecode(encoded))) as {
      type?: unknown;
      challenge?: unknown;
      origin?: unknown;
    };
    if (parsed.type !== 'webauthn.get') return { challenge: null, origin: null };
    return {
      challenge: typeof parsed.challenge === 'string' && parsed.challenge ? parsed.challenge : null,
      origin: typeof parsed.origin === 'string' && parsed.origin ? parsed.origin : null,
    };
  } catch {
    return { challenge: null, origin: null };
  }
}

/** Teto de origem errada por conta, na janela do rate limit do login. */
const ACCOUNT_ORIGIN_REFUSAL_MAX = 5;

// ── Seams de injeção (paridade com auth-login) ─────────────────────────────
// `verify-authentication` é o caminho de ENTRADA (login) da passkey: o handler
// recebe as dependências que fazem efeito (client service_role, rate limit e a
// verificação criptográfica) para que o teste prove, sem tocar banco nem o
// GoTrue, a ORDEM e o curto-circuito das MESMAS travas do login por senha.

/** Conta vista pelo admin do Auth (o que basta para ativo/banido/baneamento). */
export interface WebAuthnAccount {
  id: string;
  email?: string | null;
  banned_until?: string | null;
}

type AdminAuth = SupabaseClient["auth"]["admin"];

/** Mínimo que o handler usa do client service_role (o real satisfaz estruturalmente). */
export interface WebAuthnAdminClient {
  rpc: NetworkPolicyRpcClient["rpc"];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from: (table: string) => any;
  auth: {
    admin: {
      getUserById: (id: string) => PromiseLike<{ data: { user: WebAuthnAccount | null } | null; error: unknown }>;
      generateLink: (params: { type: string; email: string }) => PromiseLike<{
        data: { properties?: { hashed_token?: string } } | null;
        error: unknown;
      }>;
    };
  };
}

export type VerifyAssertionFn = (input: AssertionInput) => PromiseLike<AssertionResult>;

export interface WebAuthnDeps {
  admin?: WebAuthnAdminClient;
  enforceRateLimit?: (key: string, maxRequests: number, windowMs: number) => PromiseLike<{ allowed: boolean }>;
  verifyAuthenticationAssertion?: VerifyAssertionFn;
  /** E002: resolve a origem aceita do pedido (injet?vel nos testes). */
  resolveOrigin?: (req: Request) => string | null;
  now?: () => number;
}

// Limites hardcoded do login por passkey — os MESMOS defaults do auth-login.
const IP_LIMIT_DEFAULT_MAX = 10; // requisições por IP
const IP_LIMIT_DEFAULT_WINDOW_SECONDS = 60;

type LockRow = { is_locked: boolean; locked_until: string | null; attempts: number };
type LockPayload = { isLocked: boolean; lockedUntil: string | null; attempts: number; remainingTime: number };

/** Mesmo envelope de lockout do auth-login (o cliente não distingue os fluxos). */
function lockPayload(row: LockRow | null | undefined): LockPayload {
  if (!row) return { isLocked: false, lockedUntil: null, attempts: 0, remainingTime: 0 };
  const lockedUntil = row.locked_until ? new Date(row.locked_until) : null;
  const remainingTime = lockedUntil
    ? Math.max(0, Math.floor((lockedUntil.getTime() - Date.now()) / 1000))
    : 0;
  return {
    isLocked: row.is_locked,
    lockedUntil: lockedUntil?.toISOString() ?? null,
    attempts: row.attempts,
    remainingTime,
  };
}

/** Código do erro da RPC para log (o `error` é `unknown` por contrato). */
function rpcErrorCode(err: unknown): string | undefined {
  if (err && typeof err === "object" && "code" in err) {
    return (err as { code?: unknown }).code as string | undefined;
  }
  return undefined;
}

/** A RPC devolve TABLE(...) — o driver pode entregar array ou objeto. */
function first<T>(data: unknown): T | null {
  if (Array.isArray(data)) return (data[0] ?? null) as T | null;
  return (data ?? null) as T | null;
}

/** Conta do Auth, ou null quando o usuário não existe / a consulta falhou. */
async function fetchAccount(admin: WebAuthnAdminClient, userId: string): Promise<WebAuthnAccount | null> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error) return null;
  return data?.user ?? null;
}

/**
 * Conta desativada é BANIDA no Auth (trigger `trg_profile_deactivate_ban`, PD-03):
 * `banned_until` no futuro barra o login. O caminho da passkey não passa pelo
 * GoTrue, então a mesma trava é conferida aqui.
 */
function isBanned(account: WebAuthnAccount, nowMs: number): boolean {
  if (!account.banned_until) return false;
  const until = new Date(account.banned_until).getTime();
  return Number.isFinite(until) && until > nowMs;
}

/**
 * Claims a single challenge with a conditional DELETE. A prior SELECT is not a
 * claim: two edge isolates can both read it. Matching the selected row id,
 * challenge value and unexpired deadline makes exactly one DELETE return it.
 */
async function consumeChallengeOnce(
  admin: WebAuthnAdminClient,
  challenge: { id: string; userId?: string; type: 'registration' | 'authentication'; value: string },
  nowMs: number,
): Promise<{ consumed: boolean; error: unknown }> {
  const { data, error } = await admin.from('webauthn_challenges')
    .delete()
    .eq('id', challenge.id)
    .eq('user_id', challenge.userId ?? null)
    .eq('type', challenge.type)
    .eq('challenge', challenge.value)
    .gt('expires_at', new Date(nowMs).toISOString())
    .select('id')
    .maybeSingle();
  return { consumed: typeof data?.id === 'string', error };
}

/**
 * Mesma trava de lockout do auth-login: uma recusa de credencial registra a
 * tentativa no e-mail da conta e devolve o estado do bloqueio. Sem e-mail
 * conhecido, nada é registrado e o envelope sai zerado (não vaza existência).
 */
async function recordFailedAttempt(
  admin: WebAuthnAdminClient,
  userId: string,
  ip: string,
  userAgent: string | null,
  log: Logger,
): Promise<LockPayload> {
  const account = await fetchAccount(admin, userId);
  if (!account?.email) return lockPayload(null);
  const { data, error } = await admin.rpc("record_failed_login", {
    p_email: account.email,
    p_ip_address: ip === "unknown" ? null : ip,
    p_user_agent: userAgent,
  });
  if (error) {
    log.error("record_failed_login failed", { code: rpcErrorCode(error) });
    return lockPayload(null);
  }
  return lockPayload(first<LockRow>(data));
}

/** Recusa genérica: MESMO corpo/código do auth-login para não vazar se a conta existe. */
function credentialRefusalResponse(req: Request, lock: LockPayload): Response {
  return jsonResponse({ error: "Invalid login credentials", ...lock }, 401, req);
}

export async function handleWebAuthn(req: Request, deps: WebAuthnDeps = {}): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  const log = new Logger("webauthn");
  const rateLimit = deps.enforceRateLimit ?? enforceRateLimit;
  const verifyAssertion = deps.verifyAuthenticationAssertion ?? verifyAuthenticationAssertion;

  try {
    const admin: WebAuthnAdminClient = deps.admin
      ?? (createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY')) as unknown as WebAuthnAdminClient);

    // R2-AUTH-022: MESMA trava de rede do auth-login, na fronteira do endpoint e
    // ANTES de ler o body — negação 403 (ou 503 indecidível) curto-circuita tudo.
    const policy = await resolveNetworkPolicy(req, 'webauthn', {
      rpc: admin,
      defaultMaxRequests: IP_LIMIT_DEFAULT_MAX,
      defaultWindowSeconds: IP_LIMIT_DEFAULT_WINDOW_SECONDS,
    });
    if (!policy.allowed) {
      log.done(policy.status, policy.status === 403 ? { reason: policy.reason } : {});
      return networkPolicyDenialResponse(policy, req);
    }

    const rawBody = await req.json();

    // E002: a origem vem da LISTA do servidor, n?o do cabe?alho cru. Sem Origem
    // aceita n?o h? `rpId` confi?vel (era o fallback `https://localhost`, que
    // aceitava asser??o de outra origem) ? recusa antes de qualquer consulta.
    const validatedOrigin = deps.resolveOrigin ? deps.resolveOrigin(req) : resolveAllowedOrigin(req);
    if (!validatedOrigin) {
      log.warn('WebAuthn origin refused', { origin: req.headers.get('origin') ?? null });
      log.done(403, { reason: 'origin_not_allowed' });
      return errorResponse('Origin not allowed', 403, req);
    }

    const parsed = parseBody(WebAuthnActionSchema, rawBody);
    if (!parsed.success) return validationErrorResponse(parsed, req);

    const { action, userId, userEmail, userName, credential, friendlyName } = parsed.data;
    const origin = validatedOrigin;
    const rpId = getRpId(origin);
    const rpName = 'ZAPP Web';
    const nowMs = deps.now ? deps.now() : Date.now();

    // Verify caller identity for actions that require authentication
    const authHeader = req.headers.get('Authorization');
    let authenticatedUserId: string | null = null;

    if (authHeader?.startsWith('Bearer ')) {
      const supabaseUrl = requireEnv('SUPABASE_URL');
      const supabaseAnonKey = requireEnv('SUPABASE_ANON_KEY');
      const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const token = authHeader.replace('Bearer ', '');
      const { data: claimsData, error: claimsError } = await supabaseAuth.auth.getClaims(token);
      if (!claimsError && claimsData?.claims) {
        authenticatedUserId = claimsData.claims.sub as string;
      }
    }

    log.info("WebAuthn action", { action, rpId });

    switch (action) {
      case 'registration-options': {
        if (!userId || !userEmail) return errorResponse('userId and userEmail are required', 400, req);
        if (!authenticatedUserId || authenticatedUserId !== userId) {
          return errorResponse('Unauthorized: you can only register passkeys for your own account', 403, req);
        }

        const { data: existingCredentials } = await admin.from('passkey_credentials').select('credential_id').eq('user_id', userId);
        const excludeCredentials = (existingCredentials || []).map((cred: { credential_id: string }) => ({
          id: cred.credential_id, type: 'public-key', transports: ['internal', 'hybrid', 'usb', 'ble', 'nfc'],
        }));

        const challenge = generateChallenge();
        await admin.from('webauthn_challenges').insert({ user_id: userId, challenge, type: 'registration' });
        await admin.rpc('cleanup_expired_challenges', {});

        const options = {
          challenge, rp: { name: rpName, id: rpId },
          user: { id: base64URLEncode(new TextEncoder().encode(userId).buffer), name: userEmail, displayName: userName || userEmail },
          pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'preferred', residentKey: 'preferred', requireResidentKey: false },
          timeout: 60000, attestation: 'none', excludeCredentials,
        };

        log.done(200, { action });
        return jsonResponse({ options }, 200, req);
      }

      case 'verify-registration': {
        if (!userId || !credential) return errorResponse('userId and credential are required', 400, req);
        if (!authenticatedUserId || authenticatedUserId !== userId) {
          return errorResponse('Unauthorized: you can only verify passkeys for your own account', 403, req);
        }

        const { data: challengeData, error: challengeError } = await admin
          .from('webauthn_challenges').select('id, challenge, expires_at').eq('user_id', userId).eq('type', 'registration')
          .order('created_at', { ascending: false }).limit(1).single();

        if (challengeError || !challengeData) return errorResponse('Challenge not found or expired', 400, req);
        if (new Date(challengeData.expires_at).getTime() <= nowMs) {
          return errorResponse('Challenge not found or expired', 400, req);
        }

        const { id, response: credResponse, type, authenticatorAttachment } = credential as Record<string, unknown>;
        if (type !== 'public-key') return errorResponse('Invalid credential type', 400, req);

        const cr = credResponse as Record<string, string>;
        const clientData = JSON.parse(new TextDecoder().decode(base64URLDecode(cr.clientDataJSON)));
        if (clientData.type !== 'webauthn.create') return errorResponse('Invalid client data type', 400, req);
        if (clientData.challenge !== challengeData.challenge) return errorResponse('Challenge mismatch', 400, req);

        // R2-AUTH-001: guarda a chave pública COSE da credencial (extraída do
        // attestationObject), não o attestationObject inteiro — sem a chave real a
        // autenticação não teria o que verificar na assinatura.
        let publicKeyB64: string;
        try {
          publicKeyB64 = bytesToBase64url(extractCredentialPublicKey(base64URLDecode(cr.attestationObject)));
        } catch {
          return errorResponse('Invalid attestation object', 400, req);
        }

        const challengeClaim = await consumeChallengeOnce(admin, {
          id: challengeData.id,
          userId,
          type: 'registration',
          value: challengeData.challenge,
        }, nowMs);
        if (challengeClaim.error) {
          log.error('registration challenge consume failed', { code: rpcErrorCode(challengeClaim.error) });
          return errorResponse('Internal error', 500, req);
        }
        if (!challengeClaim.consumed) return errorResponse('Challenge not found or expired', 400, req);

        const algorithm = cr.publicKeyAlgorithm;
        const { error: insertError } = await admin.from('passkey_credentials').insert({
          user_id: userId, credential_id: id, public_key: publicKeyB64,
          counter: 0, device_type: authenticatorAttachment || 'platform',
          backed_up: algorithm === '-7', transports: (credential as Record<string, unknown>).transports || ['internal'],
          friendly_name: friendlyName || 'Passkey',
        });

        if (insertError) return errorResponse('Failed to store credential', 500, req);

        log.done(200, { action });
        return jsonResponse({ success: true, credentialId: id }, 200, req);
      }

      case 'authentication-options': {
        // Ação PÚBLICA (roda antes do login, sem sessão): rate limit por IP ANTES de
        // qualquer consulta. O oráculo de enumeração de conta só é útil repetido e a
        // anon key é pública — não pode virar oráculo de graça.
        const rl = await rateLimit(`webauthn:auth-options:${getClientIP(req)}`, 10, 60_000);
        if (!rl.allowed) return errorResponse('Rate limit exceeded', 429, req);

        // E002: NÃO existe “opções para este e-mail”. Antes daqui, listar usuários
        // por e-mail e devolver `allowCredentials` dizia ao mundo se a conta existe,
        // qual é e quais passkeys ela tem (e só a 1ª página de usuários era vista).
        // Agora a resposta é a MESMA para qualquer pedido: sem `allowCredentials`,
        // o navegador descobre a credencial residente do próprio autenticador. O
        // e-mail que o cliente mandar é ignorado; o desafio é público (user_id
        // nulo) e o dono só é resolvido depois da assinatura conferida.
        const challenge = generateChallenge();
        await admin.from('webauthn_challenges').insert({ user_id: null, challenge, type: 'authentication' });

        log.done(200, { action });
        return jsonResponse({
          options: { challenge, rpId, timeout: 60000, userVerification: 'required' },
        }, 200, req);
      }

      case 'verify-authentication': {
        // Login por passkey: MESMAS travas do auth-login (ADR-006).
        // 1. política de rede (R2-AUTH-022) DEPOIS de CORS e ANTES de ler/validar a
        //    credencial, consultar usuário, registrar tentativa ou emitir sessão;
        // 2. rate limit por IP (limite efetivo da regra ativa, senão hardcoded);
        // 3. asserção inválida -> recusa genérica que registra a tentativa (lockout);
        // 4. conta banida/desativada (PD-03) -> 403, sem emitir sessão;
        // 5. conta travada por tentativas -> 423;
        // 6. sessão por `admin.generateLink({type:'magiclink'})` — NÃO envia e-mail;
        //    devolve só `token_hash`, que o cliente troca por sessão. O `userEmail`
        //    nunca volta ao cliente;
        // 7. login auditado em `audit_logs` (sem e-mail/token em claro).
        //
        // AAL: a sessão emitida é `aal1`, EXATAMENTE como a do login por senha; quem
        // tem TOTP verificado continua devendo o segundo fator no gate de rota
        // (`ProtectedRoute`, R2-AUTH-003). A passkey não rebaixa nem fura esse gate.
        const ip = getClientIP(req);
        const ipRl = await rateLimit(
          `webauthn:${ip}`,
          policy.rateLimitMaxRequests,
          policy.rateLimitWindowSeconds * 1000,
        );
        if (!ipRl.allowed) return errorResponse('Rate limit exceeded', 429, req);

        if (!credential) return errorResponse('credential is required', 400, req);

        const cred = credential as Record<string, unknown>;
        const { id, response: credResponse } = cred;
        if (!id || !credResponse) return errorResponse('invalid credential payload', 400, req);

        const credentialId = String(id);
        const { data: storedCred, error: credError } = await admin
          .from('passkey_credentials').select('*').eq('credential_id', credentialId).single();

        // Credencial desconhecida: mesma recusa do auth-login, sem consultar conta
        // nem registrar tentativa (o e-mail da conta nem é conhecido).
        if (credError || !storedCred) {
          log.done(401, { reason: 'unknown_credential' });
          return credentialRefusalResponse(req, lockPayload(null));
        }

        // E002: o desafio NÃO é "o mais recente desta conta" — ele é o que o
        // autenticador ASSINOU. O `challenge` sai do `clientDataJSON` (assinado) e o
        // registro público é achado pela chave `authentication:<challenge>`:
        // desafio inventado, reutilizado ou expirado não existe e não passa adiante.
        const signedChallenge = readClientData(cred).challenge;
        const challengeKey = signedChallenge ? `authentication:${signedChallenge}` : null;

        // Tentativa que NÃO gastou o desafio (origem errada, RP divergente) ? o
        // mesmo ataque repetido: além do limite por IP, há teto por CONTA (a
        // credencial já foi identificada), para a conta não ser trabalhada de vários
        // IPs. O desafio só é consumido quando a assinatura é conferida.
        const accountRl = await rateLimit(
          `webauthn:account:${storedCred.user_id}`,
          ACCOUNT_ORIGIN_REFUSAL_MAX,
          policy.rateLimitWindowSeconds * 1000,
        );
        if (!accountRl.allowed) {
          log.done(429, { reason: 'account_rate_limited' });
          return errorResponse('Rate limit exceeded', 429, req);
        }

        const { data: challengeData, error: challengeError } = challengeKey
          ? await admin.from('webauthn_challenges')
            .select('id, user_id, challenge, expires_at').eq('challenge', challengeKey).eq('type', 'authentication')
            .limit(1).maybeSingle()
          : { data: null, error: null };

        const cr = credResponse as Record<string, string>;
        const challengeUsable = !challengeError
          && !!challengeData
          && (!challengeData.expires_at || new Date(challengeData.expires_at).getTime() >= nowMs);

        const assertion = challengeUsable
          ? await verifyAssertion({
            clientDataJSON: cr.clientDataJSON,
            authenticatorData: cr.authenticatorData,
            signature: cr.signature,
            storedPublicKey: storedCred.public_key,
            storedCounter: Number(storedCred.counter ?? 0),
            challenge: challengeData!.challenge,
            rpId,
            expectedOrigin: origin,
          })
          : { ok: false as const, reason: 'challenge missing or expired' };

        if (!assertion.ok) {
          log.warn('WebAuthn authentication rejected', { reason: assertion.reason });
          const lock = await recordFailedAttempt(admin, storedCred.user_id, ip, req.headers.get('user-agent'), log);
          log.done(401, { isLocked: lock.isLocked, attempts: lock.attempts, reason: assertion.reason });
          return credentialRefusalResponse(req, lock);
        }

        // Conta ativa: usuário existe e não está banido/desativado no Auth.
        const account = await fetchAccount(admin, storedCred.user_id);
        if (!account) {
          log.done(401, { reason: 'account_not_found' });
          return credentialRefusalResponse(req, lockPayload(null));
        }
        if (isBanned(account, nowMs)) {
          log.done(403, { reason: 'account_disabled' });
          return errorResponse('Account disabled', 403, req);
        }

        // Lockout por tentativas (mesma RPC do auth-login).
        const { data: lockData, error: lockError } = await admin.rpc('is_account_locked', { check_email: account.email });
        if (lockError) {
          log.error('is_account_locked failed', { code: rpcErrorCode(lockError) });
          return errorResponse('Internal error', 500, req);
        }
        const lockRow = first<LockRow>(lockData);
        if (lockRow?.is_locked) {
          log.done(423, { attempts: lockRow.attempts });
          return jsonResponse({ error: 'Account locked', ...lockPayload(lockRow) }, 423, req);
        }

        // A valid signature alone does not claim the challenge. This exact-row
        // conditional DELETE is the single-use boundary shared by all isolates.
        // O desafio de login é PÚBLICO (user_id nulo), então a compra é pelo registro
        // (id + tipo + valor); só aqui o dono real é conferido contra a credencial.
        const challengeClaim = await consumeChallengeOnce(admin, {
          id: challengeData!.id,
          type: 'authentication',
          value: challengeData!.challenge,
        }, nowMs);
        if (challengeClaim.error) {
          log.error('authentication challenge consume failed', { code: rpcErrorCode(challengeClaim.error) });
          return errorResponse('Internal error', 500, req);
        }
        if (!challengeClaim.consumed) {
          log.warn('WebAuthn authentication rejected', { reason: 'challenge already consumed or expired' });
          return credentialRefusalResponse(req, lockPayload(null));
        }

        // E002: o desafio \u00e9 p\u00fablico e vale para QUALQUER credencial que consiga
        // assin\u00e1-lo. Antes de emitir sess\u00e3o, o v\u00ednculo que importa \u00e9 conferido:
        // a credencial assinante pertence \u00e0 conta que o desafio autorizou.
        if (challengeData!.user_id && challengeData!.user_id !== storedCred.user_id) {
          log.warn('WebAuthn authentication rejected', { reason: 'challenge_owner_mismatch' });
          return credentialRefusalResponse(req, lockPayload(null));
        }

        await admin.from('passkey_credentials')
          .update({ last_used_at: new Date(nowMs).toISOString(), counter: assertion.newCounter })
          .eq('id', storedCred.id);

        const { error: clearError } = await admin.rpc('clear_login_attempts', { p_email: account.email });
        if (clearError) log.error('clear_login_attempts failed', { code: rpcErrorCode(clearError) });

        if (!account.email) {
          log.error('account has no email');
          return errorResponse('Internal error', 500, req);
        }

        // Sessão: `generateLink` NÃO envia e-mail — gera o token para o cliente
        // trocar por sessão. Só o `token_hash` sai daqui.
        const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
          type: 'magiclink',
          email: account.email,
        });
        const tokenHash = linkData?.properties?.hashed_token;
        if (linkError || !tokenHash) {
          log.error('generateLink failed', { code: rpcErrorCode(linkError) });
          log.done(503, { reason: 'session_issue_failed' });
          return errorResponse('Auth service unavailable', 503, req);
        }

        // Auditoria obrigatória, falha fechada: sem trilha, a sessão não sai.
        const { error: auditError } = await admin.from('audit_logs').insert({
          user_id: storedCred.user_id,
          action: 'passkey_login',
          entity_type: 'login',
          details: { method: 'passkey' },
          ip_address: ip === 'unknown' ? null : ip,
          user_agent: req.headers.get('user-agent'),
        });
        if (auditError) {
          log.error('passkey_login audit failed', { code: rpcErrorCode(auditError) });
          log.done(500, { reason: 'audit_failed' });
          return errorResponse('Internal error', 500, req);
        }

        log.done(200, { action, userId: storedCred.user_id });
        return jsonResponse({ success: true, token_hash: tokenHash, type: 'magiclink' }, 200, req);
      }

      default:
        return errorResponse('Invalid action', 400, req);
    }
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    log.error("Unhandled error", { error: errorMessage });
    return errorResponse(errorMessage, 500, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleWebAuthn(req));
}
