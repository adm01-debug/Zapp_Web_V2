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
 *   * `client_message_id` tem ledger proprio (`integration_message_log`):
 *     retry com o mesmo id (texto ou midia) responde 202 `idempotent: true`
 *     com o id da primeira entrega, sem reenviar ao provedor.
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
  | "duplicate"
  | "recipient_suppressed"
  | "message_group_not_found"
  | "channel_not_allowed"
  | "delivery_failed"
  | "project_not_allowed"
  | "recipient_unresolved"
  | "too_many_recipients"
  | "action_not_implemented";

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
  duplicate: "Ja existe um envio em curso com este client_message_id. Aguarde o desfecho.",
  recipient_suppressed: "O destinatario pediu para nao receber mensagens.",
  message_group_not_found: "Grupo de trabalho nao encontrado no Zapp.",
  channel_not_allowed: "Canal nao liberado para esta credencial.",
  delivery_failed: "A mensagem entrou na fila mas nao foi despachada.",
  project_not_allowed: "Este projeto nao pertence a credencial usada.",
  recipient_unresolved: "Nao foi possivel achar o WhatsApp deste destinatario.",
  too_many_recipients: "Destinatarios demais nesta chamada. Divida em lotes.",
  action_not_implemented: "Acao ainda nao suportada por esta porta.",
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
  duplicate: 409,
  recipient_suppressed: 422,
  message_group_not_found: 404,
  channel_not_allowed: 403,
  delivery_failed: 502,
  project_not_allowed: 403,
  recipient_unresolved: 422,
  too_many_recipients: 400,
  action_not_implemented: 501,
};

export interface ConnectionRow {
  instance_id: string | null;
  status: string | null;
}

/** MÃƒÂ­nimo do client Supabase que a edge usa (permite teste com stub). */
export interface EdgeClient {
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
      /** Listagem sem filtro (`action: "list"`). */
      limit: (n: number) => PromiseLike<{ data: unknown; error: unknown }>;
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

/** Resultado do claim de idempotencia. `null` = sem dedupe (id ausente). */
type Claim =
  | { kind: "claimed"; id: string }
  | { kind: "sent"; messageId: string }
  | { kind: "in_flight" }
  | null;

/**
 * Reivindica o `client_message_id` no ledger antes de falar com o provedor.
 *
 * Falha de banco NAO vira "ja enviado" nem bloqueia o envio: a edge segue sem
 * dedupe e registra o erro. Perder a trava e ruim; deixar de entregar a
 * mensagem do sistema interno e pior.
 */
async function claimIdempotency(
  deps: EdgeDeps,
  clientMessageId: unknown,
  kind: "text" | "media",
): Promise<Claim> {
  const id = typeof clientMessageId === "string" ? clientMessageId.trim() : "";
  if (!id) return null;

  const { data, error } = await deps.client.rpc("integration_message_claim", {
    p_client_message_id: id,
    p_kind: kind,
  });
  if (error !== null) {
    console.error(
      `[integration-messages] claim falhou cid=${id}: ${error.message ?? "erro"}`,
    );
    return null;
  }
  const row = Array.isArray(data) ? data[0] as Record<string, unknown> : null;
  const outcome = typeof row?.outcome === "string" ? row.outcome : "";
  if (outcome === "sent") {
    return {
      kind: "sent",
      messageId: typeof row?.provider_message_id === "string"
        ? row.provider_message_id
        : "",
    };
  }
  if (outcome === "in_flight") return { kind: "in_flight" };
  if (outcome === "claimed" && typeof row?.claim_id === "string") {
    return { kind: "claimed", id: row.claim_id };
  }
  return null;
}

/** Fecha a tentativa reivindicada. Erro aqui so vai para o log. */
async function settleClaim(
  deps: EdgeDeps,
  claim: Claim,
  status: "sent" | "failed",
  messageId?: string,
): Promise<void> {
  if (claim?.kind !== "claimed") return;
  const { error } = await deps.client.rpc("integration_message_settle", {
    p_claim_id: claim.id,
    p_status: status,
    p_provider_message_id: messageId ?? null,
  });
  if (error !== null) {
    console.error(
      `[integration-messages] settle ${status} falhou claim=${claim.id}: ${
        error.message ?? "erro"
      }`,
    );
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

  const claim = await claimIdempotency(
    deps,
    body.client_message_id,
    mode === "media" ? "media" : "text",
  );
  if (claim?.kind === "sent") {
    return jsonResponse(
      { message_id: claim.messageId, status: "queued", idempotent: true },
      202,
      req,
    );
  }
  if (claim?.kind === "in_flight") return fail("duplicate", req);

  let mediaUrl: string | undefined;
  let mimeType: string | undefined;
  let caption: string | undefined;
  if (mode === "media") {
    const media = await resolveMedia(body.media, body.mimetype, deps);
    if (!media.ok) {
      await settleClaim(deps, claim, "failed");
      return fail("media_invalid", req);
    }
    mediaUrl = media.url;
    mimeType = media.mimeType;
    caption = typeof body.caption === "string" ? body.caption.slice(0, MAX_CAPTION) : undefined;
    if (!payload.text.trim() && !caption) {
      await settleClaim(deps, claim, "failed");
      return fail("media_invalid", req);
    }
  }


  // Destino resolvido ANTES do ledger: o pedido precisa apontar para o registro real.
  let destination: { kind: DestinationKind; contactId?: string; groupId?: string };
  if (payload.destination.kind === "contact") {
    const { data, error } = await deps.client.rpc("integration_find_or_create_contact", {
      p_client_id: client.clientId,
      p_phone: payload.destination.phone,
      p_name: payload.destination.name ?? null,
    });
    if (error) {
      await settleClaim(deps, claim, "failed");
      return fail(mapRpcError(error.message), req);
    }
    const contactId = typeof data === "string" ? data : (data as { id?: string } | null)?.id;
    if (!contactId || !isUuid(contactId)) {
      await settleClaim(deps, claim, "failed");
      return fail("invalid_number", req);
    }
    destination = { kind: "contact", contactId };
  } else {
    const jid = payload.destination.groupJid;
    if (!jid) {
      await settleClaim(deps, claim, "failed");
      return fail("invalid_body", req);
    }
    const group = await resolveGroup(deps.client, jid);
    if (!group) {
      await settleClaim(deps, claim, "failed");
      return fail("message_group_not_found", req);
    }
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
  if (beginError) {
    await settleClaim(deps, claim, "failed");
    return fail(mapRpcError(beginError.message), req);
  }

  const begin = (beginData ?? {}) as {
    request_id?: string;
    idempotent?: boolean;
    status?: string;
    message_id?: string | null;
  };
  const requestId = begin.request_id;
  if (!requestId) {
    await settleClaim(deps, claim, "failed");
    return fail("delivery_failed", req);
  }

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
    await settleClaim(deps, claim, "failed");
    await deps.client.rpc("integration_finish_request", {
      p_request_id: requestId,
      p_message_id: null,
      p_error_code: queued.code,
    }).then(() => undefined, () => undefined);
    return fail(queued.code, req);
  }

  await settleClaim(deps, claim, "sent", queued.messageId);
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

/* ------------------------------------------------------------------------ *
 * Formato "projeto/audiencia" — o contrato combinado com os sistemas do
 * ecossistema (Supply, Departamento Pessoal, Loggi, Singu...).
 *
 *   POST /functions/v1/integration-messages/external-send-message
 *     (mesma assinatura da function `external-send-message`, servida aqui in-process)
 *   { action?: "send"|"list", project, audience?: "collaborator"|"group",
 *     text?, media?: { url }, recipients?: [{ phone|email }],
 *     group_jids?: [...], group_keys?: [...], request_id?, dry_run?, expires_at? }
 *
 * `project` e o slug do cliente de integracao: a chave `zk_live_` de um sistema
 * nao envia em nome de outro (`403 project_not_allowed`). A lista de sistemas e
 * dado (`integration_clients`), nao CHECK de migration — incluir sistema novo e
 * criar cliente, nunca alterar a edge.
 * ------------------------------------------------------------------------ */

/** Teto por chamada: acima disso o chamador deve paginar. */
export const MAX_RECIPIENTS_PER_CALL = 50;

const AUDIENCES = ["collaborator", "group"] as const;
type ProjectAudience = (typeof AUDIENCES)[number];

interface ProjectTarget {
  ref: string;
  kind: DestinationKind;
  contactId?: string;
  groupId?: string;
}

interface ProjectResult {
  ref: string;
  status: "queued" | "duplicate" | "failed" | "dry_run";
  message_id?: string | null;
  error_code?: IntegrationErrorCode;
}

function textField(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  return trimmed;
}

/** Tipo da mensagem na fila canônica a partir do mimetype do anexo. */
function mediaMessageType(mimeType: unknown): string {
  const mime = (typeof mimeType === "string" ? mimeType : "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "document";
}

function uniqueRefs(values: unknown[], maxLength: number): string[] {  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = textField(value, maxLength);
    if (text !== null && !seen.has(text)) {
      seen.add(text);
      out.push(text);
    }
  }
  return out;
}

/** UUID deterministico de `request_id` + destinatario: retry nao duplica. */
export async function seededIdempotencyKey(seed: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed)),
  );
  digest[6] = (digest[6] & 0x0f) | 0x40;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = Array.from(digest.slice(0, 16))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Colaborador por e-mail: quem guarda o telefone e o cadastro de contatos do
 * Zapp; o e-mail e so o endereco combinado com o DP/Brindes. Sem telefone a
 * mensagem nao sai — nunca inferir numero a partir de e-mail.
 */
async function phoneByEmail(deps: EdgeDeps, email: string): Promise<string | null> {
  const normalized = email.trim().toLowerCase();
  try {
    const { data } = await deps.client
      .from("contacts")
      .select("phone")
      .eq("email", normalized)
      .maybeSingle();
    const phone = (data as { phone?: string | null } | null)?.phone ?? null;
    return phone !== null && /\d{10,15}/.test(phone.replace(/\D/g, "")) ? phone : null;
  } catch {
    return null;
  }
}

async function groupByName(deps: EdgeDeps, name: string): Promise<GroupRow | null> {
  try {
    const { data } = await deps.client
      .from("whatsapp_groups")
      .select("id, name, whatsapp_connection_id")
      .eq("name", name)
      .maybeSingle();
    const row = data as GroupRow | null;
    return row?.id ? row : null;
  } catch {
    return null;
  }
}

/** Resolve `recipients[]` / `group_*[]` para registros reais do Zapp. */
async function resolveProjectTargets(
  deps: EdgeDeps,
  client: IntegrationClientContext,
  audience: ProjectAudience,
  body: Record<string, unknown>,
): Promise<{ targets: ProjectTarget[]; unresolved: string[] }> {
  const targets: ProjectTarget[] = [];
  const unresolved: string[] = [];

  if (audience === "group") {
    const jids = uniqueRefs(
      Array.isArray(body.group_jids) ? body.group_jids : [],
      120,
    );
    for (const jid of jids) {
      const parsed = parseDestination(jid);
      const group = parsed?.kind === "group" ? await resolveGroup(deps.client, jid) : null;
      if (!group) unresolved.push(jid);
      else targets.push({ ref: jid, kind: "group", groupId: group.id });
    }
    const keys = uniqueRefs(
      Array.isArray(body.group_keys) ? body.group_keys : [],
      160,
    );
    for (const key of keys) {
      const group = await groupByName(deps, key);
      if (!group) unresolved.push(key);
      else targets.push({ ref: key, kind: "group", groupId: group.id });
    }
    return { targets, unresolved };
  }

  const recipients = Array.isArray(body.recipients) ? body.recipients : [];
  for (const entry of recipients) {
    if (typeof entry !== "object" || entry === null) {
      unresolved.push("(invalido)");
      continue;
    }
    const record = entry as Record<string, unknown>;
    const phone = textField(record.phone, 32);
    const email = textField(record.email, 160);
    const ref = phone ?? email ?? "(vazio)";
    let number = phone;
    if (number === null && email !== null) number = await phoneByEmail(deps, email);
    const parsed = number === null ? null : parseDestination(number);
    if (parsed === null || parsed.kind !== "contact") {
      unresolved.push(ref);
      continue;
    }
    const { data, error } = await deps.client.rpc("integration_find_or_create_contact", {
      p_client_id: client.clientId,
      p_phone: parsed.to,
      p_name: null,
    });
    if (error) unresolved.push(ref);
    else {
      const contactId = typeof data === "string" ? data : (data as { id?: string } | null)?.id;
      if (!contactId || !isUuid(contactId)) unresolved.push(ref);
      else targets.push({ ref, kind: "contact", contactId });
    }
  }
  return { targets, unresolved };
}

/** `list` — quais grupos o Zapp conhece (o chamador precisa do nome exato). */
async function groupsResponse(req: Request, deps: EdgeDeps): Promise<Response> {
  const { data } = await deps.client
    .from("whatsapp_groups")
    .select("id, name, group_id")
    .limit(500);
  const groups = (Array.isArray(data) ? data : []).map((row) => {
    const record = row as { id?: string; name?: string | null; group_id?: string | null };
    return { id: record.id ?? null, name: record.name ?? null, group_id: record.group_id ?? null };
  });
  return jsonResponse({ groups, count: groups.length }, 200, req);
}

async function handleProjectList(req: Request, deps: EdgeDeps): Promise<Response> {
  const auth = await resolveIntegrationClient(req, {
    service: deps.client,
    pepper: deps.keyPepper ?? "",
    enabled: deps.enabled,
    legacyKey: deps.integrationKey,
    legacySlug: deps.legacySlug,
  });
  if (!auth.ok) return fail("unauthorized", req);
  return await groupsResponse(req, deps);
}

async function handleProjectSend(req: Request, deps: EdgeDeps): Promise<Response> {
  if (deps.enabled === false) return fail("disabled", req);

  const body = await readJson(req, MAX_TEXT_BYTES);
  if (!body) return fail("invalid_body", req);

  const now = (deps.now ?? (() => new Date()))();
  if (isExpired(body.expires_at, now)) return fail("expired", req);

  // `x-cron-secret` e o cabecalho que os consumidores ja usam; ele vale como a
  // credencial unica do contrato antigo, nunca como segredo por sistema.
  const cronSecret = (req.headers.get("x-cron-secret") ?? "").trim();
  const authReq = cronSecret
    ? new Request(req.url, {
      method: req.method,
      headers: new Headers({ Authorization: `Bearer ${cronSecret}` }),
    })
    : req;

  const auth = await resolveIntegrationClient(authReq, {
    service: deps.client,
    pepper: deps.keyPepper ?? "",
    enabled: deps.enabled,
    legacyKey: deps.integrationKey,
    legacySlug: deps.legacySlug,
  });
  if (!auth.ok) {
    const code = auth.error.code;
    return fail(code === "disabled" || code === "rate_limited" ? code : "unauthorized", req);
  }
  const client = auth.client;

  const action = textField(body.action, 40) ?? "send";
  if (action === "list") return await groupsResponse(req, deps);
  if (action === "sync_collaborators" || action === "upsert_group") {
    // Identidade de colaborador e dado do DP e grupo e cadastro do Zapp: quem
    // escreve aqui e a tela/admin, nao a porta de envio.
    return fail("action_not_implemented", req);
  }
  if (action !== "send") return fail("invalid_body", req);

  const project = textField(body.project, 40);
  if (project === null) return fail("invalid_body", req);
  if (project !== client.slug) return fail("project_not_allowed", req);

  const rawAudience = textField(body.audience, 20) ?? "collaborator";
  if (!(AUDIENCES as readonly string[]).includes(rawAudience)) return fail("invalid_body", req);
  const audience = rawAudience as ProjectAudience;

  const text = textField(body.text, 4096);
  const media = (typeof body.media === "object" && body.media !== null
    ? body.media
    : {}) as Record<string, unknown>;
  const mediaUrl = textField(media.url, 2048);
  if (text === null && mediaUrl === null) return fail("invalid_body", req);
  if (mediaUrl !== null && !/^https:\/\//i.test(mediaUrl)) return fail("media_invalid", req);

  const dryRun = body.dry_run === true;
  const requestId = textField(body.request_id, 120) ?? crypto.randomUUID();

  const { targets, unresolved } = await resolveProjectTargets(deps, client, audience, body);
  const totalRequested = targets.length + unresolved.length;
  if (totalRequested > MAX_RECIPIENTS_PER_CALL) return fail("too_many_recipients", req);
  if (totalRequested === 0) return fail("invalid_body", req);

  const results: ProjectResult[] = unresolved.map((ref) => ({
    ref,
    status: "failed" as const,
    error_code: "recipient_unresolved" as const,
  }));
  let delivered = 0;
  let duplicate = 0;

  for (const target of targets) {
    if (dryRun) {
      results.push({ ref: target.ref, status: "dry_run" });
      continue;
    }

    const idempotencyKey = await seededIdempotencyKey(`${requestId}:${target.ref}`);
    const requestHash = await hashIntegrationRequest(
      {
        destination: {
          kind: target.kind,
          ...(target.kind === "contact" ? { phone: target.ref } : { groupId: target.groupId }),
        },
        text: text ?? "",
        channel: "whatsapp",
        reference: mediaUrl === null ? {} : { url: mediaUrl },
        metadata: { project, audience },
      },
      { url: mediaUrl ?? undefined, mimeType: textField(media.mimetype, 120) ?? undefined },
    );

    const { data: beginData, error: beginError } = await deps.client.rpc("integration_begin_request", {
      p_client_id: client.clientId,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
      p_destination_kind: target.kind,
      p_contact_id: target.contactId ?? null,
      p_whatsapp_group_id: target.groupId ?? null,
      p_channel_requested: "whatsapp",
      p_reference_type: null,
      p_reference_id: null,
      p_reference_url: mediaUrl ?? null,
      p_metadata: { project, audience, request_id: requestId },
    });
    if (beginError) {
      results.push({ ref: target.ref, status: "failed", error_code: mapRpcError(beginError.message) });
      continue;
    }

    const begin = (beginData ?? {}) as { request_id?: string; idempotent?: boolean; message_id?: string | null };
    if (begin.request_id && begin.idempotent === true) {
      duplicate += 1;
      results.push({ ref: target.ref, status: "duplicate", message_id: begin.message_id ?? null });
      continue;
    }
    if (!begin.request_id) {
      results.push({ ref: target.ref, status: "failed", error_code: "delivery_failed" });
      continue;
    }

    const queued = await enqueue(deps, client, target, {
      clientMessageId: crypto.randomUUID(),
      text: text ?? "",
      messageType: mediaUrl === null ? "text" : mediaMessageType(media.mimetype),
      ...(mediaUrl !== null ? { mediaUrl } : {}),
    });
    if (!queued.ok) {
      await deps.client.rpc("integration_finish_request", {
        p_request_id: begin.request_id,
        p_message_id: null,
        p_error_code: queued.code,
      }).then(() => undefined, () => undefined);
      results.push({ ref: target.ref, status: "failed", error_code: queued.code });
      continue;
    }

    await deps.client.rpc("integration_finish_request", {
      p_request_id: begin.request_id,
      p_message_id: queued.messageId,
      p_error_code: null,
    }).then(() => undefined, () => undefined);

    if (deps.deliver) {
      await deps.deliver(queued.messageId, client.agentUserId).catch(() => ({ ok: false }));
    }
    delivered += 1;
    results.push({ ref: target.ref, status: "queued", message_id: queued.messageId });
  }

  const failed = results.filter((result) => result.status === "failed").length;
  return jsonResponse(
    {
      ok: failed === 0,
      request_id: requestId,
      project,
      audience,
      delivered,
      failed,
      duplicate,
      dry_run: dryRun,
      results,
    },
    200,
    req,
  );
}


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
  // Contrato "projeto/audiencia" usado pelos sistemas (Supply, Singu, DP, Loggi).
  // Mesma assinatura da `external-send-message`; o path fica aqui para nao criar
  // uma segunda porta (manifest e config.toml sao gerados por edge).
  if (path.endsWith("/external-send-message")) {
    if (method === "GET") return await handleProjectList(req, deps);
    if (method === "POST") return await handleProjectSend(req, deps);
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