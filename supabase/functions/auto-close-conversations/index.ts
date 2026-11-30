/**
 * auto-close-conversations — encerra conversas inativas conforme `auto_close_config`.
 *
 * R2-API-022 (P1): antes desta correção a rotina selecionava e modificava contatos
 * globalmente com service role, sem segredo de cron nem usuário autorizado — qualquer
 * chamador admitido pelo gateway podia antecipar o encerramento global.
 *
 * Contrato de autorização (decisão de decomposição 2026-10-04):
 *   - Preflight CORS continua livre (`handleCors`).
 *   - A autorização acontece ANTES de qualquer parse/configuração, scan global,
 *     insert ou update. O cliente service role é criado antes do gate (como em
 *     `send-scheduled-report`), mas só para o fallback de leitura do cron secret
 *     dedicado no Vault abaixo — nenhum `.from()` roda antes de autorizar.
 *   - Execução automática (cron): header dedicado `x-cron-secret` válido contra
 *     `CRON_SECRET` (env, compartilhado do projeto) OU o segredo DEDICADO deste job
 *     no Vault (`auto_close_conversations_cron_secret`, RPC SECURITY DEFINER
 *     `get_auto_close_conversations_cron_secret`, PK-22) — ambos comparados em tempo
 *     constante. O Vault é checado SEMPRE que há header, não só quando `CRON_SECRET`
 *     está vazio, porque este job sempre manda o segredo do Vault, nunca o
 *     `CRON_SECRET` compartilhado (ver nota em `authorizeCaller`). Nenhum dos dois
 *     configurado/batendo NÃO habilita o caminho do cron (fail-closed).
 *   - Execução manual: JWT válido de admin/supervisor, verificado pela RPC canônica
 *     `is_admin_or_supervisor`.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { handleCors, jsonResponse, errorResponse, internalErrorResponse, Logger } from "../_shared/validation.ts";
import { timingSafeEqual } from "../_shared/hmac-validation.ts";

/** Header dedicado da credencial de máquina do cron. */
export const CRON_SECRET_HEADER = "x-cron-secret";
/** Env que habilita o caminho do cron; vazio/ausente = cron desligado (fail-closed). */
export const CRON_SECRET_ENV = "CRON_SECRET";

/** Seam de teste: tudo que o handler precisa do mundo externo pode ser injetado. */
export interface AutoCloseInjected {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase?: any; // client service role (criado antes do gate só p/ fallback do cron secret no Vault; scan/insert/update só após autorizar)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  authClient?: any; // client anon p/ verificar JWT + papel (getUser + rpc)
  cronSecret?: string; // valor de CRON_SECRET (teste)
  env?: (key: string) => string | undefined;
  now?: Date;
}

type AuthzResult = { ok: true } | { ok: false; status: number; message: string };

/** Texto curto do erro devolvido pelo PostgREST, para log e relatório. */
function errorReason(err: unknown): string {
  if (err instanceof Error) return err.message;
  const message = (err as { message?: unknown } | null)?.message;
  return typeof message === "string" ? message : String(err);
}

/**
 * Autoriza o chamador: cron com `x-cron-secret` válido OU admin/supervisor por JWT.
 * Qualquer outra coisa devolve a negação (401/403) sem tocar o banco.
 */
async function authorizeCaller(
  req: Request,
  opts: {
    cronSecret: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    authClient?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    supabase?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    makeAuthClient: (authHeader: string) => any;
  },
): Promise<AuthzResult> {
  const cronHeader = req.headers.get(CRON_SECRET_HEADER);

  // Caminho do cron: header dedicado presente (não-vazio) → compara em tempo constante.
  if (cronHeader) {
    // 1) CRON_SECRET (env) compartilhado do projeto, quando configurado.
    if (opts.cronSecret.length > 0 && timingSafeEqual(cronHeader, opts.cronSecret)) return { ok: true };

    // 2) PK-22: segredo DEDICADO deste job no Vault (RPC SECURITY DEFINER). Checado
    // SEMPRE que há header — não só quando `CRON_SECRET` (env) está vazio: esse job
    // nunca manda o valor de `CRON_SECRET`, só o do Vault, então "cair" para o Vault
    // apenas na ausência do env deixaria o cron 401 para sempre caso `CRON_SECRET`
    // já esteja configurado para outro consumidor (defeito-irmão do DASH-083, achado
    // em `send-scheduled-report`, replicado aqui de propósito). Só uma leitura de
    // RPC, sem scan nem efeito, antes de decidir a autorização.
    if (typeof opts.supabase?.rpc === "function") {
      const { data, error } = await opts.supabase.rpc("get_auto_close_conversations_cron_secret");
      const vaultSecret = error ? "" : typeof data === "string" ? data : "";
      if (vaultSecret.length > 0 && timingSafeEqual(cronHeader, vaultSecret)) return { ok: true };
    }

    return { ok: false, status: 401, message: "Unauthorized" };
  }

  // Caminho manual: JWT de admin/supervisor.
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return { ok: false, status: 401, message: "Unauthorized" };
  }
  const token = authHeader.slice(7).trim();
  if (token === "") return { ok: false, status: 401, message: "Unauthorized" };

  const client = opts.authClient ?? opts.makeAuthClient(authHeader);
  const { data: { user }, error } = await client.auth.getUser(token);
  if (error || !user) return { ok: false, status: 401, message: "Unauthorized" };

  const { data: isAdmin, error: roleError } = await client.rpc("is_admin_or_supervisor", { _user_id: user.id });
  if (roleError || !isAdmin) return { ok: false, status: 403, message: "Forbidden" };

  return { ok: true };
}

export async function handleAutoCloseConversations(
  req: Request,
  injected?: AutoCloseInjected,
): Promise<Response> {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const log = new Logger("auto-close-conversations");
  const readEnv = injected?.env ?? ((key: string) => Deno.env.get(key));

  try {
    const supabaseUrl = readEnv("SUPABASE_URL") ?? "";
    const anonKey = readEnv("SUPABASE_ANON_KEY") ?? readEnv("SUPABASE_PUBLISHABLE_KEY") ?? "";
    const serviceKey = readEnv("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const cronSecret = injected?.cronSecret ?? readEnv(CRON_SECRET_ENV) ?? "";

    // ── 0. Cliente service role: criado ANTES do gate só para o fallback de
    // leitura do cron secret dedicado no Vault (padrão send-scheduled-report) —
    // nenhum scan, insert ou update roda aqui; isso só acontece depois de autorizar.
    const supabase = (injected?.supabase ?? createClient(supabaseUrl, serviceKey)) as SupabaseClient;

    // ── 1. AUTORIZAÇÃO — antes de qualquer parse, scan global, insert ou update ──
    const authz = await authorizeCaller(req, {
      cronSecret,
      supabase,
      authClient: injected?.authClient,
      makeAuthClient: (authHeader: string) =>
        createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: authHeader } },
          auth: { persistSession: false },
        }),
    });
    if (!authz.ok) {
      return errorResponse(authz.message, authz.status, req);
    }

    // Get auto-close config
    const { data: config, error: configError } = await supabase
      .from("auto_close_config")
      .select("*")
      .eq("is_enabled", true)
      .maybeSingle();

    if (configError) {
      log.error("Error fetching config", { error: configError.message });
      return errorResponse("Failed to fetch config", 500, req);
    }

    if (!config) {
      return jsonResponse({ message: "Auto-close is disabled", closed: 0 }, 200, req);
    }

    const now = injected?.now ?? new Date();
    const cutoffDate = new Date(now.getTime());
    cutoffDate.setHours(cutoffDate.getHours() - config.inactivity_hours);

    const { data: staleContacts, error: staleError } = await supabase
      .from("contacts")
      .select("id, name, phone, assigned_to")
      .lt("updated_at", cutoffDate.toISOString())
      .not("assigned_to", "is", null)
      .in("conversation_status", ["open", "waiting"])
      .is("deleted_at", null)
      .limit(200);

    if (staleError) {
      log.error("Error finding stale contacts", { error: staleError.message });
      return errorResponse("Failed to query stale contacts", 500, req);
    }

    if (!staleContacts || staleContacts.length === 0) {
      return jsonResponse({ message: "No stale conversations found", closed: 0 }, 200, req);
    }

    let closedCount = 0;
    let failedCount = 0;
    const failures: string[] = [];

    for (const contact of staleContacts) {
      // PK-02: fecha pela RPC canônica — ela é quem atualiza
      // `contacts.conversation_status` para 'resolved' (dentro da mesma
      // transação do insert em `conversation_closures` e `conversation_events`).
      // Se a RPC falhar, não manda despedida nem desatribui: a conversa
      // continua aberta de verdade, sem o app achar que foi encerrada.
      const { error: closureError } = await supabase.rpc("close_conversation_atomic", {
        p_contact_id: contact.id,
        p_client_request_id: crypto.randomUUID(),
        p_close_reason: "inactivity",
        p_outcome: "auto_closed",
      });
      if (closureError) {
        failedCount++;
        failures.push(`${contact.id}: closure: ${errorReason(closureError)}`);
        log.error("Failed to auto-close conversation", {
          contactId: contact.id,
          errors: [`closure: ${errorReason(closureError)}`],
        });
        continue;
      }

      // R2-API-028: cada escrita é conferida. `closed` só sobe quando todas
      // concluem — antes o laço somava encerramento ignorando o `error`.
      const stepErrors: string[] = [];

      if (config.close_message) {
        const { error: messageError } = await supabase.from("messages").insert({
          contact_id: contact.id,
          content: config.close_message,
          sender: "agent",
          message_type: "text",
        });
        if (messageError) stepErrors.push(`message: ${errorReason(messageError)}`);
      }

      const { error: unassignError } = await supabase
        .from("contacts")
        .update({ assigned_to: null })
        .eq("id", contact.id);
      if (unassignError) stepErrors.push(`unassign: ${errorReason(unassignError)}`);

      if (stepErrors.length > 0) {
        failedCount++;
        failures.push(`${contact.id}: ${stepErrors.join("; ")}`);
        log.error("Failed to auto-close conversation", { contactId: contact.id, errors: stepErrors });
        continue;
      }

      closedCount++;
    }

    log.info(`Auto-closed ${closedCount} conversations`, { failed: failedCount });
    log.done(200, { closed: closedCount, failed: failedCount });

    return jsonResponse({
      message: `Auto-closed ${closedCount} conversations`,
      closed: closedCount,
      failed: failedCount,
      errors: failures.slice(0, 10),
    }, 200, req);
  } catch (error) {
    log.error("Unexpected error", { error: error instanceof Error ? error.message : String(error) });
    return internalErrorResponse(error, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleAutoCloseConversations(req));
}
