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
 * do WhatsApp `<digitos>[at]g.us` - a Evolution entrega no grupo sem conversao.
 *
 * Caminhos servidos (sufixo do path, o resto e do Supabase):
 *   POST /messages/send-text
 *   POST /messages/send-media
 *   GET  /messages/status
 *   GET  /health
 *
 * E332 - retorno de entrega, leitura e falha:
 *   - `POST /messages/send-*` grava o PEDIDO em `integration_message_log` (dono =
 *     consumidor da chave; sem texto, sem telefone) e, quando a chave pertence a um
 *     consumidor (`external_project_keys`, hash sha256), o mesmo `client_message_id`
 *     + consumidor devolve o aceite anterior (`idempotent: true`) sem reenviar.
 *   - `GET /messages/status?request_id=...&provider_message_id=...` consulta o estado
 *     pelo RPC `zapp_envio_status`: SEMPRE escopado ao consumidor da chave. Envio de
 *     outro consumidor e envio inexistente devolvem a MESMA resposta 404.
 *   - o estado vem de `messages.status` (o que o webhook da Evolution ja atualiza); o
 *     gatilho da migration 20270102040000 enfileira o aviso para o dono.
 *   - chave estatica antiga (ZAPP_INTEGRATION_API_KEY) continua enviando, mas nao
 *     tem identidade: o pedido fica de auditoria e a consulta responde 403.
 *
 * Autenticacao: Authorization Bearer da chave do consumidor ou da chave estatica,
 * comparadas em tempo constante. Sem o secret a edge responde 401 - nunca abre por
 * falta de configuracao.
 */

import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { parseOrReject, withContractHeaders } from "../_shared/contract-kit.ts";
import { getContractVersion } from "../_shared/contracts.ts";
import {
  IntegrationSendMediaV2Schema,
  IntegrationSendTextV2Schema,
} from "../_shared/request-contracts.ts";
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
  | "provider_rejected"
  | "forbidden"
  | "not_found"
  | "invalid_request";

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
  forbidden: "A credencial nao identifica um consumidor.",
  not_found: "Envio nao encontrado.",
  invalid_request: "Informe request_id ou provider_message_id.",
};

const MAX_BODY_BYTES = 12 * 1024 * 1024; // 12 MB: print de trajeto cabe
const MAX_TEXT = 4096;
const MAX_CAPTION = 1024;
const GROUP_JID = /^\d{10,25}@g\.us$/;

export interface ConnectionRow {
  id?: string | null;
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
  /** Chaves por consumidor (`external_project_keys`, hash sha256). Ausente = chave estatica antiga. */
  projectKeys?: ProjectKeyRow[];
  defaultInstance: string | null;
  instanceTokenOverride?: string | null;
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
 * direto, sem normalizar para digitos - normalizar destruiria o sufixo de grupo.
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
    {
      error: {
        code,
        message: ERROR_MESSAGES[code],
      },
    },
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
    "id, instance_id, status",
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
  const override = deps.instanceTokenOverride;
  const token = (override === null || override === undefined)
    ? await resolveInstanceToken(deps.client, instance)
    : override;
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

/** Linha de `external_project_keys` como a edge le. */
export interface ProjectKeyRow {
  project: string;
  api_key_hash: string;
}

export interface Consumidor {
  /** Slug do consumidor dono da chave; `null` = chave estatica antiga (sem identidade). */
  project: string | null;
}

/**
 * Identidade do consumidor pela chave enviada (Bearer). A chave e guardada em
 * sha256; a comparacao e em tempo constante. Nao reconhecida = `null`.
 */
/** Chave do consumidor conferida em sha256, em tempo constante. */
function mesmaChave(row: ProjectKeyRow, recebida: string): boolean {
  const enviada = createHash("sha256").update(recebida, "utf8").digest();
  const guardada = Buffer.from(row.api_key_hash.toLowerCase(), "hex");
  if (guardada.length !== enviada.length) return false;
  return timingSafeEqual(enviada, guardada);
}

export function identificarConsumidor(
  recebida: string,
  deps: EdgeDeps,
): Consumidor | null {
  if (deps.integrationKey && sameSecret(recebida, deps.integrationKey)) {
    // chave estatica de sempre: envia, mas nao tem identidade por consumidor
    return { project: null };
  }
  const achado = deps.projectKeys?.find((row) => mesmaChave(row, recebida));
  return achado ? { project: achado.project } : null;
}

/** Linhas de `external_project_keys` que a edge aceita (project + hash sha256 valido). */
export function chavesDeConsumidor(rows: unknown): ProjectKeyRow[] {
  if (!Array.isArray(rows)) return [];
  const saida: ProjectKeyRow[] = [];
  for (const r of rows as unknown[]) {
    if (r === null || typeof r !== "object") continue;
    const linha = r as Record<string, unknown>;
    const project = typeof linha.project === "string" ? linha.project.trim().toLowerCase() : "";
    const hash = typeof linha.api_key_hash === "string" ? linha.api_key_hash.trim() : "";
    if (/^[a-z0-9][a-z0-9_-]{1,39}$/.test(project) && /^[0-9a-f]{64}$/i.test(hash)) {
      saida.push({ project, api_key_hash: hash });
    }
  }
  return saida;
}

const REQUEST_ID_MAX = 200;
const PROVIDER_ID_MAX = 256;

/** `client_message_id` do corpo vira `request_id` do pedido; invalido = null. */
export function requestIdDe(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v || v.length > REQUEST_ID_MAX) return null;
  if (!/^[A-Za-z0-9._:@/+\-]+$/.test(v)) return null;
  return v;
}

type LogLinha = {
  message_id: string | null;
  provider_message_id: string | null;
  status: string;
  idempotent: boolean;
};

async function consultarEnvio(
  deps: EdgeDeps,
  project: string,
  requestId: string,
): Promise<LogLinha | null> {
  const { data, error } = await deps.client.rpc("zapp_envio_status", {
    p_project: project,
    p_request_ids: [requestId],
    p_limite: 1,
  });
  if (error) return null;
  const linhas = Array.isArray(data) ? data : (data ? [data] : []);
  const linha = linhas[0] as Record<string, unknown> | undefined;
  if (!linha) return null;
  return {
    message_id: typeof linha.provider_message_id === "string"
      ? linha.provider_message_id
      : null,
    provider_message_id: typeof linha.provider_message_id === "string"
      ? linha.provider_message_id
      : null,
    status: String(linha.status ?? "accepted"),
    idempotent: true,
  };
}

/**
 * Registra o pedido do consumidor em `integration_message_log`. Nunca lanca:
 * falha do registro nao desfaz a mensagem que ja saiu pelo provedor.
 */
async function registrarPedido(
  deps: EdgeDeps,
  consumidor: Consumidor,
  pedido: {
    request_id: string;
    destination_kind: DestinationKind;
    message_kind: "text" | "media";
    connection_ref: string;
    connection_id?: string | null;
    instance_id: string | null;
    provider_message_id: string | null;
  },
): Promise<void> {
  const c = deps.client as unknown as {
    from: (t: string) => {
      insert: (r: Record<string, unknown>) => {
        select: (c: string) => {
          maybeSingle: () => PromiseLike<{ data: unknown; error: { code?: string } | null }>;
        };
      };
      update: (r: Record<string, unknown>) => {
        eq: (column: string, value: string) => {
          eq: (column: string, value: string) => {
            select: (c: string) => {
              maybeSingle: () => PromiseLike<{ data: unknown; error: { code?: string } | null }>;
            };
          };
        };
      };
    };
  };
  try {
    const linha = {
      project: consumidor.project,
      request_id: pedido.request_id,
      destination_kind: pedido.destination_kind,
      message_kind: pedido.message_kind,
      connection_ref: pedido.connection_ref,
      connection_id: pedido.connection_id ?? null,
      instance_id: pedido.instance_id,
      provider_message_id: pedido.provider_message_id,
      status: "accepted",
    };
    const { error } = await c.from("integration_message_log").insert(linha).select("id").maybeSingle();
    // Corrida de retry (dois envios com o mesmo request_id): a primeira linha fica
    // com o estado; a segunda so completa o id do provedor se ele ainda faltar.
    if (error && error.code === "23505" && pedido.provider_message_id && consumidor.project) {
      await c.from("integration_message_log")
        .update({ provider_message_id: pedido.provider_message_id })
        .eq("project", consumidor.project ?? "")
        .eq("request_id", pedido.request_id)
        .select("id").maybeSingle();
    }
  } catch {
    // registro e auditoria/consulta: o envio ja aconteceu e a resposta nao muda
  }
}

async function handleSendText(
  req: Request,
  deps: EdgeDeps,
  consumidor: Consumidor,
): Promise<Response> {
  const body = await readJson(req);
  // v2 (`x-contract-version: 2`) recusa payload no envelope 422; a v1 segue com
  // os codigos nomeados que o cliente ja mapeia.
  if (getContractVersion(req) === 2) {
    const parsed = parseOrReject(req, body, IntegrationSendTextV2Schema);
    if (parsed.ok === false) return parsed.response;
  }
  if (!body) return fail("invalid_number", 400, req);

  const destination = parseDestination(body.number);
  if (!destination) return fail("invalid_number", 400, req);

  const text = typeof body.text === "string" ? body.text : "";
  if (!text.trim() || text.length > MAX_TEXT) {
    return fail("provider_rejected", 400, req);
  }

  const now = (deps.now ?? (() => new Date()))();
  if (isExpired(body.expires_at, now)) return fail("expired", 410, req);

  const requestId = requestIdDe(body.client_message_id);
  if (consumidor.project && requestId) {
    const anterior = await consultarEnvio(deps, consumidor.project, requestId);
    if (anterior) {
      return jsonResponse(
        {
          message_id: anterior.provider_message_id ?? anterior.message_id ?? "",
          status: "queued",
          idempotent: true,
        },
        202,
        req,
      );
    }
  }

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
  if (requestId) {
    await registrarPedido(deps, consumidor, {
      request_id: requestId,
      destination_kind: destination.kind,
      message_kind: "text",
      connection_ref: connection.instance_id,
      connection_id: connection.id ?? null,
      instance_id: connection.instance_id,
      provider_message_id: messageId ?? null,
    });
  }
  return jsonResponse(
    { message_id: messageId ?? "", status: "queued", idempotent: false },
    202,
    req,
  );
}

async function handleSendMedia(
  req: Request,
  deps: EdgeDeps,
  consumidor: Consumidor,
): Promise<Response> {
  const body = await readJson(req);
  if (getContractVersion(req) === 2) {
    const parsed = parseOrReject(req, body, IntegrationSendMediaV2Schema);
    if (parsed.ok === false) return parsed.response;
  }
  if (!body) return fail("media_invalid", 400, req);

  const destination = parseDestination(body.number);
  if (!destination) return fail("invalid_number", 400, req);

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

  const requestId = requestIdDe(body.client_message_id);
  if (consumidor.project && requestId) {
    const anterior = await consultarEnvio(deps, consumidor.project, requestId);
    if (anterior) {
      return jsonResponse(
        {
          message_id: anterior.provider_message_id ?? anterior.message_id ?? "",
          status: "queued",
          idempotent: true,
        },
        202,
        req,
      );
    }
  }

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
  if (requestId) {
    await registrarPedido(deps, consumidor, {
      request_id: requestId,
      destination_kind: destination.kind,
      message_kind: "media",
      connection_ref: connection.instance_id,
      connection_id: connection.id ?? null,
      instance_id: connection.instance_id,
      provider_message_id: messageId ?? null,
    });
  }
  return jsonResponse(
    { message_id: messageId ?? "", status: "queued", idempotent: false },
    202,
    req,
  );
}

export interface StatusLinha {
  request_id: string;
  provider_message_id: string | null;
  destination_kind: string;
  message_kind: string;
  enviado_em: string;
  status: string;
  entregue_em: string | null;
  lido_em: string | null;
  falhou_em: string | null;
  erro: string | null;
}

const MAX_IDS = 100;

function idsDaQuery(url: URL, nome: string): string[] {
  const todos = url.searchParams.getAll(nome)
    .flatMap((v) => v.split(","))
    .map((v) => v.trim())
    .filter((v) => v.length > 0 && v.length <= PROVIDER_ID_MAX);
  return [...new Set(todos)].slice(0, MAX_IDS);
}

/**
 * `GET /messages/status?request_id=&provider_message_id=` - estado dos envios
 * do consumidor autenticado. `project` nunca vem da query: sai da chave.
 * Sem identidade = 403; sem identificador = 400; do outro ou inexistente = 404.
 */
async function handleStatus(
  req: Request,
  deps: EdgeDeps,
  consumidor: Consumidor,
): Promise<Response> {
  if (!consumidor.project) return fail("forbidden", 403, req);

  const url = new URL(req.url);
  const requestIds = idsDaQuery(url, "request_id");
  const providerIds = idsDaQuery(url, "provider_message_id");
  if (requestIds.length === 0 && providerIds.length === 0) {
    return fail("invalid_request", 400, req);
  }

  const { data, error } = await deps.client.rpc("zapp_envio_status", {
    p_project: consumidor.project,
    p_request_ids: requestIds,
    p_provider_message_ids: providerIds,
    p_limite: MAX_IDS,
  });
  if (error) {
    return fail("provider_rejected", 503, req);
  }
  const linhas = (Array.isArray(data) ? data : (data ? [data] : [])) as StatusLinha[];
  if (linhas.length === 0) return fail("not_found", 404, req);
  return jsonResponse(
    { mensagens: linhas, consumidor: consumidor.project },
    200,
    req,
  );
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
  if (!received) return fail("unauthorized", 401, req);
  const consumidor = identificarConsumidor(received, deps);
  if (!consumidor) return fail("unauthorized", 401, req);

  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  const method = req.method.toUpperCase();

  if (path.endsWith("/health") && method === "GET") {
    return await handleHealth(req, deps);
  }
  if (path.endsWith("/messages/send-text") && method === "POST") {
    return await handleSendText(req, deps, consumidor);
  }
  if (path.endsWith("/messages/send-media") && method === "POST") {
    return await handleSendMedia(req, deps, consumidor);
  }
  if (path.endsWith("/messages/status") && method === "GET") {
    return await handleStatus(req, deps, consumidor);
  }

  return jsonResponse(
    { error: { code: "not_found", message: "Rota nao encontrada." } },
    404,
    req,
  );
}

async function carregarChavesDeConsumidor(client: EdgeClient): Promise<ProjectKeyRow[]> {
  try {
    const c = client as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (col: string, v: unknown) => PromiseLike<{ data: unknown; error: unknown }>;
        };
      };
    };
    const { data, error } = await c.from("external_project_keys")
      .select("project, api_key_hash")
      .eq("active", true);
    return error ? [] : chavesDeConsumidor(data);
  } catch {
    return [];
  }
}

export async function depsFromEnv(_req: Request): Promise<EdgeDeps> {
  const client = createClient(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false } },
  ) as unknown as EdgeClient;
  return {
    client,
    projectKeys: await carregarChavesDeConsumidor(client),
    fetcher: (url, init) => fetch(url, init),
    evolutionUrl: Deno.env.get("EVOLUTION_API_URL") ?? null,
    evolutionKey: Deno.env.get("EVOLUTION_API_KEY") ?? null,
    integrationKey: Deno.env.get("ZAPP_INTEGRATION_API_KEY") ?? null,
    defaultInstance: Deno.env.get("EVOLUTION_INSTANCE_NAME") ?? null,
  };
}

if (import.meta.main) {
  Deno.serve(async (req) => {
    const deps = await depsFromEnv(req);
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
    return withContractHeaders(
      req,
      await handleIntegrationMessagesRequest(req, deps),
    );
  });
}
