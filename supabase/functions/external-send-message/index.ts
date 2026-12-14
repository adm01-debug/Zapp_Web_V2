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
import {
  newCorrelationId,
  normalizePhone,
  send,
  type MessageKind,
  type SendResult,
} from "../_shared/messaging/index.ts";

type Project = (typeof PROJECTS)[number];

const PROJECTS = ["promo_gifts", "promo_champions", "promo_zapp"] as const;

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
  action?: "send" | "upsert_collaborator" | "upsert_group" | "list";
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

export type AuthzResult =
  | { ok: true; via: "secret" | "service_role" }
  | { ok: false; status: number; message: string };

/**
 * Gate unico de entrada. `EXTERNAL_SEND_SECRET` e o segredo que os outros
 * projetos recebem; `CRON_SECRET` fica aceito para os jobs internos do Zapp.
 * Segredos curtos sao ignorados de proposito: um segredo vazio/trivial nao pode
 * transformar a edge num relay aberto de WhatsApp.
 */
export function authorize(req: Request, secrets: string[] = [
  Deno.env.get("EXTERNAL_SEND_SECRET") ?? "",
  Deno.env.get("CRON_SECRET") ?? "",
], serviceKey: string = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""): AuthzResult {
  const usable = secrets.filter((s) => s.length >= 16);
  const provided = req.headers.get("x-cron-secret") ?? "";
  if (provided.length > 0 && usable.some((s) => timingSafeStringEqual(provided, s))) {
    return { ok: true, via: "secret" };
  }
  const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (bearer.length > 0 && serviceKey.length >= 16 && timingSafeStringEqual(bearer, serviceKey)) {
    return { ok: true, via: "service_role" };
  }
  if (usable.length === 0 && serviceKey.length < 16) {
    return { ok: false, status: 503, message: "canal nao configurado: EXTERNAL_SEND_SECRET ausente" };
  }
  return { ok: false, status: 401, message: "nao autorizado" };
}

function asString(value: unknown, maxLength = 4000): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) return null;
  return trimmed;
}

export function parseProject(value: unknown): Project | null {
  const raw = asString(value, 40);
  return raw !== null && (PROJECTS as readonly string[]).includes(raw) ? (raw as Project) : null;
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

function kindForMedia(media: NonNullable<SendPayload["media"]>): MessageKind {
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
    if (action === "upsert_collaborator") return await upsertCollaborator(payload, supabase, req);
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

async function handleSend(payload: SendPayload, ctx: SendCtx): Promise<Response> {
  const { supabase, req } = ctx;
  const project = parseProject(payload.project);
  if (project === null) return errorResponse("project invalido", 400, req);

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
    : await resolveCollaborators(supabase, project, payload);

  if (targets.length === 0) return errorResponse("nenhum destinatario resolvido", 400, req);
  if (targets.length > MAX_RECIPIENTS) {
    return errorResponse(`no maximo ${MAX_RECIPIENTS} destinatarios por chamada`, 400, req);
  }

  const kind: MessageKind = mediaUrl === null ? "text" : kindForMedia(payload.media ?? {});
  const flavor = (Deno.env.get("EVOLUTION_API_FLAVOR") ?? "go") as "go" | "v2";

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

    const item = {
      kind,
      to: target.destination,
      instanceId,
      ...(text !== null ? { text } : {}),
      ...(mediaUrl !== null ? { mediaUrl } : {}),
      ...(asString(payload.media?.fileName, 255) !== null
        ? { fileName: asString(payload.media?.fileName, 255) as string }
        : {}),
    };

    let result: SendResult;
    try {
      const instanceToken = await resolveInstanceToken(supabase, instanceId);
      result = await send(item, {
        fetch: (u, o) => fetch(u, o),
        evolutionUrl: ctx.evolutionUrl,
        evolutionKey: ctx.evolutionKey,
        instanceToken: instanceToken ?? undefined,
        flavor,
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
  project: Project,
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
      .select("email,wa_jid,phone_e164,instance_id")
      .eq("project", project)
      .eq("active", true)
      .in("email", emails);
    if (error) console.error("[external-send-message] colaboradores ilegiveis:", error.message);
    for (const email of emails) {
      const row = (data ?? []).find((r) => String(r.email).toLowerCase() === email);
      const raw = asString(row?.wa_jid, 120) ?? asString(row?.phone_e164, 40);
      const destination = raw === null ? null : destinationFor(raw);
      if (destination === null) continue;
      out.push({ ref: email, destination, instanceId: asString(row?.instance_id, 120) });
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
    .select("group_key,wa_jid,instance_id")
    .eq("project", project)
    .eq("active", true)
    .in("group_key", keys);
  if (error) console.error("[external-send-message] grupos ilegiveis:", error.message);

  const resolved = new Set<string>();
  for (const key of keys) {
    const row = (data ?? []).find((r) => r.group_key === key);
    const jid = asString(row?.wa_jid, 120);
    if (jid === null || !jid.endsWith("@g.us")) continue;
    out.push({ ref: key, destination: jid, instanceId: asString(row?.instance_id, 120) });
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

  for (const key of missing) {
    const group = rows.find((g) => asString(g.name, 200) === key);
    const jid = asString(group?.group_id, 120);
    if (jid === null) continue;
    const connectionId = asString(group?.whatsapp_connection_id, 60);
    out.push({
      ref: key,
      destination: jid,
      instanceId: connectionId === null ? null : instanceByConnection.get(connectionId) ?? null,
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

async function upsertCollaborator(
  payload: SendPayload,
  supabase: SupabaseClient,
  req: Request,
): Promise<Response> {
  const project = parseProject(payload.project);
  if (project === null) return errorResponse("project invalido", 400, req);
  const email = asString((payload as Record<string, unknown>).email, 254)?.toLowerCase() ?? null;
  if (email === null) return errorResponse("email obrigatorio", 400, req);

  const rawPhone = asString((payload as Record<string, unknown>).phone, 40);
  const phone = rawPhone === null ? null : normalizePhone(rawPhone);
  if (rawPhone !== null && (phone === null || !isDeliverableNumber(phone))) {
    return errorResponse("telefone invalido", 400, req);
  }

  const { data, error } = await supabase
    .from("external_collaborators")
    .upsert({
      project,
      email,
      full_name: asString((payload as Record<string, unknown>).full_name, 160),
      phone_e164: phone,
      wa_jid: asString((payload as Record<string, unknown>).wa_jid, 120),
      instance_id: asString((payload as Record<string, unknown>).instance_id, 120),
      active: (payload as Record<string, unknown>).active !== false,
      updated_at: new Date().toISOString(),
    }, { onConflict: "project,email" })
    .select("project,email,full_name,phone_e164,wa_jid,instance_id,active")
    .single();
  if (error) return errorResponse(`nao foi possivel gravar: ${error.message}`, 400, req);
  return jsonResponse({ ok: true, collaborator: data }, 200, req);
}

async function upsertGroup(
  payload: SendPayload,
  supabase: SupabaseClient,
  req: Request,
): Promise<Response> {
  const project = parseProject(payload.project);
  if (project === null) return errorResponse("project invalido", 400, req);
  const record = payload as Record<string, unknown>;
  const groupKey = asString(record.group_key, 80);
  const displayName = asString(record.display_name, 160);
  const jid = asString(record.wa_jid, 120);
  if (groupKey === null) return errorResponse("group_key obrigatorio", 400, req);
  if (displayName === null) return errorResponse("display_name obrigatorio", 400, req);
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
  const project = parseProject(payload.project);
  if (project === null) return errorResponse("project invalido", 400, req);

  const [collaborators, groups] = await Promise.all([
    supabase
      .from("external_collaborators")
      .select("email,full_name,phone_e164,wa_jid,instance_id,active")
      .eq("project", project)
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
