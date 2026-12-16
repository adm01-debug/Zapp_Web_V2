/**
 * integration-messages - API de mensageria do Zapp para sistemas internos da Promo.
 *
 * Contrato publicado: docs/integracoes/zapp-messaging-api.yaml (consumido pelo
 * Lalamove V2 em `_shared/channels/zapp.ts`). Antes desta edge existia somente o
 * lado cliente: o Lalamove chamava `{ZAPP_API_URL}/messages/send-text`, mas o
 * Zapp nao tinha destino e `public-api` responde 410 de proposito. Resultado:
 * nenhuma mensagem saia pelo caminho novo.
 *
 * Regra de negocio (dono, 14/12/2026): mensagens aos colaboradores da Promo
 * Brindes saem pelo Zapp, tanto para o contato individual quanto para grupo de
 * trabalho. Por isso `number` aceita telefone (E.164 sem `+`) OU o JID de grupo
 * do WhatsApp `<digitos>@g.us` - a Evolution entrega no grupo sem conversao.
 *
 * Caminhos servidos (sufixo do path, o resto e do Supabase):
 *   POST /messages/send-text
 *   POST /messages/send-media
 *   GET  /health
 *
 * Autenticacao: `Authorization: Bearer <ZAPP_INTEGRATION_API_KEY>`, comparado em
 * tempo constante. Sem o secret a edge responde 401 - nunca abre por falta de
 * configuracao.
 *
<<<<<<< HEAD
 * Sem ledger nesta entrega: `client_message_id` e validado e correlacionado nos
 * logs, mas a deduplicacao persistente exige tabela propria (DDL), que fica
 * para a proxima PR. Ate la, um retry do chamador pode duplicar a mensagem - o
 * Lalamove ja evita reenvio cego das ambiguidades.
=======
 * Idempotencia: o chamador manda `Idempotency-Key` (header) ou
 * `client_message_id`/`request_id` no corpo. A chave e guardada junto do
 * `message_id` do provedor por 10 minutos; retentativa com a mesma chave
 * devolve o MESMO `message_id` com `idempotent: true` e nao reenvia no
 * WhatsApp. O cache e em memoria do isolate (sem DDL) e cobre o retry do
 * chamador; a deduplicacao duravel em tabela e da camada de auditoria (#4017).
>>>>>>> 4a019b6f419 (fix(team-chat): arquivar grupo em vez de apagar (ZAPP-03))
 */

import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { evoFetch, extractMessageId } from "../_shared/evolution-send.ts";
import { resolveInstanceToken } from "../_shared/evolution-instance-token.ts";
import { handleCors, jsonResponse, requireEnv } from "../_shared/validation.ts";

/** Codigos estaveis do contrato - o cliente mapeia codigo -> acao. */
export type IntegrationErrorCode =
  | "invalid_number"
  | "instance_unavailable"
  | "unauthorized"
  | "media_invalid"
  | "expired"
  | "rate_limited"
  | "provider_rejected";

/** Texto fixo por codigo: nunca carrega corpo do provedor nem destinatario. */
export const ERROR_MESSAGES: Record<IntegrationErrorCode, string> = {
  invalid_number: "Numero invalido ou sem WhatsApp.",
  instance_unavailable:
    "A conexao do WhatsApp esta desconectada. Reconecte a instancia.",
  unauthorized: "Credencial da integracao ausente ou invalida.",
  media_invalid: "Midia invalida ou nao suportada.",
  expired: "A mensagem chegou depois do prazo de entrega.",
  rate_limited: "A conexao esta limitada no momento. Tente de novo.",
  provider_rejected: "O provedor recusou o envio da mensagem.",
};

const MAX_BODY_BYTES = 12 * 1024 * 1024; // 12 MB: print de trajeto cabe
const MAX_TEXT = 4096;
const MAX_CAPTION = 1024;
const GROUP_JID = /^\d{10,25}@g\.us$/;
<<<<<<< HEAD
=======
const MAX_IDEMPOTENCY_KEY = 200;
/** Janela de deduplicacao: retry do chamador vem em segundos/minutos. */
export const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;
const MAX_IDEMPOTENCY_ENTRIES = 2000;

/** Resposta ja produzida para uma chave de idempotencia. */
export interface IdempotentReply {
  status: number;
  body: Record<string, unknown>;
}

export interface IdempotencyStore {
  get: (key: string) => IdempotentReply | undefined;
  set: (key: string, reply: IdempotentReply) => void;
}

/**
 * Cache de idempotencia do isolate: `Map` com TTL e sem infra. Nao sobrevive a
 * troca de isolate; a deduplicacao duravel (tabela) e da #4017.
 */
export function createIdempotencyStore(
  now: () => number = () => Date.now(),
): IdempotencyStore {
  const entries = new Map<
    string,
    { expiresAt: number; reply: IdempotentReply }
  >();
  return {
    get(key) {
      const hit = entries.get(key);
      if (!hit) return undefined;
      if (hit.expiresAt <= now()) {
        entries.delete(key);
        return undefined;
      }
      return hit.reply;
    },
    set(key, reply) {
      const at = now();
      if (entries.size >= MAX_IDEMPOTENCY_ENTRIES) {
        for (const [k, v] of entries) {
          if (v.expiresAt <= at) entries.delete(k);
        }
        const oldest = entries.keys().next();
        if (!oldest.done) entries.delete(oldest.value);
      }
      entries.set(key, { expiresAt: at + IDEMPOTENCY_TTL_MS, reply });
    },
  };
}

/** Store do isolate: usado quando `deps.idempotencyStore` nao e injetado. */
const defaultIdempotencyStore = createIdempotencyStore();

/**
 * Chave de idempotencia: header `Idempotency-Key` (padrao de mercado) ou
 * `client_message_id`/`request_id` do corpo. Sem chave nao ha deduplicacao.
 */
export function idempotencyKey(
  req: Request,
  body: Record<string, unknown>,
): string | null {
  const header = req.headers.get("Idempotency-Key") ??
    req.headers.get("idempotency-key") ?? "";
  const fromBody = typeof body.client_message_id === "string"
    ? body.client_message_id
    : typeof body.request_id === "string"
    ? body.request_id
    : "";
  const raw = header.trim() || fromBody.trim();
  return raw ? raw.slice(0, MAX_IDEMPOTENCY_KEY) : null;
}

function replayIfSeen(
  store: IdempotencyStore,
  cacheKey: string,
  req: Request,
): Response | null {
  const seen = store.get(cacheKey);
  if (!seen) return null;
  console.log("[integration-messages] retentativa reconhecida: nao reenviado");
  return jsonResponse({ ...seen.body, idempotent: true }, seen.status, req);
}
>>>>>>> 4a019b6f419 (fix(team-chat): arquivar grupo em vez de apagar (ZAPP-03))

export interface ConnectionRow {
  instance_id: string | null;
  status: string | null;
}

/** Minimo do client Supabase que a edge usa (facilita o teste com stub). */
export interface EdgeClient {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => PromiseLike<
          { data: ConnectionRow | null; error: unknown }
        >;
        limit: (n: number) => {
          maybeSingle: () => PromiseLike<
            { data: ConnectionRow | null; error: unknown }
          >;
        };
      };
    };
  };
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
}

export interface EdgeDeps {
  client: EdgeClient;
  fetcher: (url: string, init: RequestInit) => Promise<Response>;
  evolutionUrl: string | null;
  evolutionKey: string | null;
  integrationKey: string | null;
  defaultInstance: string | null;
  instanceTokenOverride?: string | null;
<<<<<<< HEAD
=======
  idempotencyStore?: IdempotencyStore;
>>>>>>> 4a019b6f419 (fix(team-chat): arquivar grupo em vez de apagar (ZAPP-03))
  now?: () => Date;
}

/**
 * Comparacao em tempo constante: `===` vaza o tamanho do prefixo correto pelo
 * tempo de resposta quando a chave e chutada.
 */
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

function bearerFrom(req: Request): string {
  const header = req.headers.get("Authorization") ??
    req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : "";
}

export type DestinationKind = "contact" | "group";

/**
 * Aceita telefone (10-15 digitos, como a Evolution) ou JID de grupo do
 * WhatsApp. Grupo e o caso das mensagens para a equipe: o JID e entregue
 * direto, sem normalizar para digitos - normalizar destruiria o `@g.us`.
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

function fail(
  code: IntegrationErrorCode,
  status: number,
  req: Request,
): Response {
  return jsonResponse(
    { error: { code, message: ERROR_MESSAGES[code] } },
    status,
    req,
  );
}

/** Vencimento: o cliente manda `expires_at`; alerta vencido nao se entrega. */
export function isExpired(raw: unknown, now: Date): boolean {
  if (typeof raw !== "string" || !raw.trim()) return false;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.getTime() <= now.getTime();
}

/** Traduz status do provedor para o codigo do contrato (sem corpo cru). */
export function mapProviderStatus(status: number): IntegrationErrorCode {
  if (status === 404) return "invalid_number";
  if (status === 429) return "rate_limited";
  if (status === 408) return "rate_limited";
  if (status >= 500) return "instance_unavailable";
  return "provider_rejected";
}

async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

/** Conexao alvo: a pedida no corpo, senao a primeira conectada. */
async function resolveConnection(
  client: EdgeClient,
  requested: unknown,
): Promise<ConnectionRow | null> {
  const query = client.from("whatsapp_connections").select(
    "instance_id, status",
  );
  try {
    if (typeof requested === "string" && requested.trim()) {
      const { data } = await query.eq("instance_id", requested.trim())
        .maybeSingle();
      return data ?? null;
    }
    const { data } = await query.eq("status", "connected").limit(1)
      .maybeSingle();
    return data ?? null;
  } catch {
    return null;
  }
}

async function sendToProvider(
  deps: EdgeDeps,
  instance: string,
  path: string,
  payload: Record<string, unknown>,
): Promise<Response> {
<<<<<<< HEAD
  const override = deps.instanceTokenOverride;
  const token = (override === null || override === undefined)
    ? await resolveInstanceToken(deps.client, instance)
    : override;
=======
  // Sem override (undefined ou null) o token vem da conexao via RPC.
  const token = deps.instanceTokenOverride ??
    await resolveInstanceToken(deps.client, instance);
>>>>>>> 4a019b6f419 (fix(team-chat): arquivar grupo em vez de apagar (ZAPP-03))
  return await evoFetch(
    deps.evolutionUrl as string,
    deps.evolutionKey as string,
    `${path}/${instance}`,
    payload,
    deps.fetcher,
    "POST",
    undefined,
    token ?? undefined,
  );
}

async function readMessageId(response: Response): Promise<string | undefined> {
  const raw = await response.text().catch(() => "");
  if (!raw) return undefined;
  try {
    return extractMessageId(JSON.parse(raw));
  } catch {
    return undefined;
  }
}

async function handleSendText(req: Request, deps: EdgeDeps): Promise<Response> {
  const body = await readJson(req);
  if (!body) return fail("invalid_number", 400, req);

  const destination = parseDestination(body.number);
  if (!destination) return fail("invalid_number", 400, req);

<<<<<<< HEAD
=======
  const store = deps.idempotencyStore ?? defaultIdempotencyStore;
  const cacheKey = idempotencyKey(req, body);
  const cacheSlot = cacheKey ? `send-text:${cacheKey}` : null;
  if (cacheSlot) {
    const replay = replayIfSeen(store, cacheSlot, req);
    if (replay) return replay;
  }

>>>>>>> 4a019b6f419 (fix(team-chat): arquivar grupo em vez de apagar (ZAPP-03))
  const text = typeof body.text === "string" ? body.text : "";
  if (!text.trim() || text.length > MAX_TEXT) {
    return fail("provider_rejected", 400, req);
  }

  const now = (deps.now ?? (() => new Date()))();
  if (isExpired(body.expires_at, now)) return fail("expired", 410, req);

  const connection = await resolveConnection(deps.client, body.instance);
  if (!connection?.instance_id || connection.status !== "connected") {
    return fail("instance_unavailable", 503, req);
  }

  const response = await sendToProvider(
    deps,
    connection.instance_id,
    "/message/sendText",
    {
      number: destination.to,
      text,
    },
  );
  if (!response.ok) {
    return fail(
      mapProviderStatus(response.status),
      response.status === 404 ? 404 : 502,
      req,
    );
  }

  const messageId = await readMessageId(response);
  console.log(
    `[integration-messages] send-text ${destination.kind} cid=${
      String(body.client_message_id ?? "-")
    } id=${messageId ?? "-"}`,
  );
<<<<<<< HEAD
  return jsonResponse(
    { message_id: messageId ?? "", status: "queued", idempotent: false },
    202,
    req,
  );
=======
  const reply = { message_id: messageId ?? "", status: "queued" };
  if (cacheSlot) store.set(cacheSlot, { status: 202, body: reply });
  return jsonResponse({ ...reply, idempotent: false }, 202, req);
>>>>>>> 4a019b6f419 (fix(team-chat): arquivar grupo em vez de apagar (ZAPP-03))
}

async function handleSendMedia(
  req: Request,
  deps: EdgeDeps,
): Promise<Response> {
  const body = await readJson(req);
  if (!body) return fail("media_invalid", 400, req);

  const destination = parseDestination(body.number);
  if (!destination) return fail("invalid_number", 400, req);

<<<<<<< HEAD
=======
  const store = deps.idempotencyStore ?? defaultIdempotencyStore;
  const cacheKey = idempotencyKey(req, body);
  const cacheSlot = cacheKey ? `send-media:${cacheKey}` : null;
  if (cacheSlot) {
    const replay = replayIfSeen(store, cacheSlot, req);
    if (replay) return replay;
  }

>>>>>>> 4a019b6f419 (fix(team-chat): arquivar grupo em vez de apagar (ZAPP-03))
  const media = typeof body.media === "string" ? body.media : "";
  const mimetype = typeof body.mimetype === "string" ? body.mimetype : "";
  if (!media || !mimetype.startsWith("image/")) {
    return fail("media_invalid", 422, req);
  }

  const caption = typeof body.caption === "string"
    ? body.caption.slice(0, MAX_CAPTION)
    : undefined;

  const now = (deps.now ?? (() => new Date()))();
  if (isExpired(body.expires_at, now)) return fail("expired", 410, req);

  const connection = await resolveConnection(deps.client, body.instance);
  if (!connection?.instance_id || connection.status !== "connected") {
    return fail("instance_unavailable", 503, req);
  }

  const response = await sendToProvider(
    deps,
    connection.instance_id,
    "/message/sendMedia",
    {
      number: destination.to,
      mediatype: "image",
      mimetype,
      media,
      ...(caption ? { caption } : {}),
    },
  );
  if (!response.ok) {
    return fail(
      mapProviderStatus(response.status),
      response.status === 404 ? 404 : 502,
      req,
    );
  }

  const messageId = await readMessageId(response);
  console.log(
    `[integration-messages] send-media ${destination.kind} cid=${
      String(body.client_message_id ?? "-")
    } id=${messageId ?? "-"}`,
  );
<<<<<<< HEAD
  return jsonResponse(
    { message_id: messageId ?? "", status: "queued", idempotent: false },
    202,
    req,
  );
=======
  const reply = { message_id: messageId ?? "", status: "queued" };
  if (cacheSlot) store.set(cacheSlot, { status: 202, body: reply });
  return jsonResponse({ ...reply, idempotent: false }, 202, req);
>>>>>>> 4a019b6f419 (fix(team-chat): arquivar grupo em vez de apagar (ZAPP-03))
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
    { connection: state, pending: 0, provider: "evolution" },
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

  const received = bearerFrom(req);
  if (
    !deps.integrationKey || !received ||
    !sameSecret(received, deps.integrationKey)
  ) {
    return fail("unauthorized", 401, req);
  }

  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  const method = req.method.toUpperCase();

  if (path.endsWith("/health") && method === "GET") {
    return await handleHealth(req, deps);
  }
  if (path.endsWith("/messages/send-text") && method === "POST") {
    return await handleSendText(req, deps);
  }
  if (path.endsWith("/messages/send-media") && method === "POST") {
    return await handleSendMedia(req, deps);
  }

  return jsonResponse(
    { error: { code: "not_found", message: "Rota nao encontrada." } },
    404,
    req,
  );
}

export function depsFromEnv(_req: Request): EdgeDeps {
  const client = createClient(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false } },
  ) as unknown as EdgeClient;
  return {
    client,
    fetcher: (url, init) => fetch(url, init),
    evolutionUrl: Deno.env.get("EVOLUTION_API_URL") ?? null,
    evolutionKey: Deno.env.get("EVOLUTION_API_KEY") ?? null,
    integrationKey: Deno.env.get("ZAPP_INTEGRATION_API_KEY") ?? null,
    defaultInstance: Deno.env.get("EVOLUTION_INSTANCE_NAME") ?? null,
  };
}

if (import.meta.main) {
  Deno.serve(async (req) => {
    const deps = depsFromEnv(req);
    if (!deps.evolutionUrl || !deps.evolutionKey) {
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
