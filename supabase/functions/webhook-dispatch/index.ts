/**
 * webhook-dispatch — entrega os webhooks de SAIDA da API de integracao do Zapp.
 *
 * Quem assina (sistema interno da Promo) escolhe evento e URL; o banco
 * (`webhook_subscriptions` / `webhook_deliveries`) registra a entrega; esta edge
 * reivindica as entregas vencidas, assina o corpo com HMAC-SHA256 e faz POST.
 *
 * Contrato do lado do assinante:
 *   POST <url>
 *   X-Zapp-Event: message.sent | message.delivered | message.read | message.failed | message.received
 *   X-Zapp-Delivery: <uuid da entrega>   (idempotencia do lado de quem recebe)
 *   X-Zapp-Timestamp: <segundos unix>
 *   X-Zapp-Signature: sha256=<hex do HMAC de "${timestamp}.${corpo cru}">
 *   Content-Type: application/json
 *
 * Corpo = `payload` da linha: ids, tipo e status. NUNCA texto da mensagem nem
 * telefone — webhook e notificacao de estado, o dado fica no Zapp.
 *
 * Autenticacao: `x-cron-secret` igual a `ZAPP_WEBHOOK_CRON_SECRET` (o pg_cron e
 * o agendador chamam sem JWT). Sem o secret configurado responde 401 — nunca
 * abre por falta de configuracao.
 *
 * Retry: 10s, 1m, 5m, 30m, 2h. Depois disso a entrega vira `failed` (dead
 * letter) e o assinante pode reprocessar pelo painel.
 */

import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { errorResponse, handleCors, internalErrorResponse, jsonResponse } from "../_shared/validation.ts";
import { timingSafeStringEqual } from "../_shared/cron-secret-auth.ts";

/** Intervalo entre tentativas, indexado por `attempts` ja contado pelo claim. */
export const RETRY_DELAYS_MS = [10_000, 60_000, 300_000, 1_800_000, 7_200_000] as const;
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
const REQUEST_TIMEOUT_MS = 10_000;
const BATCH_SIZE = 20;

export interface DeliveryRow {
  delivery_id: string;
  subscription_id: string;
  integration_client_id: string | null;
  url: string | null;
  event_type: string;
  payload: Record<string, unknown>;
  attempts: number;
  claim_token: string;
}

export interface DispatchClient {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
}

export interface DispatchDeps {
  client: DispatchClient;
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** Segredo de assinatura do sistema cliente (Vault). null = assinatura indisponivel. */
  secretResolver?: (integrationClientId: string | null) => Promise<string | null>;
}

export interface DispatchResult {
  claimed: number;
  delivered: number;
  retried: number;
  failed: number;
}

/** Instante da proxima tentativa, ou null quando as tentativas acabaram. */
export function nextAttemptAt(attempts: number, nowMs: number): Date | null {
  const delay = RETRY_DELAYS_MS[attempts - 1];
  if (delay === undefined) return null;
  return new Date(nowMs + delay);
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** `sha256=<hex>` do HMAC de `${timestamp}.${body}` com o segredo do assinante. */
export async function signPayload(secret: string, timestamp: number, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`));
  return `sha256=${toHex(mac)}`;
}

export async function dispatchPendingWebhooks(deps: DispatchDeps): Promise<DispatchResult> {
  const { client } = deps;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const now = deps.now ?? Date.now;
  const result: DispatchResult = { claimed: 0, delivered: 0, retried: 0, failed: 0 };

  const { data, error } = await client.rpc("webhook_claim_deliveries", {
    p_worker: "webhook-dispatch",
    p_limit: BATCH_SIZE,
  });
  if (error) throw new Error(`claim_failed: ${error.message ?? "unknown"}`);

  const rows = (data ?? []) as DeliveryRow[];
  result.claimed = rows.length;

  for (const row of rows) {
    // Assinatura removida no meio do caminho: nao entrega e nao recoloca na fila.
    if (!row.url) {
      await complete(client, row, false, "subscription_unavailable", null, null);
      result.failed += 1;
      continue;
    }

    const secret = deps.secretResolver ? await deps.secretResolver(row.integration_client_id) : null;
    if (!secret) {
      await complete(client, row, false, "signing_secret_unavailable", null, null);
      result.failed += 1;
      continue;
    }

    const body = JSON.stringify(row.payload);
    const timestamp = Math.floor(now() / 1000);
    const signature = await signPayload(secret, timestamp, body);
    let statusCode: number | null = null;
    let failure = "";

    try {
      const response = await fetchImpl(row.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Zapp-Event": row.event_type,
          "X-Zapp-Delivery": row.delivery_id,
          "X-Zapp-Timestamp": String(timestamp),
          "X-Zapp-Signature": signature,
        },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      statusCode = response.status;
      await response.body?.cancel();

      if (response.status >= 200 && response.status < 300) {
        await complete(client, row, true, null, statusCode, null);
        result.delivered += 1;
        continue;
      }
      failure = `http_${response.status}`;
    } catch (err) {
      failure = err instanceof Error ? err.name : "network_error";
    }

    // 4xx (menos 408/429) = erro do assinante: repetir nao resolve.
    const permanent = statusCode !== null && statusCode >= 400 && statusCode < 500
      && statusCode !== 408 && statusCode !== 429;
    const retryAt = permanent ? null : nextAttemptAt(row.attempts, now());

    if (retryAt === null) {
      await complete(client, row, false, failure, statusCode, null);
      result.failed += 1;
    } else {
      await complete(client, row, false, failure, statusCode, retryAt.toISOString());
      result.retried += 1;
    }
  }

  return result;
}

async function complete(
  client: DispatchClient,
  row: DeliveryRow,
  success: boolean,
  errorText: string | null,
  statusCode: number | null,
  retryAt: string | null,
): Promise<void> {
  await client.rpc("webhook_complete_delivery", {
    p_delivery_id: row.delivery_id,
    p_claim_token: row.claim_token,
    p_success: success,
    p_error: errorText,
    p_status_code: statusCode,
    p_retry_at: retryAt,
  });
}


/**
 * Dois jeitos de autorizar, os dois server-side:
 *   - `x-cron-secret` = `ZAPP_WEBHOOK_CRON_SECRET` (pg_cron/scheduler);
 *   - `Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>` (chamada administrativa).
 * Sem nenhum dos dois configurados responde 401 — nunca abre por falta de config.
 */
export function isAuthorized(req: Request): boolean {
  const cronSecret = Deno.env.get("ZAPP_WEBHOOK_CRON_SECRET") ?? "";
  const providedCron = req.headers.get("x-cron-secret") ?? "";
  if (cronSecret && providedCron && timingSafeStringEqual(cronSecret, providedCron)) return true;

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const bearer = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (serviceKey && bearer && timingSafeStringEqual(serviceKey, bearer)) return true;

  return false;
}

/** Segredo do sistema cliente, lido do Vault pela RPC (service_role). */
export async function readSigningSecret(
  client: DispatchClient,
  integrationClientId: string | null,
): Promise<string | null> {
  if (!integrationClientId) return null;
  const { data, error } = await client.rpc("api_webhook_get_secret", {
    p_integration_client_id: integrationClientId,
  });
  if (error || typeof data !== "string") return null;
  return data;
}
export async function handleWebhookDispatchRequest(req: Request, deps?: Partial<DispatchDeps>): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") return errorResponse("Method not allowed", 405, req);
  if (!isAuthorized(req)) return errorResponse("Unauthorized", 401, req);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return errorResponse("Service client is not configured", 500, req);
    const client = deps?.client ?? (createClient(url, key) as unknown as DispatchClient);
    const secretResolver = deps?.secretResolver ?? ((id: string | null) => readSigningSecret(client, id));
    const result = await dispatchPendingWebhooks({ ...deps, client, secretResolver });
    return jsonResponse(result, 200, req);
  } catch (err) {
    return internalErrorResponse(err, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleWebhookDispatchRequest(req));
}
