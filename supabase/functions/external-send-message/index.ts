/**
 * external-send-message — porta de mensagens dos sistemas do ecossistema Promo.
 *
 * Contrato completo: docs/integracoes/canal-mensagens-zapp.md
 *   POST /functions/v1/external-send-message
 *   header  x-cron-secret: <chave do sistema>
 *   body    { action?: "send" | "sync_collaborators" | "upsert_group" | "list", ... }
 *
 * Regras:
 *   - cada sistema tem a propria chave (`external_project_keys`, so o hash) e o
 *     projeto do envio vem dela; chave ou sistema desligado nao passa;
 *   - `EXTERNAL_SEND_SECRET` (segredo compartilhado antigo) vale so para ENVIO, e
 *     so para sistema que ainda nao tem chave propria;
 *   - sem credencial configurada a edge falha fechada, nunca "aberta";
 *   - o token da instancia vem do Vault (`resolveInstanceToken`); sem token a rota
 *     falha fechada, nunca cai na key global;
 *   - registro e log guardam id/e-mail do colaborador ou apelido do grupo, nunca
 *     o telefone.
 *
 * Idempotencia: (projeto, `request_id`, destinatario) e unico em
 * `external_message_log`. Repetir a chamada devolve `duplicate` em vez de mandar
 * a mensagem de novo.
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

/** Slugs ativos do cadastro. Leitura ilegivel devolve conjunto vazio (fail closed). */
export async function loadProjectCatalog(supabase: SupabaseClient): Promise<ReadonlySet<string>> {
  const { data, error } = await supabase.from("external_projects").select("slug").eq("ativo", true);
  if (error !== null || data === null) {
    console.error(
      "[external-send-message] catalogo de projetos ilegivel:",
      error?.message ?? "sem dados",
    );
    return new Set<string>();
  }
  return new Set(data.map((r) => asString(r.slug, 40)).filter((s): s is string => s !== null));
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

/**
 * Destinatario do canal: identidade de COLABORADOR (espelho do DP) ou, para
 * grupo, o apelido cadastrado em `external_groups`. Telefone/JID livre nao e
 * aceito: esta porta nao e relay de WhatsApp, e mensagem para dentro da empresa.
 */
export interface RecipientInput {
  email?: string;
  /** `dp_colaborador_id` do espelho do Departamento Pessoal. */
  collaborator_id?: string;
}

export interface SendPayload {
  action?: string;
  /** Espelho do DP (evento colaborador.*): action `sync_collaborators`. */
  collaborators?: MirrorInput[];
  project?: string;
  audience?: string;
  text?: string;
  media?: { url?: string; mimetype?: string; fileName?: string };
  recipients?: RecipientInput[];
  /** Apelido cadastrado em `external_groups` do proprio projeto. */
  group_keys?: string[];
  request_id?: string;
  metadata?: Record<string, unknown>;
}

/** sha256 em hex: a chave nunca e guardada em claro no banco. */
export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface SystemIdentity {
  /** Slug do sistema dono da chave; `null` na chave legada compartilhada. */
  project: string | null;
  legacy: boolean;
}

export interface ProjectKeyRow {
  project: string;
  api_key_hash: string;
  active: boolean;
}

/** Segredo menor que isto nunca e aceito: valor trivial abriria a porta. */
const MIN_SECRET_LENGTH = 16;

function providedKey(req: Request): string | null {
  const provided = (req.headers.get("x-cron-secret") ?? "").trim();
  return provided.length >= MIN_SECRET_LENGTH ? provided : null;
}

/**
 * Identidade do sistema chamador. A chave propria identifica o sistema; chave
 * desligada nao identifica ninguem. `EXTERNAL_SEND_SECRET` segue aceito na
 * transicao, sem projeto amarrado e so para envio (ver `legacyMaySend`).
 */
export async function identifySystem(
  req: Request,
  keys: readonly ProjectKeyRow[],
  legacySecret: string = Deno.env.get("EXTERNAL_SEND_SECRET") ?? "",
): Promise<SystemIdentity | null> {
  const provided = providedKey(req);
  if (provided === null) return null;
  const hash = await sha256Hex(provided);
  for (const row of keys) {
    if (timingSafeStringEqual(hash, row.api_key_hash.toLowerCase())) {
      return row.active ? { project: row.project, legacy: false } : null;
    }
  }
  const legacy = legacySecret.trim();
  if (legacy.length >= MIN_SECRET_LENGTH && timingSafeStringEqual(provided, legacy)) {
    return { project: null, legacy: true };
  }
  return null;
}

/**
 * Transicao da chave legada: so vale para sistema que ainda NAO tem linha em
 * `external_project_keys`. Cadastrou a chave propria (ligada ou desligada), o
 * segredo compartilhado deixa de falar em nome dele.
 */
export function legacyMaySend(project: string, keys: readonly ProjectKeyRow[]): boolean {
  return !keys.some((row) => row.project === project);
}

/**
 * Chaves por sistema, ligadas e desligadas. Lida a cada chamada, sem cache:
 * desligar uma chave vale na hora. `null` = cadastro ilegivel (fail closed).
 */
export async function loadProjectKeys(supabase: SupabaseClient): Promise<ProjectKeyRow[] | null> {
  const { data, error } = await supabase
    .from("external_project_keys")
    .select("project,api_key_hash,active");
  if (error !== null || data === null) {
    console.error("[external-send-message] chaves do canal ilegiveis:", error?.message ?? "sem dados");
    return null;
  }
  const chaves: ProjectKeyRow[] = [];
  for (const row of data as Array<Record<string, unknown>>) {
    const project = asString(row.project, 40);
    const hash = asString(row.api_key_hash, 64);
    if (project !== null && hash !== null) {
      chaves.push({ project, api_key_hash: hash, active: row.active === true });
    }
  }
  return chaves;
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

/**
 * Projeto do envio. Com chave por sistema o projeto vem da CHAVE (o payload nao
 * escolhe): declarar outro projeto e recusado. Na chave legada compartilhada o
 * payload declara e a edge confere no cadastro.
 */
async function projetoDoPayload(
  payload: SendPayload,
  identity: SystemIdentity,
  supabase: SupabaseClient,
  req: Request,
): Promise<{ project: Project } | { response: Response }> {
  const catalogo = await loadProjectCatalog(supabase);
  if (catalogo.size === 0) {
    return { response: errorResponse("catalogo de projetos indisponivel", 503, req) };
  }
  const decidido = projetoDaChave(payload, identity, catalogo);
  if ("erro" in decidido) {
    const status = decidido.erro === "projeto_invalido" ? 400 : 403;
    return { response: errorResponse(decidido.erro, status, req) };
  }
  return { project: decidido.project };
}

/** Slug que nao existe: 400. Chave de outro sistema ou sistema desligado: 403. */
export function projetoDaChave(
  payload: SendPayload,
  identity: SystemIdentity,
  catalogo: ReadonlySet<string>,
): { project: Project } | { erro: "projeto_divergente" | "projeto_desligado" | "projeto_invalido" } {
  if (identity.project !== null) {
    if (!catalogo.has(identity.project)) return { erro: "projeto_desligado" };
    if (payload.project !== undefined) {
      const declarado = parseProject(payload.project, catalogo);
      if (declarado !== identity.project) return { erro: "projeto_divergente" };
    }
    return { project: identity.project };
  }
  const project = parseProject(payload.project, catalogo);
  if (project === null) return { erro: "projeto_invalido" };
  return { project };
}

/** Espelho do DP: destinatario por id/e-mail do colaborador, destino normalizado. */
export function recipientFromMirror(
  pedido: { ref: string; chave: "email" | "dp_colaborador_id"; valor: string },
  linha: Record<string, unknown> | undefined,
): { target: RecipientRow } | { rejected: { ref: string; code: string } } {
  if (linha === undefined) return { rejected: { ref: pedido.ref, code: "colaborador_desconhecido" } };
  if (linha.active === false) return { rejected: { ref: pedido.ref, code: "colaborador_desligado" } };
  const raw = asString(linha.wa_jid, 120) ?? asString(linha.phone_e164, 40);
  const destination = raw === null ? null : destinationFor(raw);
  if (destination === null) {
    return { rejected: { ref: pedido.ref, code: "colaborador_sem_whatsapp" } };
  }
  return { target: { ref: pedido.ref, destination, instanceId: asString(linha.instance_id, 120) } };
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

export async function handleRequest(req: Request): Promise<Response> {
  const preflight = handleCors(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return errorResponse("metodo nao permitido", 405, req);
  // Sem chave no header nao ha o que conferir: recusa antes de ler corpo ou banco.
  if (providedKey(req) === null) return errorResponse("nao autorizado", 401, req);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return errorResponse("JSON invalido", 400, req);
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return errorResponse("payload invalido", 400, req);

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
  // Cadastro de chaves ilegivel nao e "nenhuma chave": a porta fecha em 503.
  const chaves = await loadProjectKeys(supabase);
  if (chaves === null) return errorResponse("cadastro de chaves indisponivel", 503, req);
  const identity = await identifySystem(req, chaves);
  if (identity === null) {
    // Chave ausente ou errada: o log e o unico rastro possivel dessa chamada.
    console.warn("[external-send-message] chave de sistema recusada (401)");
    return errorResponse("nao autorizado", 401, req);
  }

  const payload = raw as SendPayload;

  try {
    const action = asString(payload.action, 40) ?? "send";
    if (identity.legacy && action !== "send") {
      console.warn("[external-send-message] chave compartilhada fora do envio (403):", action);
      return errorResponse("a chave compartilhada so envia mensagem", 403, req);
    }
    if (action === "sync_collaborators") return await syncCollaborators(payload, identity, supabase, req);
    if (action === "upsert_group") return await upsertGroup(payload, identity, supabase, req);
    if (action === "list") return await listIdentities(payload, identity, supabase, req);
    if (action === "upsert_collaborator") {
      // Contrato antigo: o chamador cadastrava a pessoa antes de enviar. O cadastro
      // e do Departamento Pessoal; responde 200 sem gravar para o envio seguir.
      return jsonResponse({ ok: true, ignored: true, reason: "cadastro_do_departamento_pessoal" }, 200, req);
    }
    if (action !== "send") return errorResponse(`action desconhecida: ${action}`, 400, req);
    return await handleSend(payload, {
      supabase,
      evolutionUrl,
      evolutionKey,
      req,
      identity,
      keys: chaves,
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
  identity: SystemIdentity;
  keys: readonly ProjectKeyRow[];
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
 * regra de token de conexao do resto do Zapp. Nao existe chamada propria a
 * Evolution aqui.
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
  const alvo = await projetoDoPayload(payload, ctx.identity, supabase, req);
  if ("response" in alvo) return alvo.response;
  const project = alvo.project;
  if (ctx.identity.legacy) {
    if (!legacyMaySend(project, ctx.keys)) {
      return errorResponse("este sistema tem chave propria: use a chave dele", 403, req);
    }
    console.warn("[external-send-message] envio pela chave compartilhada (transicao):", project);
  }

  const audience = parseAudience(payload.audience) ?? "collaborator";
  const text = asString(payload.text, 4096);
  const mediaUrl = asString(payload.media?.url, 2048);
  if (text === null && mediaUrl === null) return errorResponse("text ou media.url obrigatorio", 400, req);

  const requestId = asString(payload.request_id, 120) ?? newCorrelationId();
  const instanceDefault = await defaultInstanceFor(supabase)
    ?? asString(Deno.env.get("EVOLUTION_INSTANCE_NAME"), 120);

  const routed = await routedInstanceFor(supabase, project, audience);
  const defaultInstance = resolveInstance(null, routed, instanceDefault);

  const limite = await rateLimitExceeded(supabase, project);
  if (limite !== null) return errorResponse(limite, 429, req);

  const resolved = audience === "group"
    ? await resolveGroups(supabase, project, payload)
    : await resolveCollaborators(supabase, payload);
  const targets = resolved.targets;

  if (targets.length + resolved.rejected.length > MAX_RECIPIENTS) {
    return errorResponse(`no maximo ${MAX_RECIPIENTS} destinatarios por chamada`, 400, req);
  }

  // Destinatario sem destino nao desaparece: sai como falha e fica registrado.
  const results: Array<Record<string, unknown>> = [];
  for (const item of resolved.rejected) {
    results.push({ ref: item.ref, status: "failed", error_code: item.code });
    await recordAttempt(supabase, {
      request_id: requestId, project, audience, recipient_ref: item.ref,
      instance_id: null, status: "failed", error_code: item.code,
      metadata: payload.metadata ?? null,
    });
  }

  if (targets.length === 0) {
    return jsonResponse({
      ok: false,
      request_id: requestId,
      project,
      audience,
      delivered: 0,
      failed: results.length,
      duplicate: 0,
      results,
    }, 400, req);
  }

  const kind: OutboundKind = mediaUrl === null ? "text" : kindForMedia(payload.media ?? {});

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

    const claim = await claimAttempt(claimTableFor(supabase), {
      request_id: requestId, project, audience, recipient_ref: target.ref,
      instance_id: instanceId,
      metadata: payload.metadata ?? null,
    });
    if (!claim.ok) {
      results.push(resultOfRefusedClaim(target.ref, claim.reason));
      continue;
    }
    const tentativa = claim.claim;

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
      await completeAttempt(supabase, tentativa, { status: "failed", error_code: code });
      continue;
    }

    if (result.ok) {
      delivered += 1;
      results.push({ ref: target.ref, status: "sent", message_id: result.messageId ?? null });
      await completeAttempt(supabase, tentativa, { status: "sent", provider_message_id: result.messageId ?? null });
      await mirrorToInbox(supabase, {
        audience,
        instanceId,
        destination: target.destination,
        kind,
        text,
        mediaUrl,
        messageId: result.messageId ?? null,
      });
    } else {
      const code = result.error ?? "provider_rejected";
      results.push({ ref: target.ref, status: "failed", error_code: code });
      await completeAttempt(supabase, tentativa, { status: "failed", error_code: code });
    }
  }

  const { failed, duplicate } = countResults(results);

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

/**
 * Repeticao nao e falha: `duplicate`, com `state` dizendo se a primeira tentativa
 * ja saiu (`sent`) ou ainda esta em curso (`sending`). So erro de banco e falha.
 */
export function resultOfRefusedClaim(
  ref: string,
  reason: "sent_before" | "in_flight" | "error",
): Record<string, unknown> {
  if (reason === "error") return { ref, status: "failed", error_code: "claim_failed" };
  return { ref, status: "duplicate", state: reason === "sent_before" ? "sent" : "sending" };
}

export function countResults(
  results: ReadonlyArray<Record<string, unknown>>,
): { failed: number; duplicate: number } {
  return {
    failed: results.filter((r) => r.status === "failed").length,
    duplicate: results.filter((r) => r.status === "duplicate").length,
  };
}

interface MirrorCtx {
  audience: Audience;
  instanceId: string | null;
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
  const connectionId = await connectionForInstance(supabase, m.instanceId);
  if (connectionId === null) {
    console.warn("[external-send-message] conexao fora do catalogo: historico nao espelhado");
    return;
  }

  const base: Record<string, unknown> = {
    whatsapp_connection_id: connectionId,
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
      console.warn("[external-send-message] grupo fora do catalogo: historico nao espelhado");
      return;
    }
    row = { ...base, whatsapp_group_id: groupId };
  } else {
    const contactId = await resolveContactId(supabase, m.destination);
    if (contactId === null) {
      console.warn("[external-send-message] contato fora do catalogo: historico nao espelhado");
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

interface ResolvedRecipients {
  targets: RecipientRow[];
  /** Pedido que nao virou destino: registrado como falha, nunca como envio. */
  rejected: Array<{ ref: string; code: string }>;
}

/**
 * Indice do espelho por id e por e-mail. O mesmo e-mail pode ter linhas anteriores
 * ao espelho do DP: a linha do DP manda, inclusive quando ela diz "desligado".
 */
export function indexMirror(linhas: ReadonlyArray<Record<string, unknown>>): {
  porId: Map<string, Record<string, unknown>>;
  porEmail: Map<string, Record<string, unknown>>;
} {
  const prioridade = (linha: Record<string, unknown>) =>
    (asString(linha.dp_colaborador_id, 80) === null ? 0 : 2) + (linha.active === false ? 0 : 1);
  const porId = new Map<string, Record<string, unknown>>();
  const porEmail = new Map<string, Record<string, unknown>>();
  for (const linha of linhas) {
    const id = asString(linha.dp_colaborador_id, 80);
    const email = asString(linha.email, 254)?.toLowerCase() ?? null;
    if (id !== null) porId.set(id, linha);
    if (email === null) continue;
    const atual = porEmail.get(email);
    if (atual === undefined || prioridade(linha) > prioridade(atual)) porEmail.set(email, linha);
  }
  return { porId, porEmail };
}

/**
 * Destinatario = COLABORADOR do espelho do DP, por e-mail ou `collaborator_id`.
 * Telefone/JID livre e recusado: esta porta nao alcanca cliente nem terceiro.
 * E-mail sem linha no espelho nao some em silencio: vira falha registrada.
 */
async function resolveCollaborators(
  supabase: SupabaseClient,
  payload: SendPayload,
): Promise<ResolvedRecipients> {
  const inputs = Array.isArray(payload.recipients) ? payload.recipients : [];
  const targets: RecipientRow[] = [];
  const rejected: Array<{ ref: string; code: string }> = [];
  const pedidos: Array<{ ref: string; chave: "email" | "dp_colaborador_id"; valor: string }> = [];

  for (const input of inputs) {
    const item = (input ?? {}) as Record<string, unknown>;
    if (item.phone !== undefined || item.wa_jid !== undefined || item.group_jid !== undefined) {
      rejected.push({ ref: "phone", code: "telefone_nao_aceito" });
      continue;
    }
    const id = asString(item.collaborator_id, 80) ?? asString(item.dp_colaborador_id, 80);
    if (id !== null) {
      pedidos.push({ ref: id, chave: "dp_colaborador_id", valor: id });
      continue;
    }
    const email = asString(item.email, 254)?.toLowerCase() ?? null;
    if (email !== null) {
      pedidos.push({ ref: email, chave: "email", valor: email });
      continue;
    }
    rejected.push({ ref: "sem-identidade", code: "destinatario_invalido" });
  }
  if (pedidos.length === 0) return { targets, rejected };

  // Colunas do espelho: sem `whatsapp_connection_id` (nao existe neste schema);
  // a conexao e derivada da instancia no espelhamento da inbox.
  const colunas = "dp_colaborador_id,email,wa_jid,phone_e164,instance_id,active";
  const linhas: Array<Record<string, unknown>> = [];
  const porId = pedidos.filter((q) => q.chave === "dp_colaborador_id").map((q) => q.valor);
  const porEmail = pedidos.filter((q) => q.chave === "email").map((q) => q.valor);
  for (const [coluna, valores] of [["dp_colaborador_id", porId], ["email", porEmail]] as const) {
    if (valores.length === 0) continue;
    const { data, error } = await supabase
      .from("external_collaborators")
      .select(colunas)
      .in(coluna, valores);
    // Falha de leitura nao e "colaborador desconhecido": o chamador tem de repetir.
    if (error) throw new Error(`colaboradores ilegiveis: ${error.message}`);
    linhas.push(...((data ?? []) as Array<Record<string, unknown>>));
  }

  const { porId: linhaPorId, porEmail: linhaPorEmail } = indexMirror(linhas);

  for (const pedido of pedidos) {
    const linha = pedido.chave === "dp_colaborador_id"
      ? linhaPorId.get(pedido.valor)
      : linhaPorEmail.get(pedido.valor);
    const decidido = recipientFromMirror(pedido, linha);
    if ("rejected" in decidido) rejected.push(decidido.rejected);
    else targets.push(decidido.target);
  }
  return { targets, rejected };
}

/**
 * Grupo de trabalho SO por apelido cadastrado (`external_groups`) do projeto
 * que esta chamando. JID cru e nome de grupo em `whatsapp_groups` nao entram:
 * por ali a porta alcancaria grupo de cliente.
 */
async function resolveGroups(
  supabase: SupabaseClient,
  project: Project,
  payload: SendPayload,
): Promise<ResolvedRecipients> {
  const targets: RecipientRow[] = [];
  const rejected: Array<{ ref: string; code: string }> = [];
  const keys = (Array.isArray(payload.group_keys) ? payload.group_keys : [])
    .map((k) => asString(k, 80))
    .filter((k): k is string => k !== null);

  if ((payload as Record<string, unknown>).group_jids !== undefined) {
    rejected.push({ ref: "group_jids", code: "group_jid_nao_aceito" });
  }
  if (keys.length === 0) return { targets, rejected };

  const { data, error } = await supabase
    .from("external_groups")
    .select("group_key,wa_jid,instance_id")
    .eq("project", project)
    .eq("active", true)
    .in("group_key", keys);
  if (error) throw new Error(`grupos ilegiveis: ${error.message}`);

  const rowByKey = new Map<string, Record<string, unknown>>();
  for (const row of (data ?? []) as Array<Record<string, unknown>>) {
    const registro = asString(row.group_key, 80);
    if (registro !== null && !rowByKey.has(registro)) rowByKey.set(registro, row);
  }
  for (const key of keys) {
    const row = rowByKey.get(key);
    const jid = asString(row?.wa_jid, 120);
    if (jid === null || !jid.endsWith("@g.us")) {
      rejected.push({ ref: key, code: "grupo_nao_cadastrado" });
      continue;
    }
    targets.push({ ref: key, destination: jid, instanceId: asString(row?.instance_id, 120) });
  }
  return { targets, rejected };
}

export interface ErroDeBanco {
  code?: string;
  message: string;
}

/** O que o claim usa de `external_message_log`; o teste injeta um fake. */
export interface ClaimTable {
  insert(row: Record<string, unknown>): Promise<{
    data: { id: string } | null;
    error: ErroDeBanco | null;
  }>;
  read(
    project: string,
    requestId: string,
    ref: string,
  ): Promise<{ data: Record<string, unknown> | null; error: ErroDeBanco | null }>;
  /**
   * Reabre SO se a linha ainda estiver como foi lida (`status` + `claimed_at`) e
   * devolve as linhas alteradas: vazio = outra chamada chegou antes.
   */
  reopen(
    id: string,
    lido: { status: string; claimed_at: string },
    claimedAt: string,
  ): Promise<{ data: Array<{ id: string }> | null; error: ErroDeBanco | null }>;
}

/** Claim real contra o banco; a logica de estado fica em `claimAttempt`. */
function claimTableFor(supabase: SupabaseClient): ClaimTable {
  return {
    insert: (row) =>
      supabase
        .from("external_message_log")
        .insert(row)
        .select("id")
        .single() as unknown as Promise<{ data: { id: string } | null; error: ErroDeBanco | null }>,
    read: (project, requestId, ref) =>
      supabase
        .from("external_message_log")
        .select("id,status,claimed_at")
        .eq("project", project)
        .eq("request_id", requestId)
        .eq("recipient_ref", ref)
        .maybeSingle() as unknown as Promise<Record<"data", Record<string, unknown> | null> & {
          error: ErroDeBanco | null;
        }>,
    reopen: (id, lido, claimedAt) =>
      supabase
        .from("external_message_log")
        .update({ status: "sending", error_code: null, completed_at: null, claimed_at: claimedAt })
        .eq("id", id)
        .eq("status", lido.status)
        .eq("claimed_at", lido.claimed_at)
        .select("id") as unknown as Promise<{
          data: Array<{ id: string }> | null;
          error: ErroDeBanco | null;
        }>,
  };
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

export type ClaimAttemptResult =
  | { ok: true; claim: ClaimedAttempt }
  | { ok: false; reason: "sent_before" | "in_flight" | "error"; message?: string };

/**
 * Tentativa em `sending` por mais que isto e considerada morta. Maior que o tempo
 * maximo de vida de uma edge (400 s): quem abriu a tentativa ja nao esta rodando.
 */
const RETRY_SENDING_AFTER_MS = 10 * 60 * 1000;

/**
 * Claim de idempotencia por (projeto, request_id, destinatario). Repetir a
 * chamada devolve o ESTADO REAL da primeira tentativa: ja enviada responde
 * `duplicate`, envio em curso responde `duplicate`, tentativa que FALHOU e
 * reaproveitada (o reenvio acontece) por UMA chamada so: quem perde a corrida
 * responde `duplicate`. Erro de banco nao vira "ja enviado".
 */
export async function claimAttempt(
  table: ClaimTable,
  row: AttemptRow,
  now = Date.now(),
): Promise<ClaimAttemptResult> {
  const { data, error } = await table.insert({ ...row, status: "sending", channel: "whatsapp" });
  if (error === null) return { ok: true, claim: { ...row, id: String(data?.id ?? "") } };
  if (error.code !== "23505") {
    console.error("[external-send-message] claim falhou:", error.message);
    return { ok: false, reason: "error", message: error.message };
  }

  const leitura = await table.read(row.project, row.request_id, row.recipient_ref);
  const atual = leitura.data as Record<string, unknown> | null;
  if (leitura.error !== null || atual === null) {
    console.error(
      "[external-send-message] estado da tentativa ilegivel:",
      leitura.error?.message ?? "sem linha",
    );
    return { ok: false, reason: "error" };
  }
  const status = asString(atual.status, 20) ?? "";
  if (status === "sent") return { ok: false, reason: "sent_before" };
  const claimedAt = String(atual.claimed_at);
  const inicio = Date.parse(claimedAt);
  const morta = Number.isFinite(inicio) && now - inicio > RETRY_SENDING_AFTER_MS;
  if (status === "sending" && !morta) return { ok: false, reason: "in_flight" };

  const reaberta = await table.reopen(
    String(atual.id),
    { status, claimed_at: claimedAt },
    new Date(now).toISOString(),
  );
  if (reaberta.error !== null) {
    console.error("[external-send-message] reabertura da tentativa falhou:", reaberta.error.message);
    return { ok: false, reason: "error", message: reaberta.error.message };
  }
  if ((reaberta.data ?? []).length !== 1) return { ok: false, reason: "in_flight" };
  return { ok: true, claim: { ...row, id: String(atual.id) } };
}

/** Teto de envios por projeto na janela de 1 minuto. */
const RATE_LIMIT_POR_MINUTO = 600;

async function rateLimitExceeded(
  supabase: SupabaseClient,
  project: Project,
): Promise<string | null> {
  const desde = new Date(Date.now() - 60_000).toISOString();
  const { count, error } = await supabase
    .from("external_message_log")
    .select("id", { count: "exact", head: true })
    .eq("project", project)
    .gte("created_at", desde);
  if (error !== null) {
    console.error("[external-send-message] contagem de taxa ilegivel:", error.message);
    return null;
  }
  return (count ?? 0) >= RATE_LIMIT_POR_MINUTO ? "limite de taxa do canal excedido" : null;
}

/** Conexao do Zapp dona da instancia; sem ela a inbox nao tem conversa. */
async function connectionForInstance(
  supabase: SupabaseClient,
  instanceId: string | null,
): Promise<string | null> {
  if (instanceId === null) return null;
  const { data } = await supabase
    .from("whatsapp_connections")
    .select("id")
    .eq("instance_id", instanceId)
    .limit(1)
    .maybeSingle();
  return typeof data?.id === "string" ? data.id : null;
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
  // 23505: a mesma recusa ja esta registrada por uma chamada anterior.
  if (error && error.code !== "23505") {
    console.error("[external-send-message] tentativa nao registrada:", error.message);
  }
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
  updated_at: string;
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
    updated_at: now,
  };
}

const MAX_MIRROR_ROWS = 200;

/** Sistema dono do espelho de colaboradores: so ele escreve. */
const DP_SYSTEM = "departamento_pessoal";

/** Escrita no espelho e nos grupos: so a chave propria do DP. */
export function adminGate(identity: SystemIdentity, req: Request): Response | null {
  if (identity.legacy || identity.project !== DP_SYSTEM) {
    console.warn("[external-send-message] escrita administrativa recusada (403):", identity.project);
    return errorResponse("acao administrativa restrita ao Departamento Pessoal", 403, req);
  }
  return null;
}

/**
 * Unica porta de escrita do colaborador: espelho do DP. Nao existe cadastro
 * manual no Zapp (o dono do dado e o DP), por isso a acao nao aceita `project`.
 */
async function syncCollaborators(
  payload: SendPayload,
  identity: SystemIdentity,
  supabase: SupabaseClient,
  req: Request,
): Promise<Response> {
  const negado = adminGate(identity, req);
  if (negado !== null) return negado;
  const alvo = await projetoDoPayload({}, identity, supabase, req);
  if ("response" in alvo) return alvo.response;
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
    .select("dp_colaborador_id");
  if (error) return errorResponse(`nao foi possivel espelhar: ${error.message}`, 400, req);
  return jsonResponse({
    ok: true,
    mirrored: (data ?? []).length,
    skipped: inputs.length - rows.length,
  }, 200, req);
}

async function upsertGroup(
  payload: SendPayload,
  identity: SystemIdentity,
  supabase: SupabaseClient,
  req: Request,
): Promise<Response> {
  const negado = adminGate(identity, req);
  if (negado !== null) return negado;
  const alvo = await projetoDoPayload(payload, identity, supabase, req);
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

/**
 * Conferencia do cadastro pelo proprio sistema: quantos colaboradores o espelho
 * tem (so id e situacao) e os grupos dele. Nome, e-mail, telefone e JID nao saem.
 */
async function listIdentities(
  payload: SendPayload,
  identity: SystemIdentity,
  supabase: SupabaseClient,
  req: Request,
): Promise<Response> {
  const alvo = await projetoDoPayload(payload, identity, supabase, req);
  if ("response" in alvo) return alvo.response;
  const project = alvo.project;

  const [collaborators, groups] = await Promise.all([
    supabase
      .from("external_collaborators")
      .select("dp_colaborador_id,active")
      .order("dp_colaborador_id"),
    supabase
      .from("external_groups")
      .select("group_key,display_name,active")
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
