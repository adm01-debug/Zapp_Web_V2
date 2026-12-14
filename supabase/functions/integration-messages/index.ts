/**
 * integration-messages Ã¢â‚¬â€ canal ÃƒÂºnico de mensagem interna da Promo Brindes.
 *
 * Regra de negÃƒÂ³cio (dono, 14/12/2026): mensagem aos colaboradores sai pelo Zapp
 * Web V2, tanto para o contato individual quanto para o grupo de trabalho.
 *
 * Contrato pÃƒÂºblico (nÃƒÂ£o pode quebrar): `docs/integracoes/zapp-messaging-api.yaml`
 *   POST /messages/send-text
 *   POST /messages/send-media
 *   GET  /health
 * `number` aceita telefone (E.164 sem `+`) OU JID de grupo `<digitos>@g.us`.
 *
 * O que mudou nesta versÃƒÂ£o: o envio deixa de falar com a Evolution por fora e
 * passa a usar a FILA CANÃƒâ€NICA do inbox (`enqueue_integration_*` + worker
 * `message-delivery`). ConsequÃƒÂªncias, todas desejadas:
 *   * a mensagem aparece no histÃƒÂ³rico da conversa, com status e recibo;
 *   * o destinatÃƒÂ¡rio ÃƒÂ© o registro real (`contacts` / `whatsapp_groups`), entÃƒÂ£o
 *     nÃƒÂ£o existe cÃƒÂ³pia paralela de colaborador nem de grupo;
 *   * `Idempotency-Key` fica registrado em `integration_message_requests`:
 *     retry do chamador nÃƒÂ£o duplica mensagem;
 *   * cada sistema pode ter chave prÃƒÂ³pria, revogÃƒÂ¡vel, em vez de um segredo ÃƒÂºnico.
 *
 * Credenciais aceitas: `x-zapp-key: zk_live_...` (chave por cliente) ou
 * `Authorization: Bearer <ZAPP_INTEGRATION_API_KEY>` (contrato antigo, mapeado
 * para o cliente `legacy-bearer`).
 *
 * Kill switch: `INTEGRATION_SEND_ENABLED=false` derruba o envio com 503 sem
 * derrubar `/health`.
 */

import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import {
  handleCors,
  jsonResponse,
  requireEnv,
} from "../_shared/validation.ts";
import {
  type IntegrationClientContext,
  resolveIntegrationClient,
  sameSecret,
} from "../_shared/integration-auth.ts";
import {
  hashIntegrationRequest,
  integrationErrorFromDatabase,
  isUuid,
  parseIntegrationSendBody,
  parseLegacySendBody,
  type IntegrationSendBody,
} from "../_shared/integration-contract.ts";

/** CÃƒÂ³digos estÃƒÂ¡veis do contrato Ã¢â‚¬â€ o cliente mapeia cÃƒÂ³digo -> aÃƒÂ§ÃƒÂ£o. */
export type IntegrationErrorCode =
  | "invalid_number"
  | "invalid_body"
  | "instance_unavailable"
  | "unauthorized"
  | "disabled"
  | "media_invalid"
  | "expired"
  | "rate_limited"
  | "provider_rejected"
  | "idempotency_conflict"
  | "recipient_suppressed"
  | "message_group_not_found"
  | "channel_not_allowed"
  | "delivery_failed";

/** Texto fixo por cÃƒÂ³digo: nunca carrega corpo do provedor nem destinatÃƒÂ¡rio. */
export const ERROR_MESSAGES: Record<IntegrationErrorCode, string> = {
  invalid_number: "Numero invalido ou sem WhatsApp.",
  invalid_body: "Corpo do pedido invalido.",
  instance_unavailable: "A conexao do WhatsApp esta desconectada. Reconecte a instancia.",
  unauthorized: "Credencial da integracao ausente ou invalida.",
  disabled: "O envio pelo Zapp esta desligado no momento.",
  media_invalid: "Midia invalida ou nao suportada.",
  expired: "A mensagem chegou depois do prazo de entrega.",
  rate_limited: "A conexao esta limitada no momento. Tente de novo.",
  provider_rejected: "O provedor recusou o envio da mensagem.",
  idempotency_conflict: "Idempotency-Key reutilizada com outro conteudo.",
  recipient_suppressed: "O destinatario pediu para nao receber mensagens.",
  message_group_not_found: "Grupo de trabalho nao encontrado no Zapp.",
  channel_not_allowed: "Canal nao liberado para esta credencial.",
  delivery_failed: "A mensagem entrou na fila mas nao foi despachada.",
};

const MAX_TEXT_BYTES = 64 * 1024;
const MAX_MEDIA_BYTES = 12 * 1024 * 1024;
const MAX_CAPTION = 1024;
/** v1 entrega imagem; espelha os mimetypes aceitos pelo bucket `whatsapp-media`. */
const ALLOWED_MEDIA_MIME = /^image\/(jpeg|png|webp)$/;
const GROUP_JID = /^\d{10,25}@g\.us$/;

/** HTTP status por cÃƒÂ³digo Ã¢â‚¬â€ mudar isto quebra cliente. */
const STATUS_BY_CODE: Record<IntegrationErrorCode, number> = {
  invalid_number: 400,
  invalid_body: 400,
  instance_unavailable: 503,
  unauthorized: 401,
  disabled: 503,
  media_invalid: 422,
  expired: 410,
  rate_limited: 429,
  provider_rejected: 400,
  idempotency_conflict: 409,
  recipient_suppressed: 422,
  message_group_not_found: 404,
  channel_not_allowed: 403,
  delivery_failed: 502,
};

export interface ConnectionRow {
  instance_id: string | null;
  status: string | null;
}

/** MÃƒÂ­nimo do client Supabase que a edge usa (permite teste com stub). */
export interface EdgeClient {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }>;
  from: (table: string) => {
    select: (
      columns: string,
      options?: { count?: "exact"; head?: boolean },
    ) => {
      eq: (column: string, value: string) => {
        /** Presente quando a consulta pede `count` (head count do `/health`). */
        count?: number | null;
        maybeSingle: () => PromiseLike<{ data: ConnectionRow | GroupRow | null; error: unknown }>;
        limit: (n: number) => {
          maybeSingle: () => PromiseLike<{ data: ConnectionRow | null; error: unknown }>;
        };
      };
    };
  };
}

export interface GroupRow {
  id: string;
  name?: string | null;
  whatsapp_connection_id?: string | null;
}

export interface EdgeDeps {
  client: EdgeClient;
  /** Segredo do contrato antigo (`ZAPP_INTEGRATION_API_KEY`). */
  integrationKey: string | null;
  /** Cliente que representa o segredo antigo. */
  legacySlug?: string | null;
  /** `INTEGRATION_KEY_PEPPER` Ã¢â‚¬â€ obrigatÃƒÂ³rio sÃƒÂ³ para chaves `zk_`. */
  keyPepper?: string | null;
  /** `INTEGRATION_SEND_ENABLED=false` desliga o envio. */
  enabled?: boolean;
  evolutionUrl?: string | null;
  evolutionKey?: string | null;
  /** Despacha a mensagem jÃƒÂ¡ enfileirada (worker `message-delivery`). */
  deliver?: (messageId: string, agentUserId: string) => Promise<{ ok: boolean; code?: string }>;
  /** Sobe mÃƒÂ­dia base64 e devolve URL https; `null` = nÃƒÂ£o suportado. */
  uploadMedia?: (bytes: Uint8Array, mimeType: string) => Promise<string | null>;
  now?: () => Date;
}

export type DestinationKind = "contact" | "group";

/**
 * Aceita telefone (10-15 dÃƒÂ­gitos, como a Evolution) ou JID de grupo.
 * Grupo ÃƒÂ© entregue direto: normalizar para dÃƒÂ­gitos destruiria o `@g.us`.
 */
export function parseDestination(
  raw: unknown,
): { kind: DestinationKind; to: string } | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  if (GROUP_JID.test(value)) return { kind: "group", to: value };
  if (value.includes("@")) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  return { kind: "contact", to: digits };
}

export function fail(code: IntegrationErrorCode, req: Request): Response {
  return jsonResponse(
    { error: { code, message: ERROR_MESSAGES[code] } },
    STATUS_BY_CODE[code],
    req,
  );
}

/** Vencimento: `expires_at` no passado nÃƒÂ£o se entrega (alerta vencido). */
export function isExpired(raw: unknown, now: Date): boolean {
  if (typeof raw !== "string" || !raw.trim()) return false;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getTime() <= now.getTime();
}

async function readJson(req: Request, maxBytes: number): Promise<Record<string, unknown> | null> {
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > maxBytes) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

/** ConexÃƒÂ£o alvo: a pedida no corpo, senÃƒÂ£o a primeira conectada. */
async function resolveConnection(
  client: EdgeClient,
  requested: unknown,
): Promise<ConnectionRow | null> {
  const query = client.from("whatsapp_connections").select("instance_id, status");
  try {
    if (typeof requested === "string" && requested.trim()) {
      const { data } = await query.eq("instance_id", requested.trim()).maybeSingle();
      return (data as ConnectionRow | null) ?? null;
    }
    const { data } = await query.eq("status", "connected").limit(1).maybeSingle();
    return (data as ConnectionRow | null) ?? null;
  } catch {
    return null;
  }
}

/** JID do grupo -> registro em `whatsapp_groups` (fonte da verdade dos grupos). */
async function resolveGroup(client: EdgeClient, jid: string): Promise<GroupRow | null> {
  try {
    const { data } = await client.from("whatsapp_groups")
      .select("id, name, whatsapp_connection_id")
      .eq("group_id", jid)
      .maybeSingle();
    const row = data as GroupRow | null;
    return row?.id ? row : null;
  } catch {
    return null;
  }
}

/** Normaliza o corpo: formato novo (`to`) ou legado jÃƒÂ¡ publicado (`number`). */
function parseBody(
  body: Record<string, unknown>,
  mode: "text" | "media" = "text",
): { ok: true; value: IntegrationSendBody } | { ok: false; error: IntegrationErrorCode } {
  const options = { textOptional: mode === "media" };
  const parsed = body.to !== undefined
    ? parseIntegrationSendBody(body, options)
    : parseLegacySendBody(body, options);
  if (parsed.ok) return parsed;
  const code = parsed.error.code;
  const mapped: IntegrationErrorCode = code === "invalid_recipient_phone"
    ? "invalid_number"
    : code === "invalid_body"
    ? "invalid_body"
    : code === "channel_not_implemented" || code === "channel_not_allowed"
    ? "channel_not_allowed"
    : code === "payload_too_large"
    ? "invalid_body"
    : "provider_rejected";
  return { ok: false, error: mapped };
}

/** Midia aceita: URL https, data URI base64 ou base64 puro + `mimetype` (sobe para o Storage). */
async function resolveMedia(
  raw: unknown,
  declaredMime: unknown,
  deps: EdgeDeps,
): Promise<{ ok: true; url: string; mimeType: string } | { ok: false }> {
  if (typeof raw !== "string" || !raw.trim()) return { ok: false };
  const value = raw.trim();
  // Contrato publicado: `media` em base64 puro + `mimetype` em campo proprio.
  const declared = typeof declaredMime === "string" ? declaredMime.trim().toLowerCase() : "";
  const dataMime = /^data:([^;,]+)[;,]/.exec(value)?.[1]?.toLowerCase();
  // Base64 puro exige `mimetype`: assumir jpeg por default ja entregou arquivo errado.
  const mimeType = declared || dataMime || (value.startsWith("https://") ? "image/jpeg" : null);
  if (!mimeType || !ALLOWED_MEDIA_MIME.test(mimeType)) return { ok: false };
  if (declared && dataMime && declared !== dataMime) return { ok: false };
  if (value.startsWith("https://")) return { ok: true, url: value, mimeType };
  const base64Match = /^data:[^;,]+;base64,(.+)$/.exec(value);
  const base64 = base64Match?.[1] ?? (dataMime ? null : value);
  if (!base64 || !deps.uploadMedia) return { ok: false };
  const normalized = base64.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) return { ok: false };
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(normalized), (char) => char.charCodeAt(0));
  } catch {
    return { ok: false };
  }
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_BYTES) return { ok: false };
  const url = await deps.uploadMedia(bytes, mimeType);
  return url ? { ok: true, url, mimeType } : { ok: false };
}

/** Converte erro SQL (`RAISE EXCEPTION '<code>'`) para o cÃƒÂ³digo do contrato. */
function mapRpcError(message: string | null | undefined): IntegrationErrorCode {
  const code = integrationErrorFromDatabase(message);
  switch (code) {
    case "recipient_suppressed":
    case "idempotency_conflict":
    case "channel_not_allowed":
    case "disabled":
    case "rate_limited":
    case "message_group_not_found":
      return code;
    case "no_connected_whatsapp_connection":
      return "instance_unavailable";
    case "invalid_recipient_phone":
      return "invalid_number";
    case "unauthorized":
      return "unauthorized";
    default:
      return "delivery_failed";
  }
}

interface RequestOutcome {
  requestId: string;
  messageId: string | null;
  idempotent: boolean;
}

/** Enfileira de verdade: contato ou grupo, sempre pela fila canÃƒÂ´nica. */
async function enqueue(
  deps: EdgeDeps,
  client: IntegrationClientContext,
  destination: { kind: DestinationKind; contactId?: string; groupId?: string },
  input: { clientMessageId: string; text: string; messageType: string; mediaUrl?: string; caption?: string },
): Promise<{ ok: true; messageId: string } | { ok: false; code: IntegrationErrorCode }> {
  const args = destination.kind === "contact"
    ? {
      p_client_id: client.clientId,
      p_contact_id: destination.contactId,
      p_client_message_id: input.clientMessageId,
      p_content: input.text,
      p_message_type: input.messageType,
      p_media_url: input.mediaUrl ?? null,
      p_caption: input.caption ?? null,
    }
    : {
      p_client_id: client.clientId,
      p_group_id: destination.groupId,
      p_client_message_id: input.clientMessageId,
      p_content: input.text,
      p_message_type: input.messageType,
      p_media_url: input.mediaUrl ?? null,
      p_caption: input.caption ?? null,
    };
  const fn = destination.kind === "contact"
    ? "enqueue_integration_outbound_message"
    : "enqueue_integration_group_outbound_message";

  const { data, error } = await deps.client.rpc(fn, args);
  if (error) return { ok: false, code: mapRpcError(error.message) };
  const row = (Array.isArray(data) ? data[0] : data) as { id?: string } | null;
  if (!row?.id) return { ok: false, code: "delivery_failed" };
  return { ok: true, messageId: row.id };
}

async function handleSend(
  req: Request,
  deps: EdgeDeps,
  mode: "text" | "media",
): Promise<Response> {
  if (deps.enabled === false) return fail("disabled", req);

  const body = await readJson(req, mode === "media" ? MAX_MEDIA_BYTES + 64 * 1024 : MAX_TEXT_BYTES);
  if (!body) return fail(mode === "media" ? "media_invalid" : "invalid_body", req);

  const now = (deps.now ?? (() => new Date()))();
  if (isExpired(body.expires_at, now)) return fail("expired", req);

  const parsed = parseBody(body, mode);
  if (!parsed.ok) return fail(parsed.error, req);
  const payload = parsed.value;

  let mediaUrl: string | undefined;
  let mimeType: string | undefined;
  let caption: string | undefined;
  if (mode === "media") {
    const media = await resolveMedia(body.media, body.mimetype, deps);
    if (!media.ok) return fail("media_invalid", req);
    mediaUrl = media.url;
    mimeType = media.mimeType;
    caption = typeof body.caption === "string" ? body.caption.slice(0, MAX_CAPTION) : undefined;
    if (!payload.text.trim() && !caption) return fail("media_invalid", req);
  }

  const auth = await resolveIntegrationClient(req, {
    service: deps.client,
    pepper: deps.keyPepper ?? "",
    enabled: deps.enabled,
    legacyKey: deps.integrationKey,
    legacySlug: deps.legacySlug,
  });
  if (!auth.ok) {
    const code = auth.error.code;
    return fail(code === "disabled" || code === "rate_limited" || code === "unauthorized" ? code : "unauthorized", req);
  }
  const client = auth.client;

  // Destino resolvido ANTES do ledger: o pedido precisa apontar para o registro real.
  let destination: { kind: DestinationKind; contactId?: string; groupId?: string };
  if (payload.destination.kind === "contact") {
    const { data, error } = await deps.client.rpc("integration_find_or_create_contact", {
      p_client_id: client.clientId,
      p_phone: payload.destination.phone,
      p_name: payload.destination.name ?? null,
    });
    if (error) return fail(mapRpcError(error.message), req);
    const contactId = typeof data === "string" ? data : (data as { id?: string } | null)?.id;
    if (!contactId || !isUuid(contactId)) return fail("invalid_number", req);
    destination = { kind: "contact", contactId };
  } else {
    const jid = payload.destination.groupJid;
    if (!jid) return fail("invalid_body", req);
    const group = await resolveGroup(deps.client, jid);
    if (!group) return fail("message_group_not_found", req);
    destination = { kind: "group", groupId: group.id };
  }

  const requestedIdempotency = (req.headers.get("Idempotency-Key") ?? "").trim();
  const bodyIdempotency = typeof body.idempotency_key === "string" ? body.idempotency_key.trim() : "";
  const bodyClientMessageId = typeof body.client_message_id === "string" ? body.client_message_id.trim() : "";
  const candidate = requestedIdempotency || bodyIdempotency || bodyClientMessageId;
  const idempotencyKey = isUuid(candidate) ? candidate.toLowerCase() : crypto.randomUUID();
  const clientMessageId = isUuid(bodyClientMessageId) ? bodyClientMessageId.toLowerCase() : crypto.randomUUID();
  const requestHash = await hashIntegrationRequest(payload, { url: mediaUrl, mimeType });

  const { data: beginData, error: beginError } = await deps.client.rpc("integration_begin_request", {
    p_client_id: client.clientId,
    p_idempotency_key: idempotencyKey,
    p_request_hash: requestHash,
    p_destination_kind: destination.kind,
    p_contact_id: destination.contactId ?? null,
    p_whatsapp_group_id: destination.groupId ?? null,
    p_channel_requested: payload.channel,
    p_reference_type: payload.reference.type ?? null,
    p_reference_id: payload.reference.id ?? null,
    p_reference_url: payload.reference.url ?? null,
    p_metadata: payload.metadata,
  });
  if (beginError) return fail(mapRpcError(beginError.message), req);

  const begin = (beginData ?? {}) as {
    request_id?: string;
    idempotent?: boolean;
    status?: string;
    message_id?: string | null;
  };
  const requestId = begin.request_id;
  if (!requestId) return fail("delivery_failed", req);

  if (begin.idempotent === true) {
    // Replay: mesma chave, mesmo conteÃƒÂºdo. NÃƒÂ£o enfileira de novo.
    return jsonResponse(
      {
        message_id: begin.message_id ?? "",
        request_id: requestId,
        status: begin.status ?? "accepted",
        idempotent: true,
      },
      202,
      req,
    );
  }

  const queued = await enqueue(deps, client, destination, {
    clientMessageId,
    text: payload.text || (caption ?? ""),
    messageType: mode === "media" ? "image" : "text",
    mediaUrl,
    caption: caption ?? (mode === "media" ? payload.text : undefined),
  });
  if (!queued.ok) {
    await deps.client.rpc("integration_finish_request", {
      p_request_id: requestId,
      p_message_id: null,
      p_error_code: queued.code,
    }).then(() => undefined, () => undefined);
    return fail(queued.code, req);
  }

  await deps.client.rpc("integration_finish_request", {
    p_request_id: requestId,
    p_message_id: queued.messageId,
    p_error_code: null,
  }).then(() => undefined, () => undefined);

  // A fila ÃƒÂ© a verdade: se o despacho imediato falhar, a mensagem continua
  // enfileirada e o sweeper/atendente resolve Ã¢â‚¬â€ nunca respondemos erro por isso.
  let dispatched = true;
  if (deps.deliver) {
    const outcome = await deps.deliver(queued.messageId, client.agentUserId).catch(() => ({ ok: false }));
    dispatched = outcome.ok;
  }

  console.log(
    `[integration-messages] ${mode} ${destination.kind} client=${client.slug} cid=${clientMessageId} id=${queued.messageId} dispatched=${dispatched}`,
  );

  return jsonResponse(
    {
      message_id: queued.messageId,
      request_id: requestId,
      status: "queued",
      idempotent: false,
      dispatched,
    },
    202,
    req,
  );
}

/** Fila pendente: mensagens aceitas e ainda não confirmadas pelo provedor. */
async function countPending(client: EdgeClient): Promise<number> {
  try {
    const { count } = await client.from("messages")
      .select("id", { count: "exact", head: true })
      .eq("status", "sending");
    return typeof count === "number" ? count : 0;
  } catch {
    return 0;
  }
}

async function handleHealth(req: Request, deps: EdgeDeps): Promise<Response> {
  const connection = await resolveConnection(deps.client, null);
  const state = connection?.status === "connected"
    ? "connected"
    : connection?.status === "paused"
    ? "paused"
    : connection?.status
    ? "connecting"
    : "disconnected";
  return jsonResponse(
    {
      connection: state,
      pending: await countPending(deps.client),
      provider: "evolution",
      send_enabled: deps.enabled !== false,
    },
    200,
    req,
  );
}

export async function handleIntegrationMessagesRequest(
  req: Request,
  deps: EdgeDeps,
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  const method = req.method.toUpperCase();

  if (path.endsWith("/health") && method === "GET") {
    return await handleHealth(req, deps);
  }
  if (path.endsWith("/messages/send-text") && method === "POST") {
    return await handleSend(req, deps, "text");
  }
  if (path.endsWith("/messages/send-media") && method === "POST") {
    return await handleSend(req, deps, "media");
  }

  return jsonResponse(
    { error: { code: "not_found", message: "Rota nao encontrada." } },
    404,
    req,
  );
}

/** Despacho in-process do worker oficial da fila (sem rede, sem service key em header). */
async function dispatchDelivery(
  messageId: string,
  agentUserId: string,
  origin: string,
): Promise<{ ok: boolean; code?: string }> {
  const worker = await import("../message-delivery/index.ts");
  const response = await worker.handleMessageDeliveryRequest(
    new Request(`${origin}/functions/v1/message-delivery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId }),
    }),
    { requireAuth: () => ({ userId: agentUserId }) } as never,
  );
  return { ok: response.ok, code: response.ok ? undefined : String(response.status) };
}

/** MÃƒÂ­dia base64 -> bucket privado `whatsapp-media` (mesmo localizador dos agendamentos). */
function uploaderFor(url: string, serviceKey: string): (bytes: Uint8Array, mimeType: string) => Promise<string | null> {
  const client = createClient(url, serviceKey, { auth: { persistSession: false } });
  return async (bytes, mimeType) => {
    const extension = mimeType.split("/")[1]?.replace(/[^a-z0-9]/gi, "").slice(0, 5) || "jpg";
    const path = `integration/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${extension}`;
    const { error } = await client.storage.from("whatsapp-media").upload(path, bytes, {
      contentType: mimeType,
      upsert: false,
    });
    if (error) return null;
    return `${url}/storage/v1/object/public/whatsapp-media/${path}`;
  };
}

export function depsFromEnv(_req: Request): EdgeDeps {
  const supabaseUrl = requireEnv("SUPABASE_URL");
  const serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  const client = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  }) as unknown as EdgeClient;
  const flag = (Deno.env.get("INTEGRATION_SEND_ENABLED") ?? "true").trim().toLowerCase();
  return {
    client,
    integrationKey: Deno.env.get("ZAPP_INTEGRATION_API_KEY") ?? null,
    legacySlug: Deno.env.get("INTEGRATION_LEGACY_CLIENT_SLUG") ?? null,
    keyPepper: Deno.env.get("INTEGRATION_KEY_PEPPER") ?? null,
    enabled: flag !== "false",
    evolutionUrl: Deno.env.get("EVOLUTION_API_URL") ?? null,
    evolutionKey: Deno.env.get("EVOLUTION_API_KEY") ?? null,
    deliver: (messageId, agentUserId) =>
      dispatchDelivery(messageId, agentUserId, supabaseUrl),
    uploadMedia: uploaderFor(supabaseUrl, serviceKey),
  };
}

if (import.meta.main) {
  Deno.serve(async (req) => {
    const deps = depsFromEnv(req);
    if (deps.enabled !== false && (!deps.evolutionUrl || !deps.evolutionKey)) {
      return jsonResponse(
        {
          error: {
            code: "instance_unavailable",
            message: ERROR_MESSAGES.instance_unavailable,
          },
        },
        503,
        req,
      );
    }
    return await handleIntegrationMessagesRequest(req, deps);
  });
}

export { sameSecret };