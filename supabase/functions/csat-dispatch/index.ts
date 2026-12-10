/**
 * csat-dispatch — envia a pesquisa de satisfação (CSAT) dos convites devidos.
 *
 * Fecha o ciclo da L-12 (docs/pendencias/pesquisa-csat-ao-cliente-l12.md):
 *   agendar  -> trigger fn_enqueue_csat_on_closure grava o convite 'scheduled';
 *   ENVIAR   -> esta edge, chamada a cada minuto pelo cron 'csat-dispatch-tick'
 *               (trigger_csat_dispatch, pg_net) ou por admin/supervisor;
 *   capturar -> fn_capture_csat_replies (cron 'csat-reply-capture-tick').
 *
 * Autorização (antes de qualquer leitura/escrita de dados): `x-cron-secret` do segredo
 * DEDICADO do job no Vault (RPC get_csat_dispatch_cron_secret) OU service key OU usuário
 * com papel admin/supervisor — guard compartilhado de _shared/cron-secret-auth.ts. A anon
 * key sozinha não autoriza nada (ela só atravessa o gateway verify_jwt).
 *
 * Ordem do envio (fail-safe, sem reenvio):
 *   1. config `csat_auto_config` (limit 1): desligada ou sem conexão -> não reivindica;
 *   2. conexão `connected`, com instance_id, instância não pausada e token da instância
 *      -> senão não reivindica (os convites esperam, sem se perder; o tick expira o que
 *      passar de 72 h);
 *   3. claim_due_csat_surveys(p_limit) marca 'sent' e devolve o lote (cooldown de 30 dias,
 *      consentimento revogado e contato apagado já resolvidos lá); lote pequeno e orçamento
 *      de tempo: o convite ainda não tentado quando o orçamento acaba volta a 'scheduled';
 *   4. cada convite é enviado UMA vez. O claim já marcou 'sent', então toda falha de envio
 *      (HTTP, rede, telefone inválido) reverte a linha para 'failed' — 'failed' não consome
 *      o cooldown e nunca é reenviado. Sem retry: um POST ambíguo não pode virar duplicata.
 *   5. envio ok -> grava a saída em `messages` (sender 'agent', status 'sent', external_id
 *      do provedor) para aparecer no histórico; o eco do webhook é deduplicado por
 *      external_id.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { errorResponse, internalErrorResponse, jsonResponse, requireEnv } from "../_shared/validation.ts";
import { authorizeCronOrUser, forbiddenResponse, unauthorizedResponse } from "../_shared/cron-secret-auth.ts";
import { bootEdge, type EdgeInjected } from "../_shared/edge-boot.ts";
import { evoFetch, extractMessageId } from "../_shared/evolution-send.ts";
import { resolveInstanceToken } from "../_shared/evolution-instance-token.ts";
import { isInstancePaused } from "../_shared/instance_pause.ts";

/**
 * Convites por passada (o tick roda a cada minuto; o claim aceita até 200). Lote pequeno
 * limita o que fica preso em 'sent' se a edge morrer no meio do envio sequencial.
 */
export const CSAT_BATCH_LIMIT = 10;
/** Teto de espera pelo provedor por envio. */
const SEND_TIMEOUT_MS = 10_000;
/**
 * Orçamento de tempo da passada. Passou disso, o que ainda não foi tentado volta para
 * 'scheduled' (não saiu nada, então não há risco de duplicata) e o próximo tick retoma.
 * Fica abaixo do limite de execução da edge, descontado o pior envio (SEND_TIMEOUT_MS).
 */
export const CSAT_WALL_BUDGET_MS = 90_000;

interface ClaimedSurvey {
  id: string;
  contact_id: string;
  phone: string | null;
  message_text: string | null;
}

/** Texto curto do erro devolvido pelo PostgREST, para log. */
function errorReason(err: unknown): string {
  if (err instanceof Error) return err.message;
  const message = (err as { message?: unknown } | null)?.message;
  return typeof message === "string" ? message : String(err);
}

export async function handleCsatDispatch(
  req: Request,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  injected?: EdgeInjected<any>,
  /** Relógio injetável (teste do orçamento de tempo). */
  now: () => number = Date.now,
): Promise<Response> {
  const { cors, log, headers, supabase: client, serviceKey } = bootEdge<SupabaseClient>(req, {
    fnName: "csat-dispatch",
    injected,
    makeClient: () => createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY")),
  });
  if (cors) return cors;
  const supabase = client;

  try {
    // Os literais das RPCs ficam AQUI de propósito: o guard de catálogo
    // (scripts/db-audit/supabase-usage-guard.mjs) valida cada alvo contra o schema.
    const authz = await authorizeCronOrUser(req, supabase, {
      serviceKey,
      readVaultSecret: async () => {
        const { data, error } = await supabase.rpc("get_csat_dispatch_cron_secret");
        return !error && typeof data === "string" && data.length > 0 ? data : null;
      },
      isUserPrivileged: async (userId) => {
        const { data, error } = await supabase.rpc("is_admin_or_supervisor", { _user_id: userId });
        return !error && data === true;
      },
    });
    if (!authz.ok) return authz.status === 403 ? forbiddenResponse(headers) : unauthorizedResponse(headers);

    // ── 1. Configuração: desligada ou sem conexão = nada a enviar (não reivindica) ──
    const { data: config, error: configError } = await supabase
      .from("csat_auto_config")
      .select("is_enabled, whatsapp_connection_id")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (configError) {
      log.error("Falha ao ler csat_auto_config", { error: errorReason(configError) });
      return errorResponse("Failed to fetch config", 500, req);
    }
    if (!config || config.is_enabled !== true) {
      return jsonResponse({ message: "CSAT automatico desligado", claimed: 0, sent: 0, failed: 0 }, 200, req);
    }
    if (!config.whatsapp_connection_id) {
      log.warn("CSAT ligado sem conexao WhatsApp configurada: convites aguardam");
      return jsonResponse({ message: "Sem conexao configurada", claimed: 0, sent: 0, failed: 0 }, 200, req);
    }

    // ── 2. Conexão apta a enviar ──
    const { data: connection, error: connectionError } = await supabase
      .from("whatsapp_connections")
      .select("id, status, instance_id")
      .eq("id", config.whatsapp_connection_id)
      .maybeSingle();
    if (connectionError) {
      log.error("Falha ao ler a conexao do CSAT", { error: errorReason(connectionError) });
      return errorResponse("Failed to fetch connection", 500, req);
    }
    const instanceId = typeof connection?.instance_id === "string" ? connection.instance_id : "";
    if (!connection || connection.status !== "connected" || instanceId === "") {
      log.warn("Conexao do CSAT indisponivel: convites aguardam", { status: connection?.status ?? null });
      return jsonResponse({ message: "Conexao indisponivel", claimed: 0, sent: 0, failed: 0 }, 200, req);
    }
    if (await isInstancePaused(supabase, instanceId)) {
      log.warn("Instancia do CSAT pausada: convites aguardam");
      return jsonResponse({ message: "Instancia pausada", claimed: 0, sent: 0, failed: 0 }, 200, req);
    }
    const instanceToken = await resolveInstanceToken(supabase, instanceId);
    if (!instanceToken) {
      log.error("Instancia do CSAT sem credencial no Vault: convites aguardam");
      return jsonResponse({ message: "Instancia sem token", claimed: 0, sent: 0, failed: 0 }, 200, req);
    }

    // ── 3. Claim atômico do lote devido (marca 'sent') ──
    const { data: claimedRaw, error: claimError } = await supabase.rpc("claim_due_csat_surveys", {
      p_limit: CSAT_BATCH_LIMIT,
    });
    if (claimError) {
      log.error("Falha no claim de convites CSAT", { error: errorReason(claimError) });
      return errorResponse("Failed to claim surveys", 500, req);
    }
    const claimed = (Array.isArray(claimedRaw) ? claimedRaw : []) as ClaimedSurvey[];
    if (claimed.length === 0) {
      return jsonResponse({ message: "Nenhum convite devido", claimed: 0, sent: 0, failed: 0 }, 200, req);
    }

    const evolutionUrl = requireEnv("EVOLUTION_API_URL");
    const evolutionKey = requireEnv("EVOLUTION_API_KEY");

    // 'failed' não consome o cooldown. O filtro status='sent' só reverte o que o claim marcou.
    const markFailed = async (surveyId: string, reason: string): Promise<void> => {
      const { error } = await supabase
        .from("csat_surveys")
        .update({ status: "failed" })
        .eq("id", surveyId)
        .eq("status", "sent");
      if (error) log.error("Falha ao marcar convite CSAT como failed", { surveyId, error: errorReason(error) });
      log.warn("Convite CSAT nao enviado", { surveyId, reason });
    };

    let sent = 0;
    let failed = 0;
    let released = 0;
    const startedAt = now();

    // ── 4. Envio, um convite por vez, sem retry ──
    for (const [index, survey] of claimed.entries()) {
      if (now() - startedAt >= CSAT_WALL_BUDGET_MS) {
        // Nenhum destes foi tentado: devolve à fila (só o que o claim marcou 'sent').
        const pendingIds = claimed.slice(index).map((c) => c.id);
        const { error } = await supabase
          .from("csat_surveys")
          .update({ status: "scheduled" })
          .in("id", pendingIds)
          .eq("status", "sent");
        if (error) log.error("Falha ao devolver convites CSAT nao tentados", { error: errorReason(error) });
        else released = pendingIds.length;
        log.warn("Orcamento de tempo do CSAT esgotado: convites restantes voltam a scheduled", { released });
        break;
      }
      const text = typeof survey.message_text === "string" ? survey.message_text.trim() : "";
      const number = (survey.phone ?? "").replace(/\D/g, "");
      if (text === "" || number.length < 8) {
        failed++;
        await markFailed(survey.id, text === "" ? "mensagem_vazia" : "telefone_invalido");
        continue;
      }

      let providerMessageId: string | undefined;
      try {
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), SEND_TIMEOUT_MS);
        let response: Response;
        try {
          response = await evoFetch(
            evolutionUrl,
            evolutionKey,
            `/message/sendText/${instanceId}`,
            { number, text, delay: 0 },
            undefined,
            undefined,
            abort.signal,
            instanceToken,
          );
        } finally {
          clearTimeout(timer);
        }
        if (!response.ok) {
          await response.body?.cancel().catch(() => {});
          failed++;
          await markFailed(survey.id, `provedor_http_${response.status}`);
          continue;
        }
        providerMessageId = extractMessageId(await response.json().catch(() => null));
      } catch (err) {
        failed++;
        await markFailed(survey.id, `envio_excecao: ${errorReason(err)}`);
        continue;
      }

      sent++;

      // ── 5. Histórico da conversa (a mensagem já saiu: falha aqui só é logada) ──
      const { error: messageError } = await supabase.from("messages").insert({
        contact_id: survey.contact_id,
        whatsapp_connection_id: config.whatsapp_connection_id,
        content: text,
        message_type: "text",
        sender: "agent",
        status: "sent",
        is_read: true,
        ...(providerMessageId ? { external_id: providerMessageId } : {}),
      });
      if (messageError) {
        log.error("Pesquisa enviada, mas a mensagem nao foi gravada no historico", {
          surveyId: survey.id,
          error: errorReason(messageError),
        });
      }
    }

    log.done(200, { claimed: claimed.length, sent, failed, released });
    return jsonResponse({ message: `CSAT: ${sent} enviadas`, claimed: claimed.length, sent, failed, released }, 200, req);
  } catch (error) {
    log.error("Unexpected error", { error: errorReason(error) });
    return internalErrorResponse(error, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleCsatDispatch(req));
}
