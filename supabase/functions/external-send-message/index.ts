/**
 * external-send-message — canal oficial de mensagens para os sistemas do
 * ecossistema Promo (Promo_Gifts_V4, Promo_Champions_V2.1 e automacoes).
 *
 * Por que existe: o Bitrix24 era o transporte de mensagem entre os sistemas
 * Promo e essa ponte esta morta (nenhum endpoint ativo, nenhum evento
 * entregue). O WhatsApp do Zapp Web e o canal que a empresa usa de fato, tanto
 * para pessoa quanto para grupo de trabalho. Esta edge expoe esse canal aos
 * outros repos sem duplicar o encanamento Evolution/Vault.
 *
 * Contrato:
 *   POST /functions/v1/external-send-message
 *   header  x-cron-secret: <EXTERNAL_SEND_SECRET | CRON_SECRET>
 *        ou Authorization: Bearer <service_role>
 *   body    { action?: "send"|"upsert_collaborator"|"upsert_group"|"list", ... }
 *
 * Regras de seguranca:
 *   - autorizacao acontece ANTES de parsear o body e ANTES do cliente
 *     service-role (mesmo gate do send-scheduled-report);
 *   - sem segredo configurado a edge falha fechada (503), nunca "aberta";
 *   - o token da instancia vem do Vault (resolveInstanceToken) e o envio usa o
 *     kernel `send()` — sem token a rota falha fechada em
 *     `missing_instance_token`, nunca cai na key global;
 *   - o log guarda e-mail/chave de grupo, nunca o telefone.
 *
 * Idempotencia: `request_id` + destinatario formam a chave do claim em
 * `external_message_log`. Repetir a mesma chamada (retry de webhook) devolve
 * `duplicate` em vez de mandar a mensagem duas vezes.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import {
  errorResponse,
  handleCors,
  internalErrorResponse,
  jsonResponse,
  requireEnv,
} from "../_shared/validation.ts";
import { timingSafeStringEqual } from "../_shared/cron-secret-auth.ts";
import { resolveInstanceToken } from "../_shared/evolution-instance-token.ts";
import { evoFetch, extractMessageId } from "../_shared/evolution-send.ts";
import { newCorrelationId, normalizePhone } from "../_shared/messaging/index.ts";

/**
 * Slug do sistema consumidor. A autoridade e a tabela `public.external_projects`
 * (donos do dado: o proprio Zapp). Cadastrar um sistema novo e um INSERT, nao
 * uma migration de CHECK nem um deploy desta edge.
 */
export type Project = string;

// Um lote pode chamar varios handlers; o catalogo muda raramente.
const CATALOG_TTL_MS = 60_000;
let catalogoCache: { expiraEm: number; slugs: ReadonlySet<string> } | null = null;

/** Slugs ativos do cadastro. Leitura ilegivel devolve conjunto vazio (fail closed). */
export async function loadProjectCatalog(
  supabase: SupabaseClient,
  now = Date.now(),
): Promise<ReadonlySet<string>> {
  if (catalogoCache !== null && catalogoCache.expiraEm > now) return catalogoCache.slugs;
  const { data, error } = await supabase.from("external_projects").select("slug").eq("ativo", true);
  if (error !== null || data === null) {
    console.error(
      "[external-send-message] catalogo de projetos ilegivel:",
      error?.message ?? "sem dados",
    );
    return new Set<string>();
  }
  const slugs = new Set(
    data.map((r) => asString(r.slug, 40)).filter((s): s is string => s !== null),
  );
  catalogoCache = { expiraEm: now + CATALOG_TTL_MS, slugs };
  return slugs;
}

const AUDIENCES = ["collaborator", "group"] as const;
type Audience = (typeof AUDIENCES)[number];

/** Teto por chamada: acima disso o chamador deve paginar. */
export const MAX_RECIPIENTS = 50;

/**
 * 55 + DDD + numero (10 ou 11 digitos locais) = 12 ou 13 digitos.
 *
 * So digitos: `normalizePhone` devolve o texto sanitizado quando nao encontra
 * digito nenhum (ex.: "nao-e-telefone" tem 15 caracteres), e comprimento sozinho
 * deixaria esse texto passar como numero.
 */
export function isDeliverableNumber(value: string): boolean {
  return /^[0-9]{12,15}$/.test(value);
}

export interface RecipientInput {
  email?: string;
  phone?: string;
}

export interface SendPayload {
  action?: "send" | "sync_collaborators" | "upsert_group" | "list";
  /** Espelho do DP (evento colaborador.*): action `sync_collaborators`. */
  collaborators?: MirrorInput[];
  project?: string;
  audience?: string;
  text?: string;
  media?: { url?: string; mimetype?: string; fileName?: string };
  recipients?: RecipientInput[];
  /** Apelido registrado em `external_groups` ou o nome exato do grupo no Zapp. */
  group_keys?: string[];
  /** JID `...@g.us` do Zapp (`whatsapp_groups.group_id`), para uso direto. */
  group_jids?: string[];
  request_id?: string;
  metadata?: Record<string, unknown>;
}

export type AuthzResult = { ok: true } | { ok: false; status: number; message: string };

/**
 * Gate unico de entrada. Para outro sistema, o unico segredo e
 * `EXTERNAL_SEND_SECRET`: `CRON_SECRET` e a `service_role` sao credenciais
 * internas do Zapp e nao devem virar credencial distribuida. Segredos curtos
 * sao ignorados de proposito: um segredo vazio/trivial transformaria a edge num
 * relay aberto de WhatsApp.
 */
export function authorize(req: Request, secrets: string[] = [
  Deno.env.get("EXTERNAL_SEND_SECRET") ?? "",
]): AuthzResult {
  const usable = secrets.filter((s) => s.length >= 16);
  if (usable.length === 0) {
    return { ok: false, status: 503, message: "canal nao configurado: EXTERNAL_SEND_SECRET ausente" };
  }
  const provided = req.headers.get("x-cron-secret") ?? "";
  if (provided.length > 0 && usable.some((s) => timingSafeStringEqual(provided, s))) {
    return { ok: true };
  }
  return { ok: false, status: 401, message: "nao autorizado" };
}

function asString(value: unknown, maxLength = 4000): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) return null;
  return trimmed;
}

export function parseProject(value: unknown, catalog: ReadonlySet<string>): Project | null {
  const raw = asString(value, 40);
  return raw !== null && catalog.has(raw) ? raw : null;
}

/** Resolve o projeto do payload contra o cadastro; 503 quando o catalogo nao abre. */
async function projetoDoPayload(
  payload: SendPayload,
  supabase: SupabaseClient,
  req: Request,
): Promise<{ project: Project } | { response: Response }> {
  const catalogo = await loadProjectCatalog(supabase);
  if (catalogo.size === 0) {
    return { response: errorResponse("catalogo de projetos indisponivel", 503, req) };
  }
  const project = parseProject(payload.project, catalogo);
  if (project === null) return { response: errorResponse("project invalido", 400, req) };
  return { project };
}

export function parseAudience(value: unknown): Audience | null {
  const raw = asString(value, 40);
  return raw !== null && (AUDIENCES as readonly string[]).includes(raw) ? (raw as Audience) : null;
}

/** JID de grupo (`...@g.us`) ou numero em E.164 sem mascara. */
export function destinationFor(raw: string): string | null {
  const value = raw.trim();
  if (value.endsWith("@g.us")) return value;
  if (value.endsWith("@s.whatsapp.net")) {
    const digits = value.split("@")[0].replace(/\D/g, "");
    return isDeliverableNumber(digits) ? value : null;
  }
  const normalized = normalizePhone(value);
  if (normalized === null) return null;
  return isDeliverableNumber(normalized) ? normalized : null;
}

/** Tipos que este canal envia. Espelha o que a porta dos sistemas aceita. */
export type OutboundKind = "text" | "image" | "video" | "audio" | "document";

function kindForMedia(media: NonNullable<SendPayload["media"]>): OutboundKind {
  const stated = asString(media.mimetype, 120)?.toLowerCase() ?? "";
  if (stated.startsWith("image/")) return "image";
  if (stated.startsWith("video/")) return "video";
  if (stated.startsWith("audio/")) return "audio";
  return "document";
}

interface RecipientRow {
  ref: string;
  destination: string;
  instanceId: string | null;
  /** Conexao do Zapp dona do destino; sem ela nao existe conversa para espelhar. */
  connectionId?: string | null;
}

/**
 * Resolve a instancia do projeto. Ordem: instancia da propria linha (override),
 * rota explicita em `external_channel_routing`, instancia padrao do ambiente.
 * Sem nenhuma das tres a edge falha fechada — mandar pela instancia errada
 * entregaria mensagem da empresa por um numero que o colaborador nao reconhece.
 */
export function resolveInstance(
  rowInstance: string | null,
  routedInstance: string | null,
  defaultInstance: string | null,
): string | null {
  for (const candidate of [rowInstance, routedInstance, defaultInstance]) {
    if (candidate !== null && candidate.trim().length > 0) return candidate.trim();
  }
  return null;
}

// So sobe servidor quando executada pela plataforma: os testes importam este
// modulo e um `Deno.serve` no topo abriria porta inexistente na CI.
if (import.meta.main) Deno.serve(handleRequest);

async function handleRequest(req: Request): Promise<Response> {
  const preflight = handleCors(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return errorResponse("metodo nao permitido", 405, req);

  const authz = authorize(req);
  if (!authz.ok) return errorResponse(authz.message, authz.status, req);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return errorResponse("JSON invalido", 400, req);
  }
  if (typeof raw !== "object" || raw === null) return errorResponse("payload invalido", 400, req);

  let supabaseUrl: string;
  let serviceKey: string;
  let evolutionUrl: string;
  let evolutionKey: string;
  try {
    supabaseUrl = requireEnv("SUPABASE_URL");
    serviceKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
    evolutionUrl = requireEnv("EVOLUTION_API_URL");
    evolutionKey = requireEnv("EVOLUTION_API_KEY");
  } catch {
    return errorResponse("canal nao configurado: variavel de ambiente ausente", 503, req);
  }

  // Tabelas externas ao schema tipado do app: sem generic o Postgrest tipa
  // `.from()` como never e nenhuma coluna existe.
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const payload = raw as SendPayload;

  try {
    const action = asString(payload.action, 40) ?? "send";
    if (action === "sync_collaborators") return await syncCollaborators(payload, supabase, req);
    if (action === "upsert_group") return await upsertGroup(payload, supabase, req);
    if (action === "list") return await listIdentities(payload, supabase, req);
    if (action !== "send") return errorResponse(`action desconhecida: ${action}`, 400, req);
    return await handleSend(payload, {
      supabase,
      evolutionUrl,
      evolutionKey,
      req,
    });
  } catch (err) {
    console.error("[external-send-message] falha nao tratada:", err instanceof Error ? err.message : String(err));
    return internalErrorResponse(err, req);
  }
}

interface SendCtx {
  supabase: SupabaseClient;
  evolutionUrl: string;
  evolutionKey: string;
  req: Request;
}

/** JIDs crus aceitos no payload: so `@g.us`, o resto e descartado. */
export function jidsFromPayload(payload: SendPayload): string[] {
  return (Array.isArray(payload.group_jids) ? payload.group_jids : [])
    .map((j) => asString(j, 120))
    .filter((j): j is string => j !== null && j.endsWith("@g.us"));
}

/** `whatsapp_connections.id -> instance_id`, pulando linha sem instancia. */
export function instanceByConnectionFor(
  connections: Array<{ id?: unknown; instance_id?: unknown }>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const conn of connections) {
    const id = asString(conn.id, 60);
    const instanceId = asString(conn.instance_id, 120);
    if (id !== null && instanceId !== null) map.set(id, instanceId);
  }
  return map;
}

/**
 * Instancia padrao: a conexao marcada `is_default` no Zapp manda, e a env so
 * serve de reserva. Ler o banco evita divergir do que o painel mostra.
 */
async function defaultInstanceFor(supabase: SupabaseClient): Promise<string | null> {
  const { data, error } = await supabase
    .from("whatsapp_connections")
    .select("instance_id")
    .eq("is_default", true)
    .limit(1)
    .maybeSingle();
  if (error) console.error("[external-send-message] conexao padrao ilegivel:", error.message);
  return asString(data?.instance_id, 120);
}

export interface TransportResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

/**
 * Caminho unico de envio. Usa `evoFetch` — o mesmo tradutor v2->GO e a mesma
 * regra de token de conexao que a porta dos sistemas usa na edge
 * `integration-messages` (#4018, que consolidou a #4014). Nao existe chamada
 * propria a Evolution aqui: mudanca de transporte se faz nos dois de uma vez.
 */
export async function sendThroughTransport(input: {
  kind: OutboundKind;
  to: string;
  instanceId: string;
  text?: string;
  mediaUrl?: string;
  mimetype?: string | null;
  fileName?: string | null;
  evolutionUrl: string;
  evolutionKey: string;
  instanceToken?: string;
  fetcher?: (url: string, options: RequestInit) => Promise<Response>;
}): Promise<TransportResult> {
  const path = input.kind === "text" ? "/message/sendText" : "/message/sendMedia";
  const body: Record<string, unknown> = input.kind === "text"
    ? { number: input.to, text: input.text ?? "" }
    : {
      number: input.to,
      mediatype: input.kind,
      media: input.mediaUrl ?? "",
      ...(input.mimetype ? { mimetype: input.mimetype } : {}),
      ...(input.text ? { caption: input.text } : {}),
      ...(input.fileName ? { fileName: input.fileName } : {}),
    };
  const response = await evoFetch(
    input.evolutionUrl,
    input.evolutionKey,
    `${path}/${input.instanceId}`,
    body,
    input.fetcher ?? ((u, o) => fetch(u, o)),
    "POST",
    undefined,
    input.instanceToken,
  );
  const raw = await response.text().catch(() => "");
  if (!response.ok) return { ok: false, error: `provider_${response.status}` };
  let parsed: unknown;
  try {
    parsed = raw.length > 0 ? JSON.parse(raw) : undefined;
  } catch {
    parsed = undefined;
  }
  return { ok: true, messageId: extractMessageId(parsed) };
}

async function handleSend(payload: SendPayload, ctx: SendCtx): Promise<Response> {
  const { supabase, req } = ctx;
  const alvo = await projetoDoPayload(payload, supabase, req);
  if ("response" in alvo) return alvo.response;
  const project = alvo.project;

  const audience = parseAudience(payload.audience) ?? "collaborator";
  const text = asString(payload.text, 4096);
  const mediaUrl = asString(payload.media?.url, 2048);
  if (text === null && mediaUrl === null) return errorResponse("text ou media.url obrigatorio", 400, req);

  const requestId = asString(payload.request_id, 120) ?? newCorrelationId();
  const instanceDefault = await defaultInstanceFor(supabase)
    ?? asString(Deno.env.get("EVOLUTION_INSTANCE_NAME"), 120);

  const routed = await routedInstanceFor(supabase, project, audience);
  const defaultInstance = resolveInstance(null, routed, instanceDefault);

  const targets = audience === "group"
    ? await resolveGroups(supabase, project, payload)
    : await resolveCollaborators(supabase, payload);

  if (targets.length === 0) return errorResponse("nenhum destinatario resolvido", 400, req);
  if (targets.length > MAX_RECIPIENTS) {
    return errorResponse(`no maximo ${MAX_RECIPIENTS} destinatarios por chamada`, 400, req);
  }

  const kind: OutboundKind = mediaUrl === null ? "text" : kindForMedia(payload.media ?? {});

  const results: Array<Record<string, unknown>> = [];
  let delivered = 0;

  for (const target of targets) {
    const instanceId = resolveInstance(target.instanceId, null, defaultInstance);
    if (instanceId === null) {
      results.push({ ref: target.ref, status: "failed", error_code: "instance_unavailable" });
      await recordAttempt(supabase, {
        request_id: requestId, project, audience, recipient_ref: target.ref,
        instance_id: null, status: "failed", error_code: "instance_unavailable",
        metadata: payload.metadata ?? null,
      });
      continue;
    }

    const claim = await claimAttempt(supabase, {
      request_id: requestId, project, audience, recipient_ref: target.ref,
      instance_id: instanceId,
      metadata: payload.metadata ?? null,
    });
    if (!claim) {
      results.push({ ref: target.ref, status: "duplicate" });
      continue;
    }

    let result: TransportResult;
    try {
      const instanceToken = await resolveInstanceToken(supabase, instanceId);
      result = await sendThroughTransport({
        kind,
        to: target.destination,
        instanceId,
        ...(text !== null ? { text } : {}),
        ...(mediaUrl !== null ? { mediaUrl } : {}),
        mimetype: asString(payload.media?.mimetype, 120),
        fileName: asString(payload.media?.fileName, 255),
        evolutionUrl: ctx.evolutionUrl,
        evolutionKey: ctx.evolutionKey,
        instanceToken: instanceToken ?? undefined,
      });
    } catch (err) {
      const code = err instanceof Error && "code" in err ? String((err as { code: unknown }).code) : "send_failed";
      results.push({ ref: target.ref, status: "failed", error_code: code });
      await completeAttempt(supabase, claim, { status: "failed", error_code: code });
      continue;
    }

    if (result.ok) {
      delivered += 1;
      results.push({ ref: target.ref, status: "sent", message_id: result.messageId ?? null });
      await completeAttempt(supabase, claim, { status: "sent", provider_message_id: result.messageId ?? null });
      await mirrorToInbox(supabase, {
        audience,
        connectionId: target.connectionId ?? null,
        destination: target.destination,
        kind,
        text,
        mediaUrl,
        messageId: result.messageId ?? null,
      });
    } else {
      const code = result.error ?? "provider_rejected";
      results.push({ ref: target.ref, status: "failed", error_code: code });
      await completeAttempt(supabase, claim, { status: "failed", error_code: code });
    }
  }

  const failed = results.filter((r) => r.status === "failed").length;
  const duplicate = results.filter((r) => r.status === "duplicate").length;

  return jsonResponse({
    ok: failed === 0,
    request_id: requestId,
    project,
    audience,
    instance_id: defaultInstance,
    delivered,
    failed,
    duplicate,
    results,
  }, 200, req);
}

interface MirrorCtx {
  audience: Audience;
  connectionId: string | null;
  destination: string;
  kind: OutboundKind;
  text: string | null;
  mediaUrl: string | null;
  messageId: string | null;
}

/**
 * Espelha a mensagem na conversa (`messages`) para aparecer na inbox do Zapp.
 * So espelha destinatario que o Zapp conhece: sem vinculo nao ha conversa para
 * exibir, e inventar contato aqui poluiria o CRM. A mensagem ja saiu -- falha
 * aqui e log, nunca desfaz o envio.
 */
async function mirrorToInbox(supabase: SupabaseClient, m: MirrorCtx): Promise<void> {
  if (m.connectionId === null) {
    console.warn("[external-send-message] conexao fora do catalogo: historico nao espelhado", { ref: m.destination });
    return;
  }

  const base: Record<string, unknown> = {
    whatsapp_connection_id: m.connectionId,
    content: m.text ?? "",
    message_type: m.kind === "text" ? "text" : m.kind,
    sender: "agent",
    status: "sent",
    is_read: true,
    ...(m.messageId !== null ? { external_id: m.messageId } : {}),
    ...(m.mediaUrl !== null ? { media_url: m.mediaUrl } : {}),
  };

  let row: Record<string, unknown>;
  if (m.audience === "group") {
    const { data } = await supabase
      .from("whatsapp_groups")
      .select("id")
      .eq("group_id", m.destination)
      .maybeSingle();
    const groupId = typeof data?.id === "string" ? data.id : null;
    if (groupId === null) {
      console.warn("[external-send-message] grupo fora do catalogo: historico nao espelhado", { ref: m.destination });
      return;
    }
    row = { ...base, whatsapp_group_id: groupId };
  } else {
    const contactId = await resolveContactId(supabase, m.destination);
    if (contactId === null) {
      console.warn("[external-send-message] contato fora do catalogo: historico nao espelhado", { ref: m.destination });
      return;
    }
    row = { ...base, contact_id: contactId };
  }

  const { error } = await supabase.from("messages").insert(row);
  if (error) console.error("[external-send-message] historico nao gravado:", error.message);
}

async function resolveContactId(supabase: SupabaseClient, destination: string): Promise<string | null> {
  for (const column of ["phone", "phone_search_digits"]) {
    const { data } = await supabase
      .from("contacts")
      .select("id")
      .eq(column, destination)
      .limit(1)
      .maybeSingle();
    if (typeof data?.id === "string") return data.id;
  }
  return null;
}

async function routedInstanceFor(
  supabase: SupabaseClient,
  project: Project,
  audience: Audience,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("external_channel_routing")
    .select("instance_id")
    .eq("project", project)
    .eq("audience", audience)
    .eq("enabled", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("[external-send-message] rota de instancia ilegivel:", error.message);
    return null;
  }
  return typeof data?.instance_id === "string" ? data.instance_id : null;
}

async function resolveCollaborators(
  supabase: SupabaseClient,
  payload: SendPayload,
): Promise<RecipientRow[]> {
  const inputs = Array.isArray(payload.recipients) ? payload.recipients : [];
  const out: RecipientRow[] = [];
  const emails: string[] = [];

  for (const input of inputs) {
    const phone = asString(input?.phone, 40);
    if (phone !== null) {
      const destination = destinationFor(phone);
      if (destination !== null) out.push({ ref: phone, destination, instanceId: null });
      continue;
    }
    const email = asString(input?.email, 254)?.toLowerCase() ?? null;
    if (email !== null) emails.push(email);
  }

  if (emails.length > 0) {
    const { data, error } = await supabase
      .from("external_collaborators")
      .select("email,wa_jid,phone_e164,instance_id,whatsapp_connection_id")
      .eq("active", true)
      .in("email", emails);
    if (error) console.error("[external-send-message] colaboradores ilegiveis:", error.message);
    for (const email of emails) {
      const row = (data ?? []).find((r) => String(r.email).toLowerCase() === email);
      const raw = asString(row?.wa_jid, 120) ?? asString(row?.phone_e164, 40);
      const destination = raw === null ? null : destinationFor(raw);
      if (destination === null) continue;
      out.push({
        ref: email,
        destination,
        instanceId: asString(row?.instance_id, 120),
        connectionId: asString(row?.whatsapp_connection_id, 60),
      });
    }
  }

  return out;
}

async function resolveGroups(
  supabase: SupabaseClient,
  project: Project,
  payload: SendPayload,
): Promise<RecipientRow[]> {
  const keys = (Array.isArray(payload.group_keys) ? payload.group_keys : [])
    .map((k) => asString(k, 80))
    .filter((k): k is string => k !== null);
  const jids = jidsFromPayload(payload);
  if (keys.length === 0 && jids.length === 0) return [];

  const out: RecipientRow[] = jids.map((jid) => ({ ref: jid, destination: jid, instanceId: null }));
  if (keys.length === 0) return out;

  const { data, error } = await supabase
    .from("external_groups")
    .select("group_key,wa_jid,instance_id,whatsapp_connection_id")
    .eq("project", project)
    .eq("active", true)
    .in("group_key", keys);
  if (error) console.error("[external-send-message] grupos ilegiveis:", error.message);

  const resolved = new Set<string>();
  const rowByKey = new Map<string, NonNullable<typeof data>[number]>();
  for (const r of data ?? []) {
    const registro = asString(r.group_key, 80);
    if (registro !== null && !rowByKey.has(registro)) rowByKey.set(registro, r);
  }
  for (const key of keys) {
    const row = rowByKey.get(key);
    const jid = asString(row?.wa_jid, 120);
    if (jid === null || !jid.endsWith("@g.us")) continue;
    out.push({
      ref: key,
      destination: jid,
      instanceId: asString(row?.instance_id, 120),
      connectionId: asString(row?.whatsapp_connection_id, 60),
    });
    resolved.add(key);
  }

  // Grupo de trabalho ja vive em `whatsapp_groups` (dono do dado: Zapp). Nao
  // criar segundo cadastro: chave ausente em `external_groups` e procurada pelo
  // nome exato do grupo e herda a conexao do proprio grupo.
  const missing = keys.filter((k) => !resolved.has(k));
  if (missing.length === 0) return out;

  const { data: groups, error: groupsError } = await supabase
    .from("whatsapp_groups")
    .select("name,group_id,whatsapp_connection_id")
    .in("name", missing);
  if (groupsError) console.error("[external-send-message] whatsapp_groups ilegiveis:", groupsError.message);

  const rows = (groups ?? []).filter((g) => asString(g.group_id, 120)?.endsWith("@g.us"));
  const connectionIds = [...new Set(rows.map((g) => asString(g.whatsapp_connection_id, 60)).filter((v): v is string => v !== null))];
  const instanceByConnection = new Map<string, string>();
  if (connectionIds.length > 0) {
    const { data: conns } = await supabase
      .from("whatsapp_connections")
      .select("id,instance_id")
      .in("id", connectionIds);
    instanceByConnectionFor(conns ?? []).forEach((v, k) => instanceByConnection.set(k, v));
  }

  const rowByName = new Map<string, (typeof rows)[number]>();
  for (const g of rows) {
    const nome = asString(g.name, 200);
    if (nome !== null && !rowByName.has(nome)) rowByName.set(nome, g);
  }

  for (const key of missing) {
    const group = rowByName.get(key);
    const jid = asString(group?.group_id, 120);
    if (jid === null) continue;
    const connectionId = asString(group?.whatsapp_connection_id, 60);
    out.push({
      ref: key,
      destination: jid,
      instanceId: connectionId === null ? null : instanceByConnection.get(connectionId) ?? null,
      connectionId,
    });
  }
  return out;
}

interface AttemptRow {
  request_id: string;
  project: Project;
  audience: Audience;
  recipient_ref: string;
  instance_id: string | null;
  metadata: Record<string, unknown> | null;
}

interface ClaimedAttempt extends AttemptRow {
  id: string;
}

/** Claim idempotente: a linha nasce como `sending`; conflito = ja foi tentado. */
async function claimAttempt(
  supabase: SupabaseClient,
  row: AttemptRow,
): Promise<ClaimedAttempt | null> {
  const { data, error } = await supabase
    .from("external_message_log")
    .insert({ ...row, status: "sending", channel: "whatsapp" })
    .select("id")
    .single();
  if (error) {
    // 23505 = unique_violation -> retry da mesma chamada, nao reenvia.
    if (error.code === "23505") return null;
    console.error("[external-send-message] claim falhou:", error.message);
    return null;
  }
  return { ...row, id: String(data.id) };
}

async function completeAttempt(
  supabase: SupabaseClient,
  claim: ClaimedAttempt,
  outcome: { status: "sent" | "failed"; provider_message_id?: string | null; error_code?: string | null },
): Promise<void> {
  const { error } = await supabase
    .from("external_message_log")
    .update({
      status: outcome.status,
      provider_message_id: outcome.provider_message_id ?? null,
      error_code: outcome.error_code ?? null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", claim.id);
  if (error) console.error("[external-send-message] desfecho nao gravado:", error.message);
}

async function recordAttempt(supabase: SupabaseClient, row: AttemptRow & {
  status: "failed";
  error_code: string;
}): Promise<void> {
  const { error } = await supabase.from("external_message_log").insert({
    ...row,
    channel: "whatsapp",
    completed_at: new Date().toISOString(),
  });
  if (error) console.error("[external-send-message] tentativa nao registrada:", error.message);
}

export interface MirrorInput {
  dp_colaborador_id?: unknown;
  email?: unknown;
  full_name?: unknown;
  phone?: unknown;
  wa_jid?: unknown;
  instance_id?: unknown;
  active?: unknown;
}

export interface MirrorRow {
  dp_colaborador_id: string;
  email: string;
  full_name: string | null;
  phone_e164: string | null;
  wa_jid: string | null;
  instance_id: string | null;
  active: boolean;
  source: "departamento_pessoal";
  synced_at: string;
}

/**
 * Linha do espelho a partir do evento do Departamento Pessoal
 * (`colaborador.criado/atualizado/desligado`). Colaborador e dado do DP (DD-03):
 * o Zapp nao cadastra ninguem, so espelha. `desligado` chega como active=false e
 * nada e apagado. Sem telefone valido a linha entra sem numero e nao recebe.
 */
export function mirrorRowFrom(input: MirrorInput, now: string): MirrorRow | null {
  const dpId = asString(input.dp_colaborador_id, 80);
  const email = asString(input.email, 254)?.toLowerCase() ?? null;
  if (dpId === null || email === null) return null;
  const rawPhone = asString(input.phone, 40);
  const normalized = rawPhone === null ? null : normalizePhone(rawPhone);
  const jid = asString(input.wa_jid, 120);
  return {
    dp_colaborador_id: dpId,
    email,
    full_name: asString(input.full_name, 160),
    phone_e164: normalized !== null && isDeliverableNumber(normalized) ? normalized : null,
    wa_jid: jid !== null && jid.endsWith("@s.whatsapp.net") ? jid : null,
    instance_id: asString(input.instance_id, 120),
    active: input.active !== false,
    source: "departamento_pessoal",
    synced_at: now,
  };
}

const MAX_MIRROR_ROWS = 200;

/**
 * Unica porta de escrita do colaborador: espelho do DP. Nao existe cadastro
 * manual no Zapp (o dono do dado e o DP), por isso a acao nao aceita `project`.
 */
async function syncCollaborators(
  payload: SendPayload,
  supabase: SupabaseClient,
  req: Request,
): Promise<Response> {
  const inputs = Array.isArray(payload.collaborators) ? payload.collaborators : [];
  if (inputs.length === 0) return errorResponse("collaborators obrigatorio", 400, req);
  if (inputs.length > MAX_MIRROR_ROWS) {
    return errorResponse(`no maximo ${MAX_MIRROR_ROWS} colaboradores por chamada`, 400, req);
  }
  const now = new Date().toISOString();
  const rows = inputs
    .map((item) => mirrorRowFrom(item ?? {}, now))
    .filter((row): row is MirrorRow => row !== null);
  if (rows.length === 0) {
    return errorResponse("nenhuma linha valida: dp_colaborador_id e email sao obrigatorios", 400, req);
  }
  const { data, error } = await supabase
    .from("external_collaborators")
    .upsert(rows, { onConflict: "dp_colaborador_id" })
    .select("dp_colaborador_id,email,active,phone_e164");
  if (error) return errorResponse(`nao foi possivel espelhar: ${error.message}`, 400, req);
  return jsonResponse({
    ok: true,
    mirrored: (data ?? []).length,
    skipped: inputs.length - rows.length,
  }, 200, req);
}

async function upsertGroup(
  payload: SendPayload,
  supabase: SupabaseClient,
  req: Request,
): Promise<Response> {
  const alvo = await projetoDoPayload(payload, supabase, req);
  if ("response" in alvo) return alvo.response;
  const project = alvo.project;
  const record = payload as Record<string, unknown>;
  const groupKey = asString(record.group_key, 80);
  const displayName = asString(record.display_name, 160);
  const jid = asString(record.wa_jid, 120);
  if (!groupKey) return errorResponse("group_key obrigatorio", 400, req);
  if (!displayName) return errorResponse("display_name obrigatorio", 400, req);
  if (jid === null || !jid.endsWith("@g.us")) return errorResponse("wa_jid deve terminar em @g.us", 400, req);

  const { data, error } = await supabase
    .from("external_groups")
    .upsert({
      project,
      group_key: groupKey,
      display_name: displayName,
      wa_jid: jid,
      instance_id: asString(record.instance_id, 120),
      active: record.active !== false,
      updated_at: new Date().toISOString(),
    }, { onConflict: "project,group_key" })
    .select("project,group_key,display_name,wa_jid,instance_id,active")
    .single();
  if (error) return errorResponse(`nao foi possivel gravar: ${error.message}`, 400, req);
  return jsonResponse({ ok: true, group: data }, 200, req);
}

async function listIdentities(
  payload: SendPayload,
  supabase: SupabaseClient,
  req: Request,
): Promise<Response> {
  const alvo = await projetoDoPayload(payload, supabase, req);
  if ("response" in alvo) return alvo.response;
  const project = alvo.project;

  const [collaborators, groups] = await Promise.all([
    supabase
      .from("external_collaborators")
      .select("dp_colaborador_id,email,full_name,phone_e164,wa_jid,instance_id,active,synced_at")
      .order("email"),
    supabase
      .from("external_groups")
      .select("group_key,display_name,wa_jid,instance_id,active")
      .eq("project", project)
      .order("group_key"),
  ]);

  if (collaborators.error || groups.error) {
    return errorResponse(
      collaborators.error?.message ?? groups.error?.message ?? "leitura falhou",
      500,
      req,
    );
  }
  return jsonResponse({
    ok: true,
    project,
    collaborators: collaborators.data ?? [],
    groups: groups.data ?? [],
  }, 200, req);
}
