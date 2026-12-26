/**
 * followup-dispatch — envia os passos vencidos das sequências de follow-up.
 *
 * Chamada pelo cron 'followup-sequences-15min' (run_followup_sequences_tick, pg_net) quando
 * há passo vencido. Sem navegador aberto ninguém chama message-delivery, então a entrega é
 * aqui, no mesmo contrato de saída:
 *   run_followup_sequences (enfileira 1: 'sending' + agent_id) -> claim_outbound_message
 *   -> mark_outbound_post_started -> Evolution -> complete_outbound_message.
 *
 * Um passo por vez: o que não couber no orçamento de tempo nem chega a ser enfileirado e
 * fica para o próximo tick. Sem retry: recusa definitiva vira 'failed'; resultado ambíguo
 * fica em 'sending' e vai para a reconciliação somente-leitura, nunca para reenvio.
 *
 * Autorização: `x-cron-secret` do segredo dedicado do job no Vault ou service key.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { errorResponse, internalErrorResponse, jsonResponse, requireEnv } from "../_shared/validation.ts";
import { authorizeCronOrUser, forbiddenResponse, unauthorizedResponse } from "../_shared/cron-secret-auth.ts";
import { bootEdge, type EdgeInjected } from "../_shared/edge-boot.ts";
import { evoFetch, extractMessageId } from "../_shared/evolution-send.ts";
import { resolveInstanceToken } from "../_shared/evolution-instance-token.ts";
import { AUTO_PAUSE_MINUTES, AUTO_PAUSE_REASON } from "../_shared/instance-pause-actions.ts";
import { EFFECT_MESSAGE_SEND, enqueueEffectReconcile } from "../_shared/effect-reconcile.ts";

export const FOLLOWUP_WORKER = "edge:followup-dispatch";
export const FOLLOWUP_BATCH_LIMIT = 40;
const SEND_TIMEOUT_MS = 10_000;
export const FOLLOWUP_WALL_BUDGET_MS = 90_000;

interface Queued {
  message_id: string;
  agent_id: string;
}

interface Tick {
  enviados?: number;
  concluidos?: number;
  adiados?: number;
  cancelados?: number;
  falhas?: number;
  mensagens?: Queued[];
}

interface Claim {
  claim_token: string;
  content: string;
  contact_phone: string;
  whatsapp_instance_name: string;
}

function errorReason(err: unknown): string {
  if (err instanceof Error) return err.message;
  const message = (err as { message?: unknown } | null)?.message;
  return typeof message === "string" ? message : String(err);
}

export async function handleFollowupDispatch(
  req: Request,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  injected?: EdgeInjected<any>,
  /** Relógio injetável (teste do orçamento de tempo). */
  now: () => number = Date.now,
): Promise<Response> {
  const { cors, log, headers, supabase, serviceKey } = bootEdge<SupabaseClient>(req, {
    fnName: "followup-dispatch",
    injected,
    makeClient: () => createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY")),
  });
  if (cors) return cors;

  try {
    const authz = await authorizeCronOrUser(req, supabase, {
      serviceKey,
      readVaultSecret: async () => {
        const { data, error } = await supabase.rpc("get_followup_dispatch_cron_secret");
        return !error && typeof data === "string" && data.length > 0 ? data : null;
      },
      // Não há tela que dispare o envio: usuário logado nenhum passa.
      isUserPrivileged: () => Promise.resolve(false),
    });
    if (!authz.ok) return authz.status === 403 ? forbiddenResponse(headers) : unauthorizedResponse(headers);

    const evolutionUrl = requireEnv("EVOLUTION_API_URL").replace(/\/+$/, "");
    const evolutionKey = requireEnv("EVOLUTION_API_KEY");

    const reconcile = async (messageId: string, externalId: string | null): Promise<void> => {
      try {
        await enqueueEffectReconcile({
          supabase,
          effect: EFFECT_MESSAGE_SEND,
          sourceTable: "messages",
          sourceId: messageId,
          externalId,
        });
      } catch (err) {
        log.error("Falha ao enfileirar a reconciliacao", { messageId, error: errorReason(err) });
      }
    };

    const deliver = async ({ message_id, agent_id }: Queued): Promise<boolean> => {
      const { data: rows, error: claimError } = await supabase.rpc("claim_outbound_message", {
        p_message_id: message_id,
        p_agent_id: agent_id,
        p_worker: FOLLOWUP_WORKER,
        p_lease_seconds: 90,
      });
      const claim = (Array.isArray(rows) ? rows[0] : rows) as Claim | null | undefined;
      if (claimError || !claim?.claim_token) {
        // Fica em 'sending' sem tentativa: a varredura a marca 'failed' (nunca_despachada).
        log.warn("Follow-up sem claim", { messageId: message_id, error: claimError ? errorReason(claimError) : null });
        return false;
      }

      const failClaim = async (): Promise<void> => {
        const { error } = await supabase.rpc("fail_outbound_message", {
          p_message_id: message_id,
          p_claim_token: claim.claim_token,
          p_retryable: false,
        });
        if (error) log.error("fail_outbound_message", { messageId: message_id, error: errorReason(error) });
      };

      let posted = false;
      let externalId: string | null = null;
      try {
        const instanceToken = await resolveInstanceToken(supabase, claim.whatsapp_instance_name) ?? undefined;
        const { error: markError } = await supabase.rpc("mark_outbound_post_started", {
          p_message_id: message_id,
          p_claim_token: claim.claim_token,
        });
        if (markError) {
          await failClaim();
          log.error("mark_outbound_post_started", { messageId: message_id, error: errorReason(markError) });
          return false;
        }

        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), SEND_TIMEOUT_MS);
        let response: Response;
        let raw: string;
        try {
          posted = true;
          response = await evoFetch(
            evolutionUrl,
            evolutionKey,
            `/message/sendText/${claim.whatsapp_instance_name}`,
            { number: claim.contact_phone, text: claim.content, delay: 0 },
            undefined,
            undefined,
            abort.signal,
            instanceToken,
          );
          raw = await response.text();
        } finally {
          clearTimeout(timer);
        }

        if (!response.ok) {
          log.warn("Provedor recusou o follow-up", { messageId: message_id, status: response.status });
          if (response.status === 429) {
            const { error } = await supabase.rpc("auto_pause_instance", {
              p_instance: claim.whatsapp_instance_name,
              p_minutes: AUTO_PAUSE_MINUTES,
              p_reason: AUTO_PAUSE_REASON,
            });
            if (error) log.warn("auto_pause_instance", { error: errorReason(error) });
          }
          // 408/425/5xx: o provedor pode ter processado.
          if (response.status >= 500 || response.status === 408 || response.status === 425) {
            await reconcile(message_id, null);
          } else {
            await failClaim();
          }
          return false;
        }

        let providerData: unknown = null;
        try { providerData = raw ? JSON.parse(raw) : null; } catch { /* corpo inválido = sem id */ }
        externalId = extractMessageId(providerData) ?? null;
        if (!externalId || externalId.length > 512) {
          await reconcile(message_id, null);
          return false;
        }
        const { error: completeError } = await supabase.rpc("complete_outbound_message", {
          p_message_id: message_id,
          p_claim_token: claim.claim_token,
          p_external_id: externalId,
          p_delivery_status: "sent",
        });
        if (completeError) {
          log.error("complete_outbound_message", { messageId: message_id, error: errorReason(completeError) });
          await reconcile(message_id, externalId);
          return false;
        }
        return true;
      } catch (err) {
        log.warn("Envio do follow-up falhou", { messageId: message_id, error: errorReason(err) });
        if (posted) await reconcile(message_id, externalId);
        else await failClaim();
        return false;
      }
    };

    let sent = 0;
    let failed = 0;
    let deferred = 0;
    let cancelled = 0;
    const startedAt = now();

    for (let i = 0; i < FOLLOWUP_BATCH_LIMIT && now() - startedAt < FOLLOWUP_WALL_BUDGET_MS; i++) {
      const { data, error } = await supabase.rpc("run_followup_sequences", { p_limit: 1 });
      if (error) {
        log.error("run_followup_sequences", { error: errorReason(error) });
        return errorResponse("Failed to run follow-up sequences", 500, req);
      }
      const tick = (data ?? {}) as Tick;
      const processed = (tick.enviados ?? 0) + (tick.concluidos ?? 0) + (tick.adiados ?? 0) +
        (tick.cancelados ?? 0) + (tick.falhas ?? 0);
      if (processed === 0) break;
      deferred += tick.adiados ?? 0;
      cancelled += tick.cancelados ?? 0;
      failed += tick.falhas ?? 0;
      for (const queued of tick.mensagens ?? []) {
        if (await deliver(queued)) sent++;
        else failed++;
      }
    }

    log.done(200, { sent, failed, deferred, cancelled });
    return jsonResponse({ sent, failed, deferred, cancelled }, 200, req);
  } catch (error) {
    log.error("Unexpected error", { error: errorReason(error) });
    return internalErrorResponse(error, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleFollowupDispatch(req));
}
