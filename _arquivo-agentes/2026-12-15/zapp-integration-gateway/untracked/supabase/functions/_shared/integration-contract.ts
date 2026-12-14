/**
 * Contrato v1 do gateway de mensagens do Zapp Web V2 (`integration-send`).
 *
 * Um sistema interno da Promo (Promo Supply, Singu, Fator X, DP, Sentinela,
 * VisÃ£o, Loggi, Lalamove, Match, n8n) pede "mande esta mensagem para este
 * colaborador ou para este grupo de trabalho" e o Zapp entrega pelo WhatsApp,
 * registrando o envio no histÃ³rico do inbox.
 */

export type IntegrationChannel = "whatsapp" | "auto";
export type IntegrationDestinationKind = "contact" | "group";

export interface IntegrationReference {
  type?: string;
  id?: string;
  url?: string;
}

export interface IntegrationSendBody {
  destination: {
    kind: IntegrationDestinationKind;
    phone?: string;
    name?: string;
    groupId?: string;
    groupJid?: string;
  };
  text: string;
  channel: IntegrationChannel;
  reference: IntegrationReference;
  metadata: Record<string, unknown>;
}

export interface IntegrationContractError {
  code: string;
  status: number;
  message: string;
}

/** CÃ³digos estÃ¡veis â†’ HTTP. O cliente decide pelo `code`, nunca pela mensagem. */
export const INTEGRATION_ERRORS = {
  unauthorized: { status: 401, message: "Credencial de integraÃ§Ã£o invÃ¡lida" },
  disabled: { status: 503, message: "Gateway de integraÃ§Ã£o desligado" },
  idempotency_key_required: { status: 400, message: "CabeÃ§alho Idempotency-Key (uuid) Ã© obrigatÃ³rio" },
  idempotency_conflict: { status: 409, message: "Idempotency-Key reutilizada com outro conteÃºdo" },
  invalid_body: { status: 400, message: "Corpo do pedido invÃ¡lido" },
  payload_too_large: { status: 413, message: "Corpo do pedido acima do limite" },
  channel_not_allowed: { status: 403, message: "Canal nÃ£o liberado para este cliente" },
  channel_not_implemented: { status: 501, message: "Canal ainda nÃ£o suportado pelo gateway" },
  rate_limited: { status: 429, message: "Limite de envio por minuto atingido" },
  invalid_recipient_phone: { status: 422, message: "Telefone do destinatÃ¡rio invÃ¡lido" },
  recipient_suppressed: { status: 422, message: "DestinatÃ¡rio pediu para nÃ£o receber mensagens" },
  message_group_not_found: { status: 404, message: "Grupo de trabalho nÃ£o encontrado" },
  message_group_not_deliverable: { status: 422, message: "Grupo sem JID vÃ¡lido para envio" },
  no_connected_whatsapp_connection: { status: 503, message: "Nenhuma conexÃ£o WhatsApp conectada" },
  delivery_failed: { status: 502, message: "Falha ao entregar a mensagem" },
  not_found: { status: 404, message: "Pedido nÃ£o encontrado" },
  internal_error: { status: 500, message: "Erro interno" },
} as const;

export type IntegrationErrorCode = keyof typeof INTEGRATION_ERRORS;

export function isIntegrationErrorCode(value: string): value is IntegrationErrorCode {
  return Object.prototype.hasOwnProperty.call(INTEGRATION_ERRORS, value);
}

export function integrationError(code: IntegrationErrorCode): IntegrationContractError {
  const entry = INTEGRATION_ERRORS[code];
  return { code, status: entry.status, message: entry.message };
}

/** Mapeia a exceÃ§Ã£o SQL (RAISE EXCEPTION '<code>') para o cÃ³digo do contrato. */
export function integrationErrorFromDatabase(message: string | null | undefined): IntegrationErrorCode {
  const raw = (message ?? "").trim();
  if (isIntegrationErrorCode(raw)) return raw;
  return "internal_error";
}

const UTF8 = new TextEncoder();
export const MAX_INTEGRATION_TEXT = 4096;
const MAX_NAME = 120;
const MAX_METADATA_BYTES = 4096;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function asTrimmedString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

/** Valida o corpo do pedido. NÃ£o resolve nada no banco. */
export function parseIntegrationSendBody(
  input: unknown,
  options: { textOptional?: boolean } = {},
): { ok: true; value: IntegrationSendBody } | { ok: false; error: IntegrationContractError } {
  const body = asRecord(input);
  if (!body) return { ok: false, error: integrationError("invalid_body") };

  const to = asRecord(body.to);
  if (!to) return { ok: false, error: integrationError("invalid_body") };

  const phone = asTrimmedString(to.phone, 20);
  const groupId = asTrimmedString(to.group_id, 64);
  const groupJid = asTrimmedString(to.group_jid, 64);
  const destinationCount = [phone, groupId, groupJid].filter(Boolean).length;
  if (destinationCount !== 1) {
    return { ok: false, error: integrationError("invalid_body") };
  }

  const rawText = typeof body.text === "string" ? body.text.trim() : "";
  if (rawText.length > MAX_INTEGRATION_TEXT) {
    return { ok: false, error: integrationError("payload_too_large") };
  }
  const text = rawText || (options.textOptional ? "" : null);
  if (text === null) return { ok: false, error: integrationError("invalid_body") };

  const channelRaw = typeof body.channel === "string" ? body.channel.trim().toLowerCase() : "whatsapp";
  if (channelRaw !== "whatsapp" && channelRaw !== "auto") {
    return { ok: false, error: integrationError("channel_not_implemented") };
  }

  const referenceRaw = asRecord(body.reference) ?? {};
  const reference: IntegrationReference = {};
  const referenceType = asTrimmedString(referenceRaw.type, 40);
  if (referenceType) reference.type = referenceType;
  const referenceId = asTrimmedString(referenceRaw.id, 100);
  if (referenceId) reference.id = referenceId;
  const referenceUrl = asTrimmedString(referenceRaw.url, 500);
  if (referenceUrl) {
    if (!referenceUrl.startsWith("https://")) return { ok: false, error: integrationError("invalid_body") };
    reference.url = referenceUrl;
  }

  const metadataRaw = asRecord(body.metadata) ?? {};
  const metadataJson = JSON.stringify(metadataRaw);
  if (UTF8.encode(metadataJson).length > MAX_METADATA_BYTES) {
    return { ok: false, error: integrationError("payload_too_large") };
  }

  const name = asTrimmedString(to.name, MAX_NAME);

  if (phone) {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) {
      return { ok: false, error: integrationError("invalid_recipient_phone") };
    }
    return {
      ok: true,
      value: {
        destination: { kind: "contact", phone, ...(name ? { name } : {}) },
        text,
        channel: channelRaw,
        reference,
        metadata: metadataRaw,
      },
    };
  }

  return {
    ok: true,
    value: {
      destination: groupId ? { kind: "group", groupId } : { kind: "group", groupJid: groupJid! },
      text,
      channel: channelRaw,
      reference,
      metadata: metadataRaw,
    },
  };
}

/**
 * Hash estÃ¡vel do pedido: detecta reuso da mesma Idempotency-Key com outro
 * conteÃºdo (409) sem nunca guardar o texto da mensagem em claro na comparaÃ§Ã£o.
 */
export async function hashIntegrationRequest(
  value: IntegrationSendBody,
  media: { url?: string; mimeType?: string } = {},
): Promise<string> {
  const canonical = JSON.stringify({
    destination: value.destination,
    text: value.text,
    channel: value.channel,
    reference: value.reference,
    metadata: value.metadata,
    media: { url: media.url ?? "", mimeType: media.mimeType ?? "" },
  });
  const digest = await crypto.subtle.digest("SHA-256", UTF8.encode(canonical));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());
}

const GROUP_JID = /^\d{10,25}@g\.us$/;

/**
 * Formato legado, ja publicado em `docs/integracoes/zapp-messaging-api.yaml` e
 * consumido pelo Lalamove: `{ number, text }`, onde `number` e telefone ou o JID
 * do grupo de trabalho. Mantido porque o cliente existe e nao pode quebrar.
 */
export function parseLegacySendBody(
  input: unknown,
  options: { textOptional?: boolean } = {},
): { ok: true; value: IntegrationSendBody } | { ok: false; error: IntegrationContractError } {
  const body = asRecord(input);
  if (!body) return { ok: false, error: integrationError("invalid_body") };

  const rawNumber = typeof body.number === "string" ? body.number.trim() : "";
  if (!rawNumber || (rawNumber.includes("@") && !GROUP_JID.test(rawNumber))) {
    return { ok: false, error: integrationError("invalid_recipient_phone") };
  }

  const rawText = typeof body.text === "string" ? body.text.trim() : "";
  if (rawText.length > MAX_INTEGRATION_TEXT) {
    return { ok: false, error: integrationError("payload_too_large") };
  }
  const text = rawText || (options.textOptional ? "" : null);
  if (text === null) return { ok: false, error: integrationError("invalid_body") };

  if (GROUP_JID.test(rawNumber)) {
    return {
      ok: true,
      value: {
        destination: { kind: "group", groupJid: rawNumber },
        text,
        channel: "whatsapp",
        reference: {},
        metadata: {},
      },
    };
  }

  const digits = rawNumber.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return { ok: false, error: integrationError("invalid_recipient_phone") };
  }
  const name = asTrimmedString(body.name, MAX_NAME);
  return {
    ok: true,
    value: {
      destination: { kind: "contact", phone: digits, ...(name ? { name } : {}) },
      text,
      channel: "whatsapp",
      reference: {},
      metadata: {},
    },
  };
}
