/**
 * AutenticaÃ§Ã£o server-to-server do gateway de mensagens.
 *
 * Duas credenciais aceitas, ambas sem JWT de usuÃ¡rio:
 *   1. `x-zapp-key` / `Authorization: Bearer zk_live_...` â€” chave por cliente,
 *      guardada sÃ³ como HMAC-SHA256(`INTEGRATION_KEY_PEPPER`).
 *   2. `Authorization: Bearer <ZAPP_INTEGRATION_API_KEY>` â€” o segredo Ãºnico que
 *      o contrato jÃ¡ publicado usa (Lalamove e demais sistemas). Continua valendo
 *      para nÃ£o quebrar cliente existente; mapeia para o cliente `legacy-bearer`.
 *
 * Em qualquer via a identidade que assina a mensagem Ã© tÃ©cnica
 * (`profiles.kind='integration'`), para que a fila canÃ´nica do inbox aceite o
 * envio sem usuÃ¡rio humano logado.
 */

import { enforceRateLimit, getClientIP } from "./validation.ts";
import {
  integrationError,
  type IntegrationContractError,
} from "./integration-contract.ts";
import { hashIntegrationKey } from "./integration-keys.ts";

export const INTEGRATION_KEY_HEADER = "x-zapp-key";
export const LEGACY_CLIENT_SLUG = "legacy-bearer";

export interface IntegrationClientContext {
  clientId: string;
  slug: string;
  agentUserId: string;
  agentProfileId: string;
  allowedChannels: string[];
  rateLimitPerMinute: number;
  defaultWhatsappConnectionId: string | null;
}

export type IntegrationAuthorizeOutcome =
  | { ok: true; client: IntegrationClientContext }
  | { ok: false; error: IntegrationContractError };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SupabaseLike = {
  rpc: (
    name: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
};

export interface IntegrationAuthDeps {
  service: SupabaseLike;
  pepper: string;
  /** `INTEGRATION_SEND_ENABLED` â€” kill switch lido antes de qualquer hash. */
  enabled?: boolean;
  /** Segredo do contrato antigo (`ZAPP_INTEGRATION_API_KEY`). */
  legacyKey?: string | null;
  /** Cliente que representa o segredo antigo; default `legacy-bearer`. */
  legacySlug?: string | null;
  hashKey?: (plaintext: string, pepper: string) => Promise<string>;
  rateLimit?: (key: string, maxRequests: number, windowMs: number) => Promise<boolean>;
}

export function isIntegrationGatewayEnabled(raw: string | undefined | null): boolean {
  return (raw ?? "").trim().toLowerCase() === "true";
}

/** ComparaÃ§Ã£o em tempo constante: `===` vaza prefixo correto pelo tempo. */
export function sameSecret(received: string, expected: string): boolean {
  const a = new TextEncoder().encode(received);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export function readBearer(req: Request): string | null {
  const header = req.headers.get("Authorization") ?? req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function readIntegrationKey(req: Request): string | null {
  const header = req.headers.get(INTEGRATION_KEY_HEADER);
  const bearer = readBearer(req);
  const candidate = (header ?? (bearer?.startsWith("zk_") ? bearer : null))?.trim() ?? "";
  if (!candidate || !candidate.startsWith("zk_") || candidate.length > 128) return null;
  return candidate;
}

function contextFromRow(row: Record<string, unknown>): IntegrationClientContext {
  return {
    clientId: String(row.client_id),
    slug: String(row.slug),
    agentUserId: String(row.agent_user_id),
    agentProfileId: String(row.agent_profile_id),
    allowedChannels: Array.isArray(row.allowed_channels)
      ? (row.allowed_channels as unknown[]).map((value) => String(value))
      : [],
    rateLimitPerMinute: Number(row.rate_limit_per_minute ?? 60),
    defaultWhatsappConnectionId: row.default_whatsapp_connection_id
      ? String(row.default_whatsapp_connection_id)
      : null,
  };
}

async function withinRateLimit(
  req: Request,
  deps: IntegrationAuthDeps,
  client: IntegrationClientContext,
): Promise<boolean> {
  const limit = Number.isFinite(client.rateLimitPerMinute) && client.rateLimitPerMinute > 0
    ? client.rateLimitPerMinute
    : 60;
  if (deps.rateLimit) {
    return await deps.rateLimit(`integration-send:${client.slug}`, limit, 60_000);
  }
  const result = await enforceRateLimit(
    `integration-send:${client.slug}:${getClientIP(req)}`,
    limit,
    60_000,
  );
  return result.allowed;
}

async function clientFromRpc(
  req: Request,
  deps: IntegrationAuthDeps,
  rpcName: string,
  args: Record<string, unknown>,
): Promise<IntegrationAuthorizeOutcome> {
  const { data, error } = await deps.service.rpc(rpcName, args);
  if (error) {
    // Erro de banco em autorizaÃ§Ã£o nunca vira "ok": falha fechada.
    return { ok: false, error: integrationError("internal_error") };
  }
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
  if (!row || !row.client_id) return { ok: false, error: integrationError("unauthorized") };

  const client = contextFromRow(row);
  if (!await withinRateLimit(req, deps, client)) {
    return { ok: false, error: integrationError("rate_limited") };
  }
  return { ok: true, client };
}

/** Via `zk_live_`: hash da chave conferido no banco. */
export async function authorizeIntegrationRequest(
  req: Request,
  deps: IntegrationAuthDeps,
): Promise<IntegrationAuthorizeOutcome> {
  if (deps.enabled === false) {
    return { ok: false, error: integrationError("disabled") };
  }
  const plaintext = readIntegrationKey(req);
  if (!plaintext) return { ok: false, error: integrationError("unauthorized") };

  const hashKey = deps.hashKey ?? hashIntegrationKey;
  const keyHash = await hashKey(plaintext, deps.pepper);
  return await clientFromRpc(req, deps, "integration_authorize_key", { p_key_hash: keyHash });
}

/** Via segredo Ãºnico antigo (`ZAPP_INTEGRATION_API_KEY`). */
export async function authorizeLegacyIntegrationBearer(
  req: Request,
  deps: IntegrationAuthDeps,
): Promise<IntegrationAuthorizeOutcome> {
  if (deps.enabled === false) {
    return { ok: false, error: integrationError("disabled") };
  }
  const bearer = readBearer(req) ?? readIntegrationKey(req);
  if (!bearer || !deps.legacyKey || !sameSecret(bearer, deps.legacyKey)) {
    return { ok: false, error: integrationError("unauthorized") };
  }
  return await clientFromRpc(req, deps, "integration_client_by_slug", {
    p_slug: (deps.legacySlug ?? LEGACY_CLIENT_SLUG).trim(),
  });
}

/** Decide a via pela forma da credencial; `zk_` Ã© sempre chave por cliente. */
export async function resolveIntegrationClient(
  req: Request,
  deps: IntegrationAuthDeps,
): Promise<IntegrationAuthorizeOutcome> {
  const bearer = readBearer(req) ?? readIntegrationKey(req);
  if (!bearer) return { ok: false, error: integrationError("unauthorized") };
  if (bearer.startsWith("zk_")) return await authorizeIntegrationRequest(req, deps);
  return await authorizeLegacyIntegrationBearer(req, deps);
}

/** O canal pedido precisa estar liberado no cliente (default: whatsapp). */
export function isChannelAllowed(client: IntegrationClientContext, channel: string): boolean {
  if (channel === "auto" || channel === "whatsapp") {
    return client.allowedChannels.length === 0 || client.allowedChannels.includes("whatsapp");
  }
  return client.allowedChannels.includes(channel);
}