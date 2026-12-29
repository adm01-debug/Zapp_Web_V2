import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { handleCors, errorResponse, jsonResponse, requireEnv, Logger } from "../_shared/validation.ts";
import {
  resolveNetworkPolicy,
  networkPolicyDenialResponse,
  type NetworkPolicyDecision,
  type NetworkPolicyRpcClient,
} from "../_shared/request-policy.ts";

// Porteiro pós-login (E022 / ADR-012).
//
// O login por senha e por passkey passa por `auth-login` e `webauthn`, que
// aplicam a política de rede (R2-AUTH-022) e o `profiles.is_active`
// (R2-AUTH-004) ANTES de entregar a sessão. O login por Google/OAuth e o login
// por código (OTP) são feitos pelo GoTrue direto no navegador: a sessão nasce
// sem passar por nenhuma das duas travas e o `SSOCallback` navegava assim que
// via sessão. Esta edge fecha o buraco: o front manda o access token recém
// emitido, a edge aplica as MESMAS duas regras e, na negação, revoga a sessão.
//
// Decisão indecidível (RPC de política indisponível, falha de leitura do
// perfil): 503 e a sessão é revogada — o mesmo fail-closed de `requireAuth` e
// de `auth-login`. Não existe "deixa passar provisoriamente": o porteiro que
// erra para o lado permissivo não protege nada (ver ADR-012).
//
// Recusa é sempre `403 Access denied`, o MESMO corpo da negação de rede e de
// perfil inativo em `requireAuth`: não revela se o problema foi rede, conta ou
// token. verify_jwt = true (o chamador tem sessão); a edge ainda confere o JWT
// com `getUser` antes de qualquer efeito.

export interface PostLoginGateDeps {
  /** Client service_role: política de rede, perfil e revogação de sessão. */
  admin: NetworkPolicyRpcClient & {
    from(table: string): {
      select(columns: string): {
        eq(column: string, value: string): {
          maybeSingle(): PromiseLike<{
            data: { is_active: boolean | null } | null;
            error: unknown;
          }>;
        };
      };
    };
  };
  /** Resolve o usuário do access token enviado no header Authorization. */
  getUser: (
    authHeader: string,
  ) => PromiseLike<{ data: { user: { id: string } | null }; error: unknown }>;
  /** Revoga as sessões do usuário (RPC `revoke_auth_sessions` + signOut global). */
  revokeSessions: (userId: string) => PromiseLike<{ error: unknown }>;
}

const DEFAULT_MAX_REQUESTS = 30;
const DEFAULT_WINDOW_SECONDS = 60;

async function revogarSessoes(deps: PostLoginGateDeps, userId: string): Promise<boolean> {
  try {
    const { error } = await deps.revokeSessions(userId);
    return !error;
  } catch {
    return false;
  }
}

export async function handlePostLoginGate(
  req: Request,
  deps: PostLoginGateDeps,
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  const log = new Logger("post-login-gate");

  try {
    if (req.method !== "POST") return errorResponse("Method not allowed", 405, req);

    const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
    if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
      log.done(401, { reason: "no_token" });
      return errorResponse("Missing Authorization bearer token", 401, req);
    }

    // 1. Quem é o dono do token? Antes de qualquer efeito.
    let userId: string;
    try {
      const { data, error } = await deps.getUser(authHeader);
      if (error || !data?.user) {
        log.done(401, { reason: "invalid_token" });
        return errorResponse("Invalid or expired token", 401, req);
      }
      userId = data.user.id;
    } catch {
      log.done(401, { reason: "invalid_token" });
      return errorResponse("Invalid or expired token", 401, req);
    }

    // 2. Política de rede — mesma RPC e mesmos defaults de `auth-login`.
    let decision: NetworkPolicyDecision;
    try {
      decision = await resolveNetworkPolicy(req, "post-login-gate", {
        rpc: deps.admin,
        defaultMaxRequests: DEFAULT_MAX_REQUESTS,
        defaultWindowSeconds: DEFAULT_WINDOW_SECONDS,
      });
    } catch {
      decision = { allowed: false, status: 503 };
    }

    if (!decision.allowed) {
      // Negação de política ou decisão indisponível: a sessão emitida pelo
      // provedor social não pode sobreviver à recusa.
      const revogado = await revogarSessoes(deps, userId);
      log.warn("denied", { reason: "network", status: decision.status, revoked: revogado });
      if (!revogado) {
        log.done(503, { reason: "revoke_failed" });
        return errorResponse("Service unavailable", 503, req);
      }
      log.done(decision.status, { reason: "network" });
      return networkPolicyDenialResponse(decision, req);
    }

    // 3. Conta ativa — igual a `auth-login`, por `profiles.user_id` (UNIQUE).
    let perfil: { data: { is_active: boolean | null } | null; error: unknown };
    try {
      perfil = await deps.admin
        .from("profiles")
        .select("is_active")
        .eq("user_id", userId)
        .maybeSingle();
    } catch {
      perfil = { data: null, error: new Error("profile lookup failed") };
    }

    if (perfil.error) {
      // Fail-closed: sem saber o estado da conta, a sessão não fica viva.
      const revogado = await revogarSessoes(deps, userId);
      log.error("profile lookup failed", { revoked: revogado });
      if (!revogado) {
        log.done(503, { reason: "revoke_failed" });
        return errorResponse("Service unavailable", 503, req);
      }
      log.done(503, { reason: "profile_lookup" });
      return errorResponse("Service unavailable", 503, req);
    }

    // Ausente, inativo (`false`) ou `is_active` nulo: mesma porta de saída.
    if (!perfil.data || perfil.data.is_active !== true) {
      const revogado = await revogarSessoes(deps, userId);
      if (!revogado) {
        log.done(503, { reason: "revoke_failed" });
        return errorResponse("Service unavailable", 503, req);
      }
      log.done(403, { reason: "inactive" });
      return errorResponse("Access denied", 403, req);
    }

    log.done(200, { userId });
    return jsonResponse({ ok: true }, 200, req);
  } catch (err) {
    log.error("unhandled", { err: String(err) });
    return errorResponse("Internal server error", 500, req);
  }
}

if (import.meta.main) {
  Deno.serve(async (req) => {
    const supabaseUrl = requireEnv("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
    const admin = createClient(supabaseUrl, requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false },
    });

    return handlePostLoginGate(req, {
      admin: admin as unknown as PostLoginGateDeps["admin"],
      getUser: async (authHeader) => {
        const comToken = createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: authHeader } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data, error } = await comToken.auth.getUser();
        return { data: { user: data.user ? { id: data.user.id } : null }, error };
      },
      revokeSessions: async (userId) => {
        const { error } = await admin.rpc("revoke_auth_sessions", {
          p_scope: "global",
          p_actor_user_id: null,
          p_target_user_id: userId,
          p_target_session_id: null,
          p_preserve_session_id: null,
        });
        if (error) return { error };
        // Derruba também o access token que o cliente já tem (o refresh morreu acima).
        const { error: signOutError } = await admin.auth.admin.signOut(userId, "global");
        return { error: signOutError };
      },
    });
  });
}