/**
 * L-04 — TICK do motor de fluxos do Chatbot.
 *
 * O motor roda dentro do webhook quando chega mensagem (gatilho natural). Este
 * endpoint existe para o que o webhook não consegue acordar: execução pausada
 * num nó AGUARDAR cujo prazo venceu sem o contato escrever nada. Sem ele, todo
 * fluxo com espera ficaria parado para sempre — foi por isso que a coluna
 * `chatbot_executions.resume_at` nasce nesta entrega junto com o cron
 * `chatbot-engine-resume`.
 *
 * Credencial: `x-cron-secret` do Vault (`get_chatbot_engine_cron_secret()`) ou
 * usuário autenticado. O mesmo formato das outras edges de cron.
 *
 * `POST { flowId, contactId, message? }` executa um fluxo `webhook` a pedido de
 * outro sistema (segundo gatilho que só o servidor pode acordar).
 */

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { isAuthorizedCronOrUser, unauthorizedResponse } from "../_shared/cron-secret-auth.ts";
import { bootEdge, requireEnv, type EdgeInjected } from "../_shared/edge-boot.ts";
import { jsonResponse } from "../_shared/validation.ts";
import {
  executarFluxoPorGatilhoExterno,
  resumeExpiredExecutions,
  type ChatbotEngineDeps,
} from "../_shared/chatbot-engine-runtime.ts";
import {
  enviarRespostaDoBot,
  transferirParaHumanoSeObrigatorio,
} from "../_shared/evolution-webhook-messages.ts";
import type { EvolutionDbClient } from "../_shared/evolution-types.ts";

/** Teto por tick: cron de minuto em minuto não pode virar rajada de mensagens. */
const RESUME_LIMIT = 20;

export async function handleChatbotEngineTick(
  req: Request,
  _injected?: EdgeInjected<SupabaseClient>,
): Promise<Response> {
  const { cors, log, headers, supabase, serviceKey } = bootEdge<SupabaseClient>(req, {
    fnName: "chatbot-engine",
    injected: _injected,
    makeClient: () => createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY")),
  });
  if (cors) return cors;

  try {
    const authorized = await isAuthorizedCronOrUser(req, supabase, {
      serviceKey,
      readVaultSecret: async () => {
        const { data, error } = await supabase.rpc("get_chatbot_engine_cron_secret");
        return !error && typeof data === "string" ? data : null;
      },
    });
    if (!authorized) return unauthorizedResponse(headers);

    const db = supabase as unknown as EvolutionDbClient;
    const deps: ChatbotEngineDeps = {
      sendText: (envio) => enviarRespostaDoBot(db, envio),
      transfer: (pedido) => transferirParaHumanoSeObrigatorio(db, pedido),
    };

    // Gatilho externo: outro sistema pede a execução de um fluxo `webhook`.
    if (req.method === "POST") {
      const corpo = await req.json().catch(() => null) as Record<string, unknown> | null;
      const flowId = typeof corpo?.flowId === "string" ? corpo.flowId : "";
      const contactId = typeof corpo?.contactId === "string" ? corpo.contactId : "";
      const message = typeof corpo?.message === "string" ? corpo.message : "";
      if (!flowId || !contactId) {
        return jsonResponse({ success: false, error: "flowId_and_contactId_required" }, 400, req);
      }
      const { data: contato, error: contatoErr } = await supabase.from("contacts")
        .select("id, whatsapp_connection_id")
        .eq("id", contactId)
        .maybeSingle();
      const connectionId = typeof contato?.whatsapp_connection_id === "string"
        ? contato.whatsapp_connection_id
        : "";
      if (contatoErr || !connectionId) {
        return jsonResponse({ success: false, error: "contact_without_connection" }, 400, req);
      }
      const saida = await executarFluxoPorGatilhoExterno(db, deps, { flowId, contactId, connectionId, message });
      log.done(saida.executado ? 200 : 409, { flowId, status: saida.status });
      return jsonResponse({ success: saida.executado, ...saida }, saida.executado ? 200 : 409, req);
    }

    const retomadas = await resumeExpiredExecutions(db, deps, RESUME_LIMIT);
    log.done(200, { resumed: retomadas });
    return jsonResponse({ success: true, resumed: retomadas }, 200, req);
  } catch (err) {
    log.error("chatbot-engine tick falhou", { motivo: err instanceof Error ? err.message : String(err) });
    return jsonResponse({ success: false, error: "tick_failed" }, 500, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleChatbotEngineTick(req));
}
