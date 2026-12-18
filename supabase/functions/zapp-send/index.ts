/**
 * zapp-send — canal oficial de mensagens automatizadas do ecossistema Promo Brindes.
 *
 * Por que existe: os sistemas da Promo (Singu, Departamento Pessoal, Fator X)
 * precisavam mandar WhatsApp para cliente e para grupo de trabalho e cada um
 * falava direto com a Evolution, com credencial própria e fora da fila do Zapp
 * (`smart-notify`, `nurturing-runner` do Singu). A mensagem saía pela instância
 * errada e não aparecia na inbox — nenhum histórico, nenhum recibo.
 *
 * Aqui é o único ponto de envio automatizado do WhatsApp da Promo: a mensagem
 * entra na fila canônica (`messages` + `claim_outbound_message` +
 * `complete_outbound_message`), sai pela conexão conectada (a padrão/PRINCIPAL)
 * com o token da instância DELA e fica no histórico como qualquer mensagem
 * enviada por um atendente.
 *
 * Contrato (autenticado por x-cron-secret do Vault, ou service_role):
 *   POST { canal: "contato", telefone: "+5511999999999", texto, chave_idempotencia }
 *   POST { canal: "grupo", group_id: "1203...@g.us", texto, chave_idempotencia }
 *   POST { canal: "grupo", grupo_nome: "Promo Brindes", texto, chave_idempotencia }
 *   `nome_destinatario` é opcional (cria/rotula contato novo).
 *   `chave_idempotencia` é UUID do chamador: repetir a mesma chave não reenvia —
 *   devolve a mensagem já existente com `dedupe: true`.
 *
 * Resposta ok: { ok: true, canal, message_id, external_id, status, dedupe? }
 * Erro: { ok: false, code, error } — `code` é estável para o chamador decidir
 * (invalid_payload, invalid_phone, group_not_found, connection_unavailable,
 * no_active_profile, instance_token_missing, not_claimable, provider_rejected,
 * provider_no_id, internal_error).
 */

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { bootEdge } from "../_shared/edge-boot.ts";
import { timingSafeStringEqual, unauthorizedResponse } from "../_shared/cron-secret-auth.ts";
import { evoFetch, extractMessageId } from "../_shared/evolution-send.ts";
import { resolveInstanceToken } from "../_shared/evolution-instance-token.ts";
import { requireEnv } from "../_shared/validation.ts";

const WORKER = "edge:zapp-send";
const MAX_BODY_CHARS = 8 * 1024;
const MAX_TEXT_CHARS = 65_536;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GROUP_JID_RE = /^[0-9][0-9-]*@g[.]us$/;

export type ZappSendCanal = "contato" | "grupo";

export interface ZappSendPayload {
  canal: ZappSendCanal;
  texto: string;
  chave_idempotencia: string;
  telefone?: string;
  group_id?: string;
  grupo_nome?: string;
  nome_destinatario?: string;
}

export interface ZappSendDeps {
  supabase?: SupabaseClient;
  serviceKey?: string;
  fetch?: (url: string, options: RequestInit) => Promise<Response>;
  /** Injeção do teste: leitura do segredo do cron (Vault, via RPC). */
  readVaultSecret?: () => Promise<string | null>;
  /** Injeção do teste: env do provedor. Ausente = lê Deno.env. */
  env?: { evolutionUrl: string; evolutionKey: string };
}

export type ParseResult =
  | { ok: true; payload: ZappSendPayload }
  | { ok: false; code: string; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textoDe(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Telefone em dígitos E.164 sem "+". Número nacional (10/11 dígitos) ganha o
 * 55 na frente; qualquer coisa fora de 8..15 dígitos é recusada ANTES da fila,
 * pela mesma regra do `claim_outbound_message` (telefone inválido na fila
 * ficaria preso para sempre).
 */
export function normalizeDestinationPhone(raw: string): string | null {
  const digitos = raw.replace(/\D/g, "");
  if (!digitos) return null;
  const completo = digitos.length === 10 || digitos.length === 11 ? `55${digitos}` : digitos;
  return /^[0-9]{8,15}$/.test(completo) ? completo : null;
}

/** Valida o corpo antes de qualquer acesso a banco ou rede. */
export function parseZappSendPayload(body: unknown): ParseResult {
  if (!isRecord(body)) {
    return { ok: false, code: "invalid_payload", error: "corpo precisa ser um objeto JSON" };
  }

  const canal = textoDe(body.canal);
  if (canal !== "contato" && canal !== "grupo") {
    return { ok: false, code: "invalid_payload", error: 'canal precisa ser "contato" ou "grupo"' };
  }

  const texto = typeof body.texto === "string" ? body.texto : "";
  if (!texto.trim()) {
    return { ok: false, code: "invalid_payload", error: "texto vazio" };
  }
  if (texto.length > MAX_TEXT_CHARS) {
    return { ok: false, code: "invalid_payload", error: `texto com ${texto.length} caracteres excede o limite` };
  }

  const chave = textoDe(body.chave_idempotencia).toLowerCase();
  if (!UUID_RE.test(chave)) {
    return { ok: false, code: "invalid_payload", error: "chave_idempotencia precisa ser um UUID" };
  }

  const nome = textoDe(body.nome_destinatario);

  if (canal === "contato") {
    const telefone = normalizeDestinationPhone(textoDe(body.telefone));
    if (!telefone) {
      return { ok: false, code: "invalid_phone", error: "telefone ausente ou inválido" };
    }
    return { ok: true, payload: { canal, texto, chave_idempotencia: chave, telefone, ...(nome ? { nome_destinatario: nome } : {}) } };
  }

  const groupId = textoDe(body.group_id);
  const grupoNome = textoDe(body.grupo_nome);
  if (groupId && !GROUP_JID_RE.test(groupId)) {
    return { ok: false, code: "invalid_payload", error: "group_id precisa ser um JID de grupo (...@g.us)" };
  }
  if (!groupId && !grupoNome) {
    return { ok: false, code: "invalid_payload", error: "informe group_id ou grupo_nome" };
  }
  return {
    ok: true,
    payload: {
      canal,
      texto,
      chave_idempotencia: chave,
      ...(groupId ? { group_id: groupId } : {}),
      ...(grupoNome ? { grupo_nome: grupoNome } : {}),
    },
  };
}

interface ConnectionRow {
  id: string;
  instance_id: string;
  created_by: string | null;
}

/** Conexão conectada por onde o WhatsApp da Promo sai: a padrão, senão a PRINCIPAL. */
async function resolveConnection(supabase: SupabaseClient): Promise<ConnectionRow | null> {
  const { data: padrao } = await supabase
    .from("whatsapp_connections")
    .select("id, instance_id, created_by")
    .eq("is_default", true)
    .eq("status", "connected")
    .not("instance_id", "is", null)
    .maybeSingle();
  if (typeof padrao?.instance_id === "string" && padrao.instance_id) return padrao as ConnectionRow;

  const { data: principal } = await supabase
    .from("whatsapp_connections")
    .select("id, instance_id, created_by")
    .eq("name", "PRINCIPAL")
    .eq("status", "connected")
    .not("instance_id", "is", null)
    .maybeSingle();
  if (typeof principal?.instance_id === "string" && principal.instance_id) return principal as ConnectionRow;
  return null;
}

/**
 * Perfil que assina a mensagem (agent_id da fila). Preferência: quem criou a
 * conexão, se ainda ativo; senão o admin ativo mais antigo. Sem perfil ativo a
 * mensagem não entra na fila (`active_profile_not_found` é a regra do claim).
 */
async function resolveAgentProfile(supabase: SupabaseClient, createdBy: string | null): Promise<string | null> {
  if (createdBy) {
    const { data: dono } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_id", createdBy)
      .eq("is_active", true)
      .maybeSingle();
    if (typeof dono?.id === "string") return dono.id;
  }
  const { data: admin } = await supabase
    .from("profiles")
    .select("id")
    .eq("is_active", true)
    .eq("role", "admin")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return typeof admin?.id === "string" ? admin.id : null;
}

/** Contato do telefone na conexão; cria quando ainda não existe. */
async function resolveContactId(
  supabase: SupabaseClient,
  connectionId: string,
  telefone: string,
  nome: string | undefined,
): Promise<string | null> {
  const busca = () => supabase
    .from("contacts")
    .select("id")
    .eq("phone", telefone)
    .eq("whatsapp_connection_id", connectionId)
    .maybeSingle();

  const { data: existente } = await busca();
  if (typeof existente?.id === "string") return existente.id;

  const { data: criado, error } = await supabase
    .from("contacts")
    .insert({ phone: telefone, name: nome ?? telefone, whatsapp_connection_id: connectionId })
    .select("id")
    .maybeSingle();
  if (!error && typeof criado?.id === "string") return criado.id;

  // 23505 = outra chamada criou o mesmo contato entre a busca e o insert.
  if (error?.code === "23505") {
    const { data: repetido } = await busca();
    if (typeof repetido?.id === "string") return repetido.id;
  }
  return null;
}

interface GroupRow {
  id: string;
  group_id: string;
}

/** Grupo do Zapp por JID ou por nome (nome é o que o humano sabe, JID é o que envia). */
async function resolveGroup(supabase: SupabaseClient, payload: ZappSendPayload): Promise<GroupRow | null> {
  const selecionar = "id, group_id";
  if (payload.group_id) {
    const { data } = await supabase
      .from("whatsapp_groups")
      .select(selecionar)
      .eq("group_id", payload.group_id)
      .maybeSingle();
    if (typeof data?.group_id === "string") return data as GroupRow;
    return null;
  }
  const { data } = await supabase
    .from("whatsapp_groups")
    .select(selecionar)
    .ilike("name", payload.grupo_nome ?? "")
    .limit(1)
    .maybeSingle();
  return typeof data?.group_id === "string" ? (data as GroupRow) : null;
}

type ClaimRow = {
  message_id: string;
  content: string | null;
  whatsapp_instance_name: string | null;
  contact_phone: string | null;
  claim_token: string | null;
};

function primeiro<T>(data: unknown): T | null {
  const linha = Array.isArray(data) ? data[0] : data;
  return isRecord(linha) ? (linha as T) : null;
}

function falha(req: Request, status: number, code: string, error: string): Response {
  return new Response(JSON.stringify({ ok: false, code, error }), {
    status,
    headers: { ...HEADERS_DO_CHAMADOR(req), "Content-Type": "application/json" },
  });
}

/** CORS igual ao do bootEdge (o chamador é servidor, mas o preflight existe). */
function HEADERS_DO_CHAMADOR(req: Request): Record<string, string> {
  return { "Access-Control-Allow-Origin": req.headers.get("origin") ?? "*" };
}

export async function handleZappSend(req: Request, deps: ZappSendDeps = {}): Promise<Response> {
  const { cors, supabase, serviceKey } = bootEdge<SupabaseClient>(req, {
    fnName: "zapp-send",
    injected: { supabase: deps.supabase, serviceKey: deps.serviceKey },
    makeClient: () => createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY")),
  });
  if (cors) return cors;

  const headers = { ...HEADERS_DO_CHAMADOR(req), "Content-Type": "application/json" };

  try {
    // Credencial de máquina (x-cron-secret do Vault) ou service_role. JWT de
    // usuário NÃO libera: esta edge manda WhatsApp em nome da empresa, não de
    // um atendente.
    const readVaultSecret = deps.readVaultSecret ?? (async (): Promise<string | null> => {
      const { data, error } = await supabase.rpc("get_zapp_send_cron_secret");
      return !error && typeof data === "string" && data.length > 0 ? data : null;
    });

    const cronSecret = req.headers.get("x-cron-secret") ?? "";
    const vaultSecret = cronSecret ? await readVaultSecret() : null;
    const cronAutorizado = cronSecret.length > 0 && typeof vaultSecret === "string" && vaultSecret.length > 0
      && timingSafeStringEqual(cronSecret, vaultSecret);
    const bearer = req.headers.get("Authorization")?.startsWith("Bearer ")
      ? req.headers.get("Authorization")!.slice(7)
      : "";
    const serviceAutorizado = serviceKey.length > 0 && bearer.length > 0 && timingSafeStringEqual(bearer, serviceKey);
    if (!cronAutorizado && !serviceAutorizado) return unauthorizedResponse(headers);

    if (req.method !== "POST") {
      return falha(req, 405, "invalid_payload", "use POST");
    }

    const bruto = await req.text();
    if (bruto.length > MAX_BODY_CHARS) {
      return falha(req, 413, "invalid_payload", "corpo maior que 8 KB");
    }

    let corpo: unknown;
    try {
      corpo = bruto ? JSON.parse(bruto) : null;
    } catch {
      return falha(req, 400, "invalid_payload", "JSON inválido");
    }

    const parsed = parseZappSendPayload(corpo);
    if (!parsed.ok) {
      return falha(req, 400, parsed.code, parsed.error);
    }
    const payload = parsed.payload;

    const connection = await resolveConnection(supabase);
    if (!connection) {
      return falha(req, 503, "connection_unavailable", "nenhuma conexão WhatsApp conectada");
    }

    const agentId = await resolveAgentProfile(supabase, connection.created_by);
    if (!agentId) {
      return falha(req, 503, "no_active_profile", "nenhum perfil ativo para assinar a mensagem");
    }

    let contactId: string | null = null;
    let groupRow: GroupRow | null = null;
    if (payload.canal === "contato") {
      contactId = await resolveContactId(supabase, connection.id, payload.telefone!, payload.nome_destinatario);
      if (!contactId) {
        return falha(req, 422, "internal_error", "não foi possível resolver o contato do telefone");
      }
    } else {
      groupRow = await resolveGroup(supabase, payload);
      if (!groupRow) {
        return falha(req, 404, "group_not_found", "grupo não encontrado no Zapp");
      }
    }

    // 1) Fila: a mesma linha que um atendente cria ao apertar enviar. O UNIQUE
    // de client_message_id transforma repetição da chave em duplicata (23505).
    const { data: enfileirada, error: enqueueErr } = await supabase
      .from("messages")
      .insert({
        contact_id: contactId,
        whatsapp_group_id: groupRow?.id ?? null,
        whatsapp_connection_id: connection.id,
        agent_id: agentId,
        sender: "agent",
        content: payload.texto,
        message_type: "text",
        is_read: true,
        status: "sending",
        status_updated_at: new Date().toISOString(),
        client_message_id: payload.chave_idempotencia,
      })
      .select("id")
      .maybeSingle();

    const messageId = typeof enfileirada?.id === "string" ? enfileirada.id : null;

    if (enqueueErr) {
      if (enqueueErr.code !== "23505") {
        console.error("[zapp-send] enqueue falhou:", enqueueErr.code, enqueueErr.message);
        return falha(req, 500, "internal_error", "não foi possível enfileirar a mensagem");
      }
      // Mesma chave já usada: devolve o estado da mensagem original, sem reenviar.
      const filtro = contactId
        ? supabase.from("messages").select("id, status, external_id").eq("contact_id", contactId)
        : supabase.from("messages").select("id, status, external_id").eq("whatsapp_group_id", groupRow!.id);
      const { data: original } = await filtro
        .eq("client_message_id", payload.chave_idempotencia)
        .maybeSingle();
      if (typeof original?.id === "string") {
        return new Response(JSON.stringify({
          ok: true,
          canal: payload.canal,
          message_id: original.id,
          external_id: original.external_id ?? null,
          status: original.status ?? null,
          dedupe: true,
        }), { status: 200, headers });
      }
      return falha(req, 409, "internal_error", "chave de idempotência reutilizada com outro destino");
    }

    if (!messageId) {
      return falha(req, 500, "internal_error", "enqueue não devolveu o id da mensagem");
    }

    // 2) Claim canônico: reserva a linha, resolve conexão e destino (telefone ou
    // JID do grupo) e devolve o texto autorizado.
    const { data: claimedData, error: claimErr } = await supabase.rpc("claim_outbound_message", {
      p_message_id: messageId,
      p_agent_id: agentId,
      p_worker: WORKER,
      p_lease_seconds: 90,
    });
    const claim = primeiro<ClaimRow>(claimedData);
    if (claimErr || !claim?.claim_token || !claim.whatsapp_instance_name || !claim.contact_phone || !claim.content) {
      console.error("[zapp-send] claim falhou:", claimErr?.message ?? "sem linha clamável", messageId);
      return falha(req, 503, "not_claimable", "mensagem não pôde ser reservada para envio");
    }

    // 3) Provedor — token da instância da PRÓPRIA conexão (fail-closed).
    let evolutionUrl = deps.env?.evolutionUrl ?? Deno.env.get("EVOLUTION_API_URL") ?? "";
    while (evolutionUrl.endsWith("/")) evolutionUrl = evolutionUrl.slice(0, -1);
    const evolutionKey = deps.env?.evolutionKey ?? Deno.env.get("EVOLUTION_API_KEY") ?? "";
    if (!evolutionUrl || !evolutionKey) {
      console.error("[zapp-send] EVOLUTION_API_URL/KEY ausentes");
      await falharClaim(supabase, messageId, claim.claim_token, false);
      return falha(req, 503, "provider_unavailable", "provedor de WhatsApp não configurado");
    }

    const instanceToken = await resolveInstanceToken(supabase, claim.whatsapp_instance_name);
    const fetcher = deps.fetch ?? ((url: string, options: RequestInit) => fetch(url, options));

    let resposta: Response;
    try {
      resposta = await evoFetch(
        evolutionUrl,
        evolutionKey,
        `/message/sendText/${claim.whatsapp_instance_name}`,
        { number: claim.contact_phone, text: claim.content },
        fetcher,
        "POST",
        undefined,
        instanceToken ?? undefined,
      );
    } catch (err) {
      // Rede/timeout: o efeito é INCERTO — a mensagem pode ter saído.
      console.error("[zapp-send] envio lançou:", err instanceof Error ? err.message : String(err));
      await falharClaim(supabase, messageId, claim.claim_token, false);
      return falha(req, 502, "provider_unreachable", "provedor não respondeu; entrega incerta");
    }

    const corpoProvedor = await resposta.text();
    let dadosProvedor: unknown = null;
    try {
      dadosProvedor = corpoProvedor ? JSON.parse(corpoProvedor) : null;
    } catch {
      dadosProvedor = null;
    }

    if (!resposta.ok) {
      const retentavel = resposta.status >= 500 || resposta.status === 429;
      await falharClaim(supabase, messageId, claim.claim_token, retentavel);
      const tokenAusente = resposta.status === 400 && corpoProvedor.includes("instance token");
      console.error("[zapp-send] provedor recusou:", resposta.status, messageId);
      return falha(
        req,
        retentavel ? 503 : 502,
        tokenAusente ? "instance_token_missing" : "provider_rejected",
        tokenAusente ? "instância sem token cadastrado" : "provedor recusou o envio",
      );
    }

    const externalId = extractMessageId(dadosProvedor);
    if (!externalId || externalId.length > 512) {
      // Provedor aceitou sem id: pode ter saído. Fecha a linha como falha
      // definitiva e devolve ambiguidade explícita ao chamador.
      await falharClaim(supabase, messageId, claim.claim_token, false);
      console.error("[zapp-send] provedor sem id — efeito incerto:", messageId);
      return falha(req, 502, "provider_no_id", "provedor aceitou sem id; entrega incerta");
    }

    const { data: concluida, error: completeErr } = await supabase.rpc("complete_outbound_message", {
      p_message_id: messageId,
      p_claim_token: claim.claim_token,
      p_external_id: externalId,
      p_delivery_status: "sent",
    });
    const linha = primeiro<{ id: string; status: string }>(concluida);
    if (completeErr || typeof linha?.id !== "string") {
      console.error("[zapp-send] recibo não persistido:", completeErr?.message ?? "sem retorno", messageId);
      return falha(req, 502, "provider_no_id", "mensagem saiu, mas o recibo não foi gravado");
    }

    return new Response(JSON.stringify({
      ok: true,
      canal: payload.canal,
      message_id: messageId,
      external_id: externalId,
      status: linha.status ?? "sent",
    }), { status: 200, headers });
  } catch (err) {
    console.error("[zapp-send] erro inesperado:", err instanceof Error ? err.message : String(err));
    return falha(req, 500, "internal_error", "erro ao enviar a mensagem");
  }
}

/** Libera/termina a linha claimada. Falha aqui não muda a resposta ao chamador. */
async function falharClaim(
  supabase: SupabaseClient,
  messageId: string,
  claimToken: string,
  retentavel: boolean,
): Promise<void> {
  const { error } = await supabase.rpc("fail_outbound_message", {
    p_message_id: messageId,
    p_claim_token: claimToken,
    p_retryable: retentavel,
  });
  if (error) console.error("[zapp-send] fail_outbound_message:", error.code, error.message);
}

if (import.meta.main) {
  Deno.serve((req) => handleZappSend(req));
}