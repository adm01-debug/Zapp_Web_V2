/**
 * Shared guards for AI edge functions:
 *  - Per-user rate limit: cheap in-memory pre-check + AUTHORITATIVE shared counter
 *    (`ai_rate_limit_hit` RPC over `edge_rate_limits`, IA-043)
 *  - Daily quota check based on ai_usage_logs (per user × function)
 *
 * The in-memory limiter is per-isolate and resets on cold start, so it is NEVER
 * the source of truth: it only short-circuits bursts this isolate already saw and
 * spares an RPC round-trip. The authoritative verdict — per user, per organization
 * (when known), per service and per provider — comes from the atomic RPC whose
 * `INSERT ... ON CONFLICT (key) DO UPDATE` runs a single statement in Postgres.
 *
 * Returns a Response on rejection (401/429/503), or null when allowed.
 *
 * REV-RL: falha de infraestrutura do contador compartilhado ou da cota diária
 * FECHA (503), em vez de liberar a chamada. Fail-open só preservava o
 * disponibilidade da IA e, num incidente de banco/RPC, deixava passar tráfego
 * ilimitado para o provedor pago; o custo de recusar é o usuário tentar de novo.
 */ import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { checkRateLimit, errorResponse, getCorsHeaders, requireEnv } from "./validation.ts";
import { enforceAiCapability } from "./ai-feature-flags.ts";
import { QUOTA_ATTEMPT_MAXIMO, STATUS_FORA_DA_QUOTA } from "./ai-usage.ts";
const DEFAULT_PER_USER_PER_MIN = 30;
const DEFAULT_DAILY_QUOTA = 500;
const DEFAULT_SHARED_WINDOW_SECONDS = 60;
/** Cliente de service_role memoizado por isolate (mesmo padrão de _shared/validation.ts). */ function createServiceClient() {
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: {
      persistSession: false
    }
  });
}
let serviceClientPromise = null;
function getServiceClient() {
  if (!serviceClientPromise) {
    serviceClientPromise = Promise.resolve().then(createServiceClient).catch((err)=>{
      serviceClientPromise = null;
      throw err;
    });
  }
  return serviceClientPromise;
}
/** Início determinístico da janela que contém `nowMs` (bucket de `windowSeconds`). */ function windowStart(nowMs, windowSeconds) {
  const bucketMs = Math.max(1, Math.floor(windowSeconds)) * 1000;
  return new Date(Math.floor(nowMs / bucketMs) * bucketMs);
}
/** Chave de escopo (sem a janela): `ai:<escopo>:<função>:<identificador>`. */ export function aiRateLimitScopeKey(scope, functionName, identity) {
  return `ai:${scope}:${functionName}:${identity}`;
}
/**
 * Contador compartilhado e ATÔMICO para uma chave de escopo.
 *
 * Monta a chave final como `<key>:<ISO-do-início-da-janela>` (ex.:
 * `ai:user:ai-proxy:<userId>:2026-10-01T23:13:00.000Z`) e chama a RPC
 * `ai_rate_limit_hit`, cujo `INSERT ... ON CONFLICT (key) DO UPDATE` incrementa o
 * contador em UM único statement no Postgres. A atomicidade não depende de memória
 * local nem do isolate, então clientes distribuídos entre isolates compartilham o
 * mesmo contador (ao contrário do `checkRateLimit` em memória).
 *
 * Lança em erro de infraestrutura: o chamador decide o fallback (o guard de IA
 * falha aberto, como já faz hoje).
 */ export async function sharedRateLimit(opts) {
  const { key, limit } = opts;
  const windowSeconds = opts.windowSeconds > 0 ? Math.floor(opts.windowSeconds) : DEFAULT_SHARED_WINDOW_SECONDS;
  const start = windowStart((opts.now ?? new Date()).getTime(), windowSeconds);
  const windowedKey = `${key}:${start.toISOString()}`;
  const supabase = await getServiceClient();
  const { data, error } = await supabase.rpc("ai_rate_limit_hit", {
    p_key: windowedKey,
    p_window_start: start.toISOString()
  });
  if (error) {
    throw new Error(`ai_rate_limit_hit failed: ${error.message ?? String(error)}`);
  }
  const hits = typeof data === "number" ? data : Number(data);
  if (!Number.isFinite(hits)) {
    throw new Error(`ai_rate_limit_hit returned a non-numeric hit count for ${windowedKey}`);
  }
  return {
    allowed: hits <= limit,
    hits,
    limit
  };
}
/** Escopos aplicáveis à chamada, sem inventar dado ausente (org/serviço/provedor só quando informados). */ export function aiRateLimitTargets(opts, perMin) {
  const limit = opts.sharedPerMinute ?? perMin;
  const targets = [];
  if (opts.userId) {
    targets.push({
      key: aiRateLimitScopeKey("user", opts.functionName, opts.userId),
      limit
    });
  }
  if (opts.organizationId) {
    targets.push({
      key: aiRateLimitScopeKey("org", opts.functionName, opts.organizationId),
      limit
    });
  }
  if (opts.serviceId) {
    targets.push({
      key: aiRateLimitScopeKey("service", opts.functionName, opts.serviceId),
      limit
    });
  }
  if (opts.provider) {
    targets.push({
      key: aiRateLimitScopeKey("provider", opts.functionName, opts.provider),
      limit
    });
  }
  return targets;
}
/**
 * Veredito autoritativo de rate limit para todos os escopos aplicáveis.
 *
 * Falha FECHADO quando a infraestrutura cai: o retorno registra que a decisão
 * veio do caminho local (`source: "local"`) e `allowed: false`, para o guard
 * recusar a chamada em vez de liberar tráfego ilimitado ao provedor pago.
 */ export async function checkSharedAiRateLimits(opts) {
  const windowSeconds = opts.windowSeconds && opts.windowSeconds > 0 ? opts.windowSeconds : DEFAULT_SHARED_WINDOW_SECONDS;
  let last = {
    hits: 0,
    limit: 0
  };
  try {
    for (const target of opts.targets){
      const result = await sharedRateLimit({
        key: target.key,
        limit: target.limit,
        windowSeconds,
        now: opts.now
      });
      last = {
        hits: result.hits,
        limit: result.limit
      };
      if (!result.allowed) {
        return {
          allowed: false,
          source: "shared",
          hits: result.hits,
          limit: result.limit
        };
      }
    }
    return {
      allowed: true,
      source: "shared",
      hits: last.hits,
      limit: last.limit
    };
  } catch (err) {
    console.warn(JSON.stringify({
      level: "warn",
      source: "edge",
      msg: "[ai-guards] contador de rate limit compartilhado indisponivel; chamada recusada (fail-closed)",
      error: err instanceof Error ? err.message : String(err)
    }));
    return {
      allowed: false,
      source: "local",
      hits: last.hits,
      limit: last.limit
    };
  }
}
async function readCapabilityBlock(modality, purpose) {
  const supabase = await getServiceClient();
  const { data, error } = await supabase.rpc("ai_capability_blocked", {
    p_modality: modality,
    p_purpose: purpose
  });
  if (error) throw new Error(error.message);
  return {
    blocked: data === true
  };
}
/** `null` = capacidade liberada; `Response` (503) = capacidade bloqueada por incidente. */ export async function enforceAiCapabilityBlock(opts) {
  const modality = opts.modality && opts.modality.trim() !== "" ? opts.modality.trim() : "text";
  const purpose = opts.purpose && opts.purpose.trim() !== "" ? opts.purpose.trim() : null;
  // Sem finalidade não há chave de capacidade: nada a consultar (e nada a recusar).
  if (purpose === null) return null;
  const read = opts.readBlock ?? readCapabilityBlock;
  let blocked;
  try {
    blocked = (await read(modality, purpose)).blocked === true;
  } catch (err) {
    console.warn(JSON.stringify({
      level: "warn",
      source: "edge",
      msg: "[ai-guards] leitura do bloqueio de capacidade indisponivel; chamada recusada (fail-closed)",
      modality,
      purpose,
      error: err instanceof Error ? err.message : String(err)
    }));
    return errorResponse("Controle de consumo de IA indisponível no momento. Tente novamente em instantes.", 503, opts.req);
  }
  if (!blocked) return null;
  console.warn(JSON.stringify({
    level: "warn",
    source: "edge",
    msg: "[ai-feature-flags] capacidade de IA bloqueada por anomalia de consumo: sem chamada ao provedor",
    modality,
    purpose
  }));
  return new Response(JSON.stringify({
    error: "AI capability blocked",
    code: "AI_CAPABILITY_BLOCKED",
    detail: `Capacidade ${modality}/${purpose} bloqueada por consumo anômalo. A liberação é manual.`,
    modality,
    purpose
  }), {
    status: 503,
    headers: {
      ...getCorsHeaders(opts.req),
      "Content-Type": "application/json"
    }
  });
}
export async function enforceAiGuards(opts) {
  const { functionName, userId, req } = opts;
  if (!userId) return errorResponse("Unauthenticated", 401, req);
  // 0) Kill switch por capacidade (IA-009). ANTES do pré-filtro, do contador
  //    compartilhado e da cota: capacidade desligada não reserva orçamento nem
  //    consome limite. Desliga SÓ o `enabled = false` booleano explícito; chave
  //    AUSENTE vale LIGADA (sem seed, ausência é "o operador não desligou"); erro
  //    de leitura ou valor não booleano FECHAM (fail-closed/503).
  const capability = await enforceAiCapability({
    functionName,
    req
  });
  if (capability) return capability;
  // 0b) Bloqueio por anomalia de consumo (IA-058). Mesmo lugar do kill switch: antes
  //     do contador e da cota, porque capacidade bloqueada não consome limite nem
  //     orçamento. Só a capacidade afetada recusa.
  const bloqueio = await enforceAiCapabilityBlock({
    modality: opts.aiModality ?? "text",
    purpose: opts.aiPurpose ?? null,
    req
  });
  if (bloqueio) return bloqueio;
  const perMin = opts.perUserPerMinute ?? DEFAULT_PER_USER_PER_MIN;
  // 1) Cheap local pre-check (per-isolate). NOT the source of truth: it only
  //    rejects bursts this isolate already saw, sparing an RPC round-trip.
  const rl = checkRateLimit(`ai:user:${functionName}:${userId}`, perMin, 60_000);
  if (!rl.allowed) {
    // The local counter does not expose its exact reset time; errorResponse
    // intentionally omits Retry-After rather than promising a false 60s wait.
    return errorResponse(`Limite de IA por usuário excedido (${perMin}/min). Tente novamente em instantes.`, 429, req);
  }
  // 2) Authoritative shared/atomic limit (edge_rate_limits via ai_rate_limit_hit).
  //    Scoped per user, and per org/service/provider when the caller provides them.
  //    REV-RL: infraestrutura do contador indisponível → recusa (503), não libera.
  const decision = await checkSharedAiRateLimits({
    targets: aiRateLimitTargets(opts, perMin),
    windowSeconds: opts.sharedWindowSeconds,
    functionName
  });
  if (!decision.allowed) {
    // REV-RL: fonte "local" = contador compartilhado indisponível → recusa, não libera.
    if (decision.source === "local") {
      return errorResponse("Controle de uso de IA indisponível no momento. Tente novamente em instantes.", 503, req);
    }
    // Shared-window verdict currently returns hits but not a reset timestamp.
    return errorResponse(`Limite de IA por usuário excedido (${decision.limit}/min). Tente novamente em instantes.`, 429, req);
  }
  // 3) Daily quota via ai_usage_logs (service role). IA-054: conta AÇÕES com
  //    contagem exata no servidor (HEAD, sem baixar linhas — não depende de
  //    max_rows), usando SÓ campos gravados pelo servidor. NÃO agrupa por
  //    request_id: ele vem do header do cliente e repetir o mesmo uuid faria o
  //    dia inteiro valer 1 ação. Fora da conta: status sem chamada ao provedor
  //    (negada, rate limit, orçamento, circuito) e retry da fila (attempt > 1).
  //    A regra é a de `linhaConsomeQuota` (ai-usage.ts).
  const quota = opts.dailyQuota ?? DEFAULT_DAILY_QUOTA;
  try {
    const supabase = await getServiceClient();
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error } = await supabase.from("ai_usage_logs").select("id", {
      count: "exact",
      head: true
    }).eq("user_id", userId).eq("function_name", functionName).gte("created_at", since).not("status", "in", `(${STATUS_FORA_DA_QUOTA.join(",")})`).or(`attempt.is.null,attempt.lte.${QUOTA_ATTEMPT_MAXIMO}`);
    if (error) {
      // REV-RL: sem leitura da cota não há como garantir o teto — recusa (503).
      console.error(JSON.stringify({
        level: "error",
        source: "edge",
        msg: "[ai-guards] leitura da cota diaria indisponivel; chamada recusada (fail-closed)",
        function: functionName,
        error: error.message
      }));
      return errorResponse("Controle de uso de IA indisponível no momento. Tente novamente em instantes.", 503, req);
    }
    if ((count ?? 0) >= quota) {
      // This is a rolling 24-hour quota, so no fixed Retry-After is accurate.
      return errorResponse(`Cota diária de IA excedida (${quota}/dia). Tente novamente mais tarde.`, 429, req);
    }
  } catch (err) {
    // REV-RL: infraestrutura indisponível → recusa (503), nunca libera sem teto.
    console.error(JSON.stringify({
      level: "error",
      source: "edge",
      msg: "[ai-guards] leitura da cota diaria falhou; chamada recusada (fail-closed)",
      function: functionName,
      error: err instanceof Error ? err.message : String(err)
    }));
    return errorResponse("Controle de uso de IA indisponível no momento. Tente novamente em instantes.", 503, req);
  }
  return null;
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDIzLWV2b2x1dGlvbi1zY29wZS9zdXBhYmFzZS9mdW5jdGlvbnMvX3NoYXJlZC9haS1ndWFyZHMudHMiXSwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBTaGFyZWQgZ3VhcmRzIGZvciBBSSBlZGdlIGZ1bmN0aW9uczpcbiAqICAtIFBlci11c2VyIHJhdGUgbGltaXQ6IGNoZWFwIGluLW1lbW9yeSBwcmUtY2hlY2sgKyBBVVRIT1JJVEFUSVZFIHNoYXJlZCBjb3VudGVyXG4gKiAgICAoYGFpX3JhdGVfbGltaXRfaGl0YCBSUEMgb3ZlciBgZWRnZV9yYXRlX2xpbWl0c2AsIElBLTA0MylcbiAqICAtIERhaWx5IHF1b3RhIGNoZWNrIGJhc2VkIG9uIGFpX3VzYWdlX2xvZ3MgKHBlciB1c2VyIMOXIGZ1bmN0aW9uKVxuICpcbiAqIFRoZSBpbi1tZW1vcnkgbGltaXRlciBpcyBwZXItaXNvbGF0ZSBhbmQgcmVzZXRzIG9uIGNvbGQgc3RhcnQsIHNvIGl0IGlzIE5FVkVSXG4gKiB0aGUgc291cmNlIG9mIHRydXRoOiBpdCBvbmx5IHNob3J0LWNpcmN1aXRzIGJ1cnN0cyB0aGlzIGlzb2xhdGUgYWxyZWFkeSBzYXcgYW5kXG4gKiBzcGFyZXMgYW4gUlBDIHJvdW5kLXRyaXAuIFRoZSBhdXRob3JpdGF0aXZlIHZlcmRpY3Qg4oCUIHBlciB1c2VyLCBwZXIgb3JnYW5pemF0aW9uXG4gKiAod2hlbiBrbm93biksIHBlciBzZXJ2aWNlIGFuZCBwZXIgcHJvdmlkZXIg4oCUIGNvbWVzIGZyb20gdGhlIGF0b21pYyBSUEMgd2hvc2VcbiAqIGBJTlNFUlQgLi4uIE9OIENPTkZMSUNUIChrZXkpIERPIFVQREFURWAgcnVucyBhIHNpbmdsZSBzdGF0ZW1lbnQgaW4gUG9zdGdyZXMuXG4gKlxuICogUmV0dXJucyBhIFJlc3BvbnNlIG9uIHJlamVjdGlvbiAoNDAxLzQyOS81MDMpLCBvciBudWxsIHdoZW4gYWxsb3dlZC5cbiAqXG4gKiBSRVYtUkw6IGZhbGhhIGRlIGluZnJhZXN0cnV0dXJhIGRvIGNvbnRhZG9yIGNvbXBhcnRpbGhhZG8gb3UgZGEgY290YSBkacOhcmlhXG4gKiBGRUNIQSAoNTAzKSwgZW0gdmV6IGRlIGxpYmVyYXIgYSBjaGFtYWRhLiBGYWlsLW9wZW4gc8OzIHByZXNlcnZhdmEgb1xuICogZGlzcG9uaWJpbGlkYWRlIGRhIElBIGUsIG51bSBpbmNpZGVudGUgZGUgYmFuY28vUlBDLCBkZWl4YXZhIHBhc3NhciB0csOhZmVnb1xuICogaWxpbWl0YWRvIHBhcmEgbyBwcm92ZWRvciBwYWdvOyBvIGN1c3RvIGRlIHJlY3VzYXIgw6kgbyB1c3XDoXJpbyB0ZW50YXIgZGUgbm92by5cbiAqL1xuaW1wb3J0IHsgY3JlYXRlQ2xpZW50IH0gZnJvbSBcIm5wbTpAc3VwYWJhc2Uvc3VwYWJhc2UtanNAMi44Ny4xXCI7XG5pbXBvcnQgeyBjaGVja1JhdGVMaW1pdCwgZXJyb3JSZXNwb25zZSwgZ2V0Q29yc0hlYWRlcnMsIHJlcXVpcmVFbnYgfSBmcm9tIFwiLi92YWxpZGF0aW9uLnRzXCI7XG5pbXBvcnQgeyBlbmZvcmNlQWlDYXBhYmlsaXR5IH0gZnJvbSBcIi4vYWktZmVhdHVyZS1mbGFncy50c1wiO1xuaW1wb3J0IHsgUVVPVEFfQVRURU1QVF9NQVhJTU8sIFNUQVRVU19GT1JBX0RBX1FVT1RBIH0gZnJvbSBcIi4vYWktdXNhZ2UudHNcIjtcblxuLyoqIEVzY29wb3MgZG8gcGxhbm8gZGUgSUEtMDQzLiBDYWRhIGVzY29wbyB0ZW0gc2V1IHByw7NwcmlvIGNvbnRhZG9yIGNvbXBhcnRpbGhhZG8uICovXG5leHBvcnQgdHlwZSBBaVJhdGVMaW1pdFNjb3BlID0gXCJ1c2VyXCIgfCBcIm9yZ1wiIHwgXCJzZXJ2aWNlXCIgfCBcInByb3ZpZGVyXCI7XG5cbmV4cG9ydCBpbnRlcmZhY2UgQWlHdWFyZE9wdGlvbnMge1xuICBmdW5jdGlvbk5hbWU6IHN0cmluZztcbiAgdXNlcklkOiBzdHJpbmcgfCBudWxsIHwgdW5kZWZpbmVkO1xuICAvKiogTWF4IHJlcXVlc3RzIHBlciB1c2VyIHBlciBtaW51dGUgKGluLW1lbW9yeSBwcmUtY2hlY2spLiBEZWZhdWx0IDMwLiAqL1xuICBwZXJVc2VyUGVyTWludXRlPzogbnVtYmVyO1xuICAvKiogTWF4IHN1Y2Nlc3NmdWwgY2FsbHMgcGVyIHVzZXIgcGVyIDI0aCAoREItYmFja2VkKS4gRGVmYXVsdCA1MDAuICovXG4gIGRhaWx5UXVvdGE/OiBudW1iZXI7XG4gIC8qKiBPcmdhbml6YcOnw6NvIGRvIHVzdcOhcmlvLCBxdWFuZG8gYSBjaGFtYWRhIGEgY29uaGVjZSAoZXNjb3BvIGNvbXBhcnRpbGhhZG8gcG9yIG9yZykuICovXG4gIG9yZ2FuaXphdGlvbklkPzogc3RyaW5nIHwgbnVsbDtcbiAgLyoqIElkZW50aWRhZGUgZGUgc2VydmnDp28vd29ya2VyIGludGVybm8gKGVzY29wbyBjb21wYXJ0aWxoYWRvIHBvciBzZXJ2acOnbykuICovXG4gIHNlcnZpY2VJZD86IHN0cmluZyB8IG51bGw7XG4gIC8qKiBQcm92ZWRvciBkZSBJQSBhbHZvIGRhIGNoYW1hZGEgKGVzY29wbyBjb21wYXJ0aWxoYWRvIHBvciBwcm92ZWRvcikuICovXG4gIHByb3ZpZGVyPzogc3RyaW5nIHwgbnVsbDtcbiAgLyoqIE1vZGFsaWRhZGUgZWZldGl2YSBkYSBjaGFtYWRhLCBwYXJhIG8gYmxvcXVlaW8gcG9yIGNhcGFjaWRhZGUgKElBLTA1OCkuICovXG4gIGFpTW9kYWxpdHk/OiBzdHJpbmcgfCBudWxsO1xuICAvKiogRmluYWxpZGFkZSBkYSBjaGFtYWRhIChgY29waWxvdGAsIGBzdW1tYXJ5YOKApiksIHBhcmEgbyBibG9xdWVpbyBwb3IgY2FwYWNpZGFkZSAoSUEtMDU4KS4gKi9cbiAgYWlQdXJwb3NlPzogc3RyaW5nIHwgbnVsbDtcbiAgLyoqIExpbWl0ZSBwb3IgamFuZWxhIGRvIGNvbnRhZG9yIGNvbXBhcnRpbGhhZG8uIERlZmF1bHQgPSBwZXJVc2VyUGVyTWludXRlLiAqL1xuICBzaGFyZWRQZXJNaW51dGU/OiBudW1iZXI7XG4gIC8qKiBKYW5lbGEgKHNlZ3VuZG9zKSBkbyBjb250YWRvciBjb21wYXJ0aWxoYWRvLiBEZWZhdWx0IDYwLiAqL1xuICBzaGFyZWRXaW5kb3dTZWNvbmRzPzogbnVtYmVyO1xuICByZXE6IFJlcXVlc3Q7XG59XG5cbmNvbnN0IERFRkFVTFRfUEVSX1VTRVJfUEVSX01JTiA9IDMwO1xuY29uc3QgREVGQVVMVF9EQUlMWV9RVU9UQSA9IDUwMDtcbmNvbnN0IERFRkFVTFRfU0hBUkVEX1dJTkRPV19TRUNPTkRTID0gNjA7XG5cbi8qKiBDbGllbnRlIGRlIHNlcnZpY2Vfcm9sZSBtZW1vaXphZG8gcG9yIGlzb2xhdGUgKG1lc21vIHBhZHLDo28gZGUgX3NoYXJlZC92YWxpZGF0aW9uLnRzKS4gKi9cbmZ1bmN0aW9uIGNyZWF0ZVNlcnZpY2VDbGllbnQoKSB7XG4gIHJldHVybiBjcmVhdGVDbGllbnQocmVxdWlyZUVudihcIlNVUEFCQVNFX1VSTFwiKSwgcmVxdWlyZUVudihcIlNVUEFCQVNFX1NFUlZJQ0VfUk9MRV9LRVlcIiksIHtcbiAgICBhdXRoOiB7IHBlcnNpc3RTZXNzaW9uOiBmYWxzZSB9LFxuICB9KTtcbn1cbmxldCBzZXJ2aWNlQ2xpZW50UHJvbWlzZTogUHJvbWlzZTxSZXR1cm5UeXBlPHR5cGVvZiBjcmVhdGVTZXJ2aWNlQ2xpZW50Pj4gfCBudWxsID0gbnVsbDtcbmZ1bmN0aW9uIGdldFNlcnZpY2VDbGllbnQoKTogUHJvbWlzZTxSZXR1cm5UeXBlPHR5cGVvZiBjcmVhdGVTZXJ2aWNlQ2xpZW50Pj4ge1xuICBpZiAoIXNlcnZpY2VDbGllbnRQcm9taXNlKSB7XG4gICAgc2VydmljZUNsaWVudFByb21pc2UgPSBQcm9taXNlLnJlc29sdmUoKVxuICAgICAgLnRoZW4oY3JlYXRlU2VydmljZUNsaWVudClcbiAgICAgIC5jYXRjaCgoZXJyKSA9PiB7XG4gICAgICAgIHNlcnZpY2VDbGllbnRQcm9taXNlID0gbnVsbDtcbiAgICAgICAgdGhyb3cgZXJyO1xuICAgICAgfSk7XG4gIH1cbiAgcmV0dXJuIHNlcnZpY2VDbGllbnRQcm9taXNlO1xufVxuXG4vKiogSW7DrWNpbyBkZXRlcm1pbsOtc3RpY28gZGEgamFuZWxhIHF1ZSBjb250w6ltIGBub3dNc2AgKGJ1Y2tldCBkZSBgd2luZG93U2Vjb25kc2ApLiAqL1xuZnVuY3Rpb24gd2luZG93U3RhcnQobm93TXM6IG51bWJlciwgd2luZG93U2Vjb25kczogbnVtYmVyKTogRGF0ZSB7XG4gIGNvbnN0IGJ1Y2tldE1zID0gTWF0aC5tYXgoMSwgTWF0aC5mbG9vcih3aW5kb3dTZWNvbmRzKSkgKiAxMDAwO1xuICByZXR1cm4gbmV3IERhdGUoTWF0aC5mbG9vcihub3dNcyAvIGJ1Y2tldE1zKSAqIGJ1Y2tldE1zKTtcbn1cblxuLyoqIENoYXZlIGRlIGVzY29wbyAoc2VtIGEgamFuZWxhKTogYGFpOjxlc2NvcG8+OjxmdW7Dp8Ojbz46PGlkZW50aWZpY2Fkb3I+YC4gKi9cbmV4cG9ydCBmdW5jdGlvbiBhaVJhdGVMaW1pdFNjb3BlS2V5KFxuICBzY29wZTogQWlSYXRlTGltaXRTY29wZSxcbiAgZnVuY3Rpb25OYW1lOiBzdHJpbmcsXG4gIGlkZW50aXR5OiBzdHJpbmcsXG4pOiBzdHJpbmcge1xuICByZXR1cm4gYGFpOiR7c2NvcGV9OiR7ZnVuY3Rpb25OYW1lfToke2lkZW50aXR5fWA7XG59XG5cbi8qKlxuICogQ29udGFkb3IgY29tcGFydGlsaGFkbyBlIEFUw5RNSUNPIHBhcmEgdW1hIGNoYXZlIGRlIGVzY29wby5cbiAqXG4gKiBNb250YSBhIGNoYXZlIGZpbmFsIGNvbW8gYDxrZXk+OjxJU08tZG8taW7DrWNpby1kYS1qYW5lbGE+YCAoZXguOlxuICogYGFpOnVzZXI6YWktcHJveHk6PHVzZXJJZD46MjAyNi0xMC0wMVQyMzoxMzowMC4wMDBaYCkgZSBjaGFtYSBhIFJQQ1xuICogYGFpX3JhdGVfbGltaXRfaGl0YCwgY3VqbyBgSU5TRVJUIC4uLiBPTiBDT05GTElDVCAoa2V5KSBETyBVUERBVEVgIGluY3JlbWVudGEgb1xuICogY29udGFkb3IgZW0gVU0gw7puaWNvIHN0YXRlbWVudCBubyBQb3N0Z3Jlcy4gQSBhdG9taWNpZGFkZSBuw6NvIGRlcGVuZGUgZGUgbWVtw7NyaWFcbiAqIGxvY2FsIG5lbSBkbyBpc29sYXRlLCBlbnTDo28gY2xpZW50ZXMgZGlzdHJpYnXDrWRvcyBlbnRyZSBpc29sYXRlcyBjb21wYXJ0aWxoYW0gb1xuICogbWVzbW8gY29udGFkb3IgKGFvIGNvbnRyw6FyaW8gZG8gYGNoZWNrUmF0ZUxpbWl0YCBlbSBtZW3Ds3JpYSkuXG4gKlxuICogTGFuw6dhIGVtIGVycm8gZGUgaW5mcmFlc3RydXR1cmE6IG8gY2hhbWFkb3IgZGVjaWRlIG8gZmFsbGJhY2sgKG8gZ3VhcmQgZGUgSUFcbiAqIGZhbGhhIGFiZXJ0bywgY29tbyBqw6EgZmF6IGhvamUpLlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gc2hhcmVkUmF0ZUxpbWl0KG9wdHM6IHtcbiAga2V5OiBzdHJpbmc7XG4gIGxpbWl0OiBudW1iZXI7XG4gIHdpbmRvd1NlY29uZHM6IG51bWJlcjtcbiAgbm93PzogRGF0ZTtcbn0pOiBQcm9taXNlPHsgYWxsb3dlZDogYm9vbGVhbjsgaGl0czogbnVtYmVyOyBsaW1pdDogbnVtYmVyIH0+IHtcbiAgY29uc3QgeyBrZXksIGxpbWl0IH0gPSBvcHRzO1xuICBjb25zdCB3aW5kb3dTZWNvbmRzID0gb3B0cy53aW5kb3dTZWNvbmRzID4gMFxuICAgID8gTWF0aC5mbG9vcihvcHRzLndpbmRvd1NlY29uZHMpXG4gICAgOiBERUZBVUxUX1NIQVJFRF9XSU5ET1dfU0VDT05EUztcbiAgY29uc3Qgc3RhcnQgPSB3aW5kb3dTdGFydCgob3B0cy5ub3cgPz8gbmV3IERhdGUoKSkuZ2V0VGltZSgpLCB3aW5kb3dTZWNvbmRzKTtcbiAgY29uc3Qgd2luZG93ZWRLZXkgPSBgJHtrZXl9OiR7c3RhcnQudG9JU09TdHJpbmcoKX1gO1xuXG4gIGNvbnN0IHN1cGFiYXNlID0gYXdhaXQgZ2V0U2VydmljZUNsaWVudCgpO1xuICBjb25zdCB7IGRhdGEsIGVycm9yIH0gPSBhd2FpdCBzdXBhYmFzZS5ycGMoXCJhaV9yYXRlX2xpbWl0X2hpdFwiLCB7XG4gICAgcF9rZXk6IHdpbmRvd2VkS2V5LFxuICAgIHBfd2luZG93X3N0YXJ0OiBzdGFydC50b0lTT1N0cmluZygpLFxuICB9KTtcbiAgaWYgKGVycm9yKSB7XG4gICAgdGhyb3cgbmV3IEVycm9yKGBhaV9yYXRlX2xpbWl0X2hpdCBmYWlsZWQ6ICR7ZXJyb3IubWVzc2FnZSA/PyBTdHJpbmcoZXJyb3IpfWApO1xuICB9XG4gIGNvbnN0IGhpdHMgPSB0eXBlb2YgZGF0YSA9PT0gXCJudW1iZXJcIiA/IGRhdGEgOiBOdW1iZXIoZGF0YSk7XG4gIGlmICghTnVtYmVyLmlzRmluaXRlKGhpdHMpKSB7XG4gICAgdGhyb3cgbmV3IEVycm9yKGBhaV9yYXRlX2xpbWl0X2hpdCByZXR1cm5lZCBhIG5vbi1udW1lcmljIGhpdCBjb3VudCBmb3IgJHt3aW5kb3dlZEtleX1gKTtcbiAgfVxuICByZXR1cm4geyBhbGxvd2VkOiBoaXRzIDw9IGxpbWl0LCBoaXRzLCBsaW1pdCB9O1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEFpUmF0ZUxpbWl0RGVjaXNpb24ge1xuICBhbGxvd2VkOiBib29sZWFuO1xuICAvKiogXCJzaGFyZWRcIiA9IHZlcmVkaXRvIGRhIFJQQyBhdMO0bWljYTsgXCJsb2NhbFwiID0gaW5mcmEgaW5kaXNwb27DrXZlbCwgZGVjaXPDo28gdmVpbyBkbyBwcsOpLWZpbHRybyBlbSBtZW3Ds3JpYSAobyBndWFyZCByZWN1c2EpLiAqL1xuICBzb3VyY2U6IFwic2hhcmVkXCIgfCBcImxvY2FsXCI7XG4gIGhpdHM6IG51bWJlcjtcbiAgbGltaXQ6IG51bWJlcjtcbn1cblxuZXhwb3J0IGludGVyZmFjZSBBaVJhdGVMaW1pdFRhcmdldCB7XG4gIGtleTogc3RyaW5nO1xuICBsaW1pdDogbnVtYmVyO1xufVxuXG4vKiogRXNjb3BvcyBhcGxpY8OhdmVpcyDDoCBjaGFtYWRhLCBzZW0gaW52ZW50YXIgZGFkbyBhdXNlbnRlIChvcmcvc2VydmnDp28vcHJvdmVkb3Igc8OzIHF1YW5kbyBpbmZvcm1hZG9zKS4gKi9cbmV4cG9ydCBmdW5jdGlvbiBhaVJhdGVMaW1pdFRhcmdldHMob3B0czogQWlHdWFyZE9wdGlvbnMsIHBlck1pbjogbnVtYmVyKTogQWlSYXRlTGltaXRUYXJnZXRbXSB7XG4gIGNvbnN0IGxpbWl0ID0gb3B0cy5zaGFyZWRQZXJNaW51dGUgPz8gcGVyTWluO1xuICBjb25zdCB0YXJnZXRzOiBBaVJhdGVMaW1pdFRhcmdldFtdID0gW107XG4gIGlmIChvcHRzLnVzZXJJZCkge1xuICAgIHRhcmdldHMucHVzaCh7IGtleTogYWlSYXRlTGltaXRTY29wZUtleShcInVzZXJcIiwgb3B0cy5mdW5jdGlvbk5hbWUsIG9wdHMudXNlcklkKSwgbGltaXQgfSk7XG4gIH1cbiAgaWYgKG9wdHMub3JnYW5pemF0aW9uSWQpIHtcbiAgICB0YXJnZXRzLnB1c2goeyBrZXk6IGFpUmF0ZUxpbWl0U2NvcGVLZXkoXCJvcmdcIiwgb3B0cy5mdW5jdGlvbk5hbWUsIG9wdHMub3JnYW5pemF0aW9uSWQpLCBsaW1pdCB9KTtcbiAgfVxuICBpZiAob3B0cy5zZXJ2aWNlSWQpIHtcbiAgICB0YXJnZXRzLnB1c2goeyBrZXk6IGFpUmF0ZUxpbWl0U2NvcGVLZXkoXCJzZXJ2aWNlXCIsIG9wdHMuZnVuY3Rpb25OYW1lLCBvcHRzLnNlcnZpY2VJZCksIGxpbWl0IH0pO1xuICB9XG4gIGlmIChvcHRzLnByb3ZpZGVyKSB7XG4gICAgdGFyZ2V0cy5wdXNoKHsga2V5OiBhaVJhdGVMaW1pdFNjb3BlS2V5KFwicHJvdmlkZXJcIiwgb3B0cy5mdW5jdGlvbk5hbWUsIG9wdHMucHJvdmlkZXIpLCBsaW1pdCB9KTtcbiAgfVxuICByZXR1cm4gdGFyZ2V0cztcbn1cblxuLyoqXG4gKiBWZXJlZGl0byBhdXRvcml0YXRpdm8gZGUgcmF0ZSBsaW1pdCBwYXJhIHRvZG9zIG9zIGVzY29wb3MgYXBsaWPDoXZlaXMuXG4gKlxuICogRmFsaGEgRkVDSEFETyBxdWFuZG8gYSBpbmZyYWVzdHJ1dHVyYSBjYWk6IG8gcmV0b3JubyByZWdpc3RyYSBxdWUgYSBkZWNpc8Ojb1xuICogdmVpbyBkbyBjYW1pbmhvIGxvY2FsIChgc291cmNlOiBcImxvY2FsXCJgKSBlIGBhbGxvd2VkOiBmYWxzZWAsIHBhcmEgbyBndWFyZFxuICogcmVjdXNhciBhIGNoYW1hZGEgZW0gdmV6IGRlIGxpYmVyYXIgdHLDoWZlZ28gaWxpbWl0YWRvIGFvIHByb3ZlZG9yIHBhZ28uXG4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBjaGVja1NoYXJlZEFpUmF0ZUxpbWl0cyhvcHRzOiB7XG4gIHRhcmdldHM6IEFpUmF0ZUxpbWl0VGFyZ2V0W107XG4gIHdpbmRvd1NlY29uZHM/OiBudW1iZXI7XG4gIG5vdz86IERhdGU7XG4gIGZ1bmN0aW9uTmFtZT86IHN0cmluZztcbn0pOiBQcm9taXNlPEFpUmF0ZUxpbWl0RGVjaXNpb24+IHtcbiAgY29uc3Qgd2luZG93U2Vjb25kcyA9IG9wdHMud2luZG93U2Vjb25kcyAmJiBvcHRzLndpbmRvd1NlY29uZHMgPiAwXG4gICAgPyBvcHRzLndpbmRvd1NlY29uZHNcbiAgICA6IERFRkFVTFRfU0hBUkVEX1dJTkRPV19TRUNPTkRTO1xuICBsZXQgbGFzdDogeyBoaXRzOiBudW1iZXI7IGxpbWl0OiBudW1iZXIgfSA9IHsgaGl0czogMCwgbGltaXQ6IDAgfTtcbiAgdHJ5IHtcbiAgICBmb3IgKGNvbnN0IHRhcmdldCBvZiBvcHRzLnRhcmdldHMpIHtcbiAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHNoYXJlZFJhdGVMaW1pdCh7XG4gICAgICAgIGtleTogdGFyZ2V0LmtleSxcbiAgICAgICAgbGltaXQ6IHRhcmdldC5saW1pdCxcbiAgICAgICAgd2luZG93U2Vjb25kcyxcbiAgICAgICAgbm93OiBvcHRzLm5vdyxcbiAgICAgIH0pO1xuICAgICAgbGFzdCA9IHsgaGl0czogcmVzdWx0LmhpdHMsIGxpbWl0OiByZXN1bHQubGltaXQgfTtcbiAgICAgIGlmICghcmVzdWx0LmFsbG93ZWQpIHtcbiAgICAgICAgcmV0dXJuIHsgYWxsb3dlZDogZmFsc2UsIHNvdXJjZTogXCJzaGFyZWRcIiwgaGl0czogcmVzdWx0LmhpdHMsIGxpbWl0OiByZXN1bHQubGltaXQgfTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHsgYWxsb3dlZDogdHJ1ZSwgc291cmNlOiBcInNoYXJlZFwiLCBoaXRzOiBsYXN0LmhpdHMsIGxpbWl0OiBsYXN0LmxpbWl0IH07XG4gIH0gY2F0Y2ggKGVycikge1xuICAgIGNvbnNvbGUud2FybihKU09OLnN0cmluZ2lmeSh7XG4gICAgICBsZXZlbDogXCJ3YXJuXCIsXG4gICAgICBzb3VyY2U6IFwiZWRnZVwiLFxuICAgICAgbXNnOiBcIlthaS1ndWFyZHNdIGNvbnRhZG9yIGRlIHJhdGUgbGltaXQgY29tcGFydGlsaGFkbyBpbmRpc3Bvbml2ZWw7IGNoYW1hZGEgcmVjdXNhZGEgKGZhaWwtY2xvc2VkKVwiLFxuICAgICAgZXJyb3I6IGVyciBpbnN0YW5jZW9mIEVycm9yID8gZXJyLm1lc3NhZ2UgOiBTdHJpbmcoZXJyKSxcbiAgICB9KSk7XG4gICAgcmV0dXJuIHsgYWxsb3dlZDogZmFsc2UsIHNvdXJjZTogXCJsb2NhbFwiLCBoaXRzOiBsYXN0LmhpdHMsIGxpbWl0OiBsYXN0LmxpbWl0IH07XG4gIH1cbn1cblxuLyoqXG4gKiBJQS0wNTggPyBhIGNhcGFjaWRhZGUgKGAobW9kYWxpdHksIHB1cnBvc2UpYCkgZXN0w6EgQkxPUVVFQURBIHBvciBhbm9tYWxpYSBkZSBjb25zdW1vP1xuICpcbiAqIE8gYmxvcXVlaW8gbmFzY2UgZG8gaW5jaWRlbnRlIChgYWlfdXNhZ2VfaW5jaWRlbnRfcmVnaXN0ZXJgKSBjb20gZXNjb3BvIGRlIGNhcGFjaWRhZGUgZVxuICogYWZldGEgU8OTIGFxdWVsYSBjYXBhY2lkYWRlOiBvIHJlc3RvIGRvIHNpc3RlbWEgY29udGludWEgYXRlbmRlbmRvLCBjb21vIG5vIEY2MCAoY29uZXjDo29cbiAqIGVtIHJpc2NvIHBhdXNhZGEgY29tIG1vdGl2bykuIEEgcmVjdXNhIMOpIEVYUEzDjUNJVEEg4oCUIGRlZ3JhZGFyIGVtIHNpbMOqbmNpbyBwYXJhIG91dHJvXG4gKiBwcm92ZWRvciBtYW50ZXJpYSBvIGdhc3RvIGUgdG9ybmFyaWEgbyBibG9xdWVpbyBpbsO6dGlsLlxuICpcbiAqIEZhbGhhIGRlIGxlaXR1cmEgRkVDSEEgKDUwMyksIGlndWFsIGFvIGNvbnRhZG9yIGNvbXBhcnRpbGhhZG8gKFJFVi1STCk6IHNlIG7Do28gZMOhIHBhcmFcbiAqIHNhYmVyIHNlIGEgY2FwYWNpZGFkZSBlc3TDoSBibG9xdWVhZGEsIG7Do28gc2UgY2hhbWEgbyBwcm92ZWRvciBwYWdvLlxuICovXG5leHBvcnQgdHlwZSBBaUNhcGFiaWxpdHlCbG9ja1JlYWRlciA9IChcbiAgbW9kYWxpdHk6IHN0cmluZyxcbiAgcHVycG9zZTogc3RyaW5nLFxuKSA9PiBQcm9taXNlPHsgYmxvY2tlZDogYm9vbGVhbjsgbW90aXZvPzogc3RyaW5nIHwgbnVsbCB9PjtcblxuYXN5bmMgZnVuY3Rpb24gcmVhZENhcGFiaWxpdHlCbG9jayhcbiAgbW9kYWxpdHk6IHN0cmluZyxcbiAgcHVycG9zZTogc3RyaW5nLFxuKTogUHJvbWlzZTx7IGJsb2NrZWQ6IGJvb2xlYW47IG1vdGl2bz86IHN0cmluZyB8IG51bGwgfT4ge1xuICBjb25zdCBzdXBhYmFzZSA9IGF3YWl0IGdldFNlcnZpY2VDbGllbnQoKTtcbiAgY29uc3QgeyBkYXRhLCBlcnJvciB9ID0gYXdhaXQgc3VwYWJhc2UucnBjKFwiYWlfY2FwYWJpbGl0eV9ibG9ja2VkXCIsIHtcbiAgICBwX21vZGFsaXR5OiBtb2RhbGl0eSxcbiAgICBwX3B1cnBvc2U6IHB1cnBvc2UsXG4gIH0pO1xuICBpZiAoZXJyb3IpIHRocm93IG5ldyBFcnJvcihlcnJvci5tZXNzYWdlKTtcbiAgcmV0dXJuIHsgYmxvY2tlZDogZGF0YSA9PT0gdHJ1ZSB9O1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIEFpQ2FwYWJpbGl0eUJsb2NrT3B0aW9ucyB7XG4gIC8qKiBNb2RhbGlkYWRlIGVmZXRpdmEgZGEgY2hhbWFkYSAoYG5lZWQubW9kYWxpdHlgLCBkZWZhdWx0IGB0ZXh0YCkuICovXG4gIG1vZGFsaXR5Pzogc3RyaW5nIHwgbnVsbDtcbiAgLyoqIEZpbmFsaWRhZGUgZGEgY2hhbWFkYSAoYGNvcGlsb3RgLCBgYW5hbHlzaXNgLCBgc3VtbWFyeWAsIGB0YWdnaW5nYCwgYGF1dG9fcmVwbHlgKS4gKi9cbiAgcHVycG9zZT86IHN0cmluZyB8IG51bGw7XG4gIHJlcT86IFJlcXVlc3Q7XG4gIC8qKiBJbmplw6fDo28gcGFyYSB0ZXN0ZTsgZW0gcHJvZHXDp8OjbyBsw6ogYSBSUEMgYGFpX2NhcGFiaWxpdHlfYmxvY2tlZGAuICovXG4gIHJlYWRCbG9jaz86IEFpQ2FwYWJpbGl0eUJsb2NrUmVhZGVyO1xufVxuXG4vKiogYG51bGxgID0gY2FwYWNpZGFkZSBsaWJlcmFkYTsgYFJlc3BvbnNlYCAoNTAzKSA9IGNhcGFjaWRhZGUgYmxvcXVlYWRhIHBvciBpbmNpZGVudGUuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gZW5mb3JjZUFpQ2FwYWJpbGl0eUJsb2NrKFxuICBvcHRzOiBBaUNhcGFiaWxpdHlCbG9ja09wdGlvbnMsXG4pOiBQcm9taXNlPFJlc3BvbnNlIHwgbnVsbD4ge1xuICBjb25zdCBtb2RhbGl0eSA9IG9wdHMubW9kYWxpdHkgJiYgb3B0cy5tb2RhbGl0eS50cmltKCkgIT09IFwiXCIgPyBvcHRzLm1vZGFsaXR5LnRyaW0oKSA6IFwidGV4dFwiO1xuICBjb25zdCBwdXJwb3NlID0gb3B0cy5wdXJwb3NlICYmIG9wdHMucHVycG9zZS50cmltKCkgIT09IFwiXCIgPyBvcHRzLnB1cnBvc2UudHJpbSgpIDogbnVsbDtcbiAgLy8gU2VtIGZpbmFsaWRhZGUgbsOjbyBow6EgY2hhdmUgZGUgY2FwYWNpZGFkZTogbmFkYSBhIGNvbnN1bHRhciAoZSBuYWRhIGEgcmVjdXNhcikuXG4gIGlmIChwdXJwb3NlID09PSBudWxsKSByZXR1cm4gbnVsbDtcblxuICBjb25zdCByZWFkID0gb3B0cy5yZWFkQmxvY2sgPz8gcmVhZENhcGFiaWxpdHlCbG9jaztcbiAgbGV0IGJsb2NrZWQ6IGJvb2xlYW47XG4gIHRyeSB7XG4gICAgYmxvY2tlZCA9IChhd2FpdCByZWFkKG1vZGFsaXR5LCBwdXJwb3NlKSkuYmxvY2tlZCA9PT0gdHJ1ZTtcbiAgfSBjYXRjaCAoZXJyKSB7XG4gICAgY29uc29sZS53YXJuKEpTT04uc3RyaW5naWZ5KHtcbiAgICAgIGxldmVsOiBcIndhcm5cIixcbiAgICAgIHNvdXJjZTogXCJlZGdlXCIsXG4gICAgICBtc2c6IFwiW2FpLWd1YXJkc10gbGVpdHVyYSBkbyBibG9xdWVpbyBkZSBjYXBhY2lkYWRlIGluZGlzcG9uaXZlbDsgY2hhbWFkYSByZWN1c2FkYSAoZmFpbC1jbG9zZWQpXCIsXG4gICAgICBtb2RhbGl0eSxcbiAgICAgIHB1cnBvc2UsXG4gICAgICBlcnJvcjogZXJyIGluc3RhbmNlb2YgRXJyb3IgPyBlcnIubWVzc2FnZSA6IFN0cmluZyhlcnIpLFxuICAgIH0pKTtcbiAgICByZXR1cm4gZXJyb3JSZXNwb25zZShcbiAgICAgIFwiQ29udHJvbGUgZGUgY29uc3VtbyBkZSBJQSBpbmRpc3BvbsOtdmVsIG5vIG1vbWVudG8uIFRlbnRlIG5vdmFtZW50ZSBlbSBpbnN0YW50ZXMuXCIsXG4gICAgICA1MDMsXG4gICAgICBvcHRzLnJlcSxcbiAgICApO1xuICB9XG4gIGlmICghYmxvY2tlZCkgcmV0dXJuIG51bGw7XG5cbiAgY29uc29sZS53YXJuKEpTT04uc3RyaW5naWZ5KHtcbiAgICBsZXZlbDogXCJ3YXJuXCIsXG4gICAgc291cmNlOiBcImVkZ2VcIixcbiAgICBtc2c6IFwiW2FpLWZlYXR1cmUtZmxhZ3NdIGNhcGFjaWRhZGUgZGUgSUEgYmxvcXVlYWRhIHBvciBhbm9tYWxpYSBkZSBjb25zdW1vOiBzZW0gY2hhbWFkYSBhbyBwcm92ZWRvclwiLFxuICAgIG1vZGFsaXR5LFxuICAgIHB1cnBvc2UsXG4gIH0pKTtcbiAgcmV0dXJuIG5ldyBSZXNwb25zZShcbiAgICBKU09OLnN0cmluZ2lmeSh7XG4gICAgICBlcnJvcjogXCJBSSBjYXBhYmlsaXR5IGJsb2NrZWRcIixcbiAgICAgIGNvZGU6IFwiQUlfQ0FQQUJJTElUWV9CTE9DS0VEXCIsXG4gICAgICBkZXRhaWw6IGBDYXBhY2lkYWRlICR7bW9kYWxpdHl9LyR7cHVycG9zZX0gYmxvcXVlYWRhIHBvciBjb25zdW1vIGFuw7RtYWxvLiBBIGxpYmVyYcOnw6NvIMOpIG1hbnVhbC5gLFxuICAgICAgbW9kYWxpdHksXG4gICAgICBwdXJwb3NlLFxuICAgIH0pLFxuICAgIHsgc3RhdHVzOiA1MDMsIGhlYWRlcnM6IHsgLi4uZ2V0Q29yc0hlYWRlcnMob3B0cy5yZXEpLCBcIkNvbnRlbnQtVHlwZVwiOiBcImFwcGxpY2F0aW9uL2pzb25cIiB9IH0sXG4gICk7XG59XG5cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBlbmZvcmNlQWlHdWFyZHMob3B0czogQWlHdWFyZE9wdGlvbnMpOiBQcm9taXNlPFJlc3BvbnNlIHwgbnVsbD4ge1xuICBjb25zdCB7IGZ1bmN0aW9uTmFtZSwgdXNlcklkLCByZXEgfSA9IG9wdHM7XG4gIGlmICghdXNlcklkKSByZXR1cm4gZXJyb3JSZXNwb25zZShcIlVuYXV0aGVudGljYXRlZFwiLCA0MDEsIHJlcSk7XG5cbiAgLy8gMCkgS2lsbCBzd2l0Y2ggcG9yIGNhcGFjaWRhZGUgKElBLTAwOSkuIEFOVEVTIGRvIHByw6ktZmlsdHJvLCBkbyBjb250YWRvclxuICAvLyAgICBjb21wYXJ0aWxoYWRvIGUgZGEgY290YTogY2FwYWNpZGFkZSBkZXNsaWdhZGEgbsOjbyByZXNlcnZhIG9yw6dhbWVudG8gbmVtXG4gIC8vICAgIGNvbnNvbWUgbGltaXRlLiBEZXNsaWdhIFPDkyBvIGBlbmFibGVkID0gZmFsc2VgIGJvb2xlYW5vIGV4cGzDrWNpdG87IGNoYXZlXG4gIC8vICAgIEFVU0VOVEUgdmFsZSBMSUdBREEgKHNlbSBzZWVkLCBhdXPDqm5jaWEgw6kgXCJvIG9wZXJhZG9yIG7Do28gZGVzbGlnb3VcIik7IGVycm9cbiAgLy8gICAgZGUgbGVpdHVyYSBvdSB2YWxvciBuw6NvIGJvb2xlYW5vIEZFQ0hBTSAoZmFpbC1jbG9zZWQvNTAzKS5cbiAgY29uc3QgY2FwYWJpbGl0eSA9IGF3YWl0IGVuZm9yY2VBaUNhcGFiaWxpdHkoeyBmdW5jdGlvbk5hbWUsIHJlcSB9KTtcbiAgaWYgKGNhcGFiaWxpdHkpIHJldHVybiBjYXBhYmlsaXR5O1xuXG4gIC8vIDBiKSBCbG9xdWVpbyBwb3IgYW5vbWFsaWEgZGUgY29uc3VtbyAoSUEtMDU4KS4gTWVzbW8gbHVnYXIgZG8ga2lsbCBzd2l0Y2g6IGFudGVzXG4gIC8vICAgICBkbyBjb250YWRvciBlIGRhIGNvdGEsIHBvcnF1ZSBjYXBhY2lkYWRlIGJsb3F1ZWFkYSBuw6NvIGNvbnNvbWUgbGltaXRlIG5lbVxuICAvLyAgICAgb3LDp2FtZW50by4gU8OzIGEgY2FwYWNpZGFkZSBhZmV0YWRhIHJlY3VzYS5cbiAgY29uc3QgYmxvcXVlaW8gPSBhd2FpdCBlbmZvcmNlQWlDYXBhYmlsaXR5QmxvY2soe1xuICAgIG1vZGFsaXR5OiBvcHRzLmFpTW9kYWxpdHkgPz8gXCJ0ZXh0XCIsXG4gICAgcHVycG9zZTogb3B0cy5haVB1cnBvc2UgPz8gbnVsbCxcbiAgICByZXEsXG4gIH0pO1xuICBpZiAoYmxvcXVlaW8pIHJldHVybiBibG9xdWVpbztcblxuICBjb25zdCBwZXJNaW4gPSBvcHRzLnBlclVzZXJQZXJNaW51dGUgPz8gREVGQVVMVF9QRVJfVVNFUl9QRVJfTUlOO1xuXG4gIC8vIDEpIENoZWFwIGxvY2FsIHByZS1jaGVjayAocGVyLWlzb2xhdGUpLiBOT1QgdGhlIHNvdXJjZSBvZiB0cnV0aDogaXQgb25seVxuICAvLyAgICByZWplY3RzIGJ1cnN0cyB0aGlzIGlzb2xhdGUgYWxyZWFkeSBzYXcsIHNwYXJpbmcgYW4gUlBDIHJvdW5kLXRyaXAuXG4gIGNvbnN0IHJsID0gY2hlY2tSYXRlTGltaXQoYGFpOnVzZXI6JHtmdW5jdGlvbk5hbWV9OiR7dXNlcklkfWAsIHBlck1pbiwgNjBfMDAwKTtcbiAgaWYgKCFybC5hbGxvd2VkKSB7XG4gICAgLy8gVGhlIGxvY2FsIGNvdW50ZXIgZG9lcyBub3QgZXhwb3NlIGl0cyBleGFjdCByZXNldCB0aW1lOyBlcnJvclJlc3BvbnNlXG4gICAgLy8gaW50ZW50aW9uYWxseSBvbWl0cyBSZXRyeS1BZnRlciByYXRoZXIgdGhhbiBwcm9taXNpbmcgYSBmYWxzZSA2MHMgd2FpdC5cbiAgICByZXR1cm4gZXJyb3JSZXNwb25zZShgTGltaXRlIGRlIElBIHBvciB1c3XDoXJpbyBleGNlZGlkbyAoJHtwZXJNaW59L21pbikuIFRlbnRlIG5vdmFtZW50ZSBlbSBpbnN0YW50ZXMuYCwgNDI5LCByZXEpO1xuICB9XG5cbiAgLy8gMikgQXV0aG9yaXRhdGl2ZSBzaGFyZWQvYXRvbWljIGxpbWl0IChlZGdlX3JhdGVfbGltaXRzIHZpYSBhaV9yYXRlX2xpbWl0X2hpdCkuXG4gIC8vICAgIFNjb3BlZCBwZXIgdXNlciwgYW5kIHBlciBvcmcvc2VydmljZS9wcm92aWRlciB3aGVuIHRoZSBjYWxsZXIgcHJvdmlkZXMgdGhlbS5cbiAgLy8gICAgUkVWLVJMOiBpbmZyYWVzdHJ1dHVyYSBkbyBjb250YWRvciBpbmRpc3BvbsOtdmVsIOKGkiByZWN1c2EgKDUwMyksIG7Do28gbGliZXJhLlxuICBjb25zdCBkZWNpc2lvbiA9IGF3YWl0IGNoZWNrU2hhcmVkQWlSYXRlTGltaXRzKHtcbiAgICB0YXJnZXRzOiBhaVJhdGVMaW1pdFRhcmdldHMob3B0cywgcGVyTWluKSxcbiAgICB3aW5kb3dTZWNvbmRzOiBvcHRzLnNoYXJlZFdpbmRvd1NlY29uZHMsXG4gICAgZnVuY3Rpb25OYW1lLFxuICB9KTtcbiAgaWYgKCFkZWNpc2lvbi5hbGxvd2VkKSB7XG4gICAgLy8gUkVWLVJMOiBmb250ZSBcImxvY2FsXCIgPSBjb250YWRvciBjb21wYXJ0aWxoYWRvIGluZGlzcG9uw612ZWwg4oaSIHJlY3VzYSwgbsOjbyBsaWJlcmEuXG4gICAgaWYgKGRlY2lzaW9uLnNvdXJjZSA9PT0gXCJsb2NhbFwiKSB7XG4gICAgICByZXR1cm4gZXJyb3JSZXNwb25zZShcIkNvbnRyb2xlIGRlIHVzbyBkZSBJQSBpbmRpc3BvbsOtdmVsIG5vIG1vbWVudG8uIFRlbnRlIG5vdmFtZW50ZSBlbSBpbnN0YW50ZXMuXCIsIDUwMywgcmVxKTtcbiAgICB9XG4gICAgLy8gU2hhcmVkLXdpbmRvdyB2ZXJkaWN0IGN1cnJlbnRseSByZXR1cm5zIGhpdHMgYnV0IG5vdCBhIHJlc2V0IHRpbWVzdGFtcC5cbiAgICByZXR1cm4gZXJyb3JSZXNwb25zZShgTGltaXRlIGRlIElBIHBvciB1c3XDoXJpbyBleGNlZGlkbyAoJHtkZWNpc2lvbi5saW1pdH0vbWluKS4gVGVudGUgbm92YW1lbnRlIGVtIGluc3RhbnRlcy5gLCA0MjksIHJlcSk7XG4gIH1cblxuICAvLyAzKSBEYWlseSBxdW90YSB2aWEgYWlfdXNhZ2VfbG9ncyAoc2VydmljZSByb2xlKS4gSUEtMDU0OiBjb250YSBBw4fDlUVTIGNvbVxuICAvLyAgICBjb250YWdlbSBleGF0YSBubyBzZXJ2aWRvciAoSEVBRCwgc2VtIGJhaXhhciBsaW5oYXMg4oCUIG7Do28gZGVwZW5kZSBkZVxuICAvLyAgICBtYXhfcm93cyksIHVzYW5kbyBTw5MgY2FtcG9zIGdyYXZhZG9zIHBlbG8gc2Vydmlkb3IuIE7Dg08gYWdydXBhIHBvclxuICAvLyAgICByZXF1ZXN0X2lkOiBlbGUgdmVtIGRvIGhlYWRlciBkbyBjbGllbnRlIGUgcmVwZXRpciBvIG1lc21vIHV1aWQgZmFyaWEgb1xuICAvLyAgICBkaWEgaW50ZWlybyB2YWxlciAxIGHDp8Ojby4gRm9yYSBkYSBjb250YTogc3RhdHVzIHNlbSBjaGFtYWRhIGFvIHByb3ZlZG9yXG4gIC8vICAgIChuZWdhZGEsIHJhdGUgbGltaXQsIG9yw6dhbWVudG8sIGNpcmN1aXRvKSBlIHJldHJ5IGRhIGZpbGEgKGF0dGVtcHQgPiAxKS5cbiAgLy8gICAgQSByZWdyYSDDqSBhIGRlIGBsaW5oYUNvbnNvbWVRdW90YWAgKGFpLXVzYWdlLnRzKS5cbiAgY29uc3QgcXVvdGEgPSBvcHRzLmRhaWx5UXVvdGEgPz8gREVGQVVMVF9EQUlMWV9RVU9UQTtcbiAgdHJ5IHtcbiAgICBjb25zdCBzdXBhYmFzZSA9IGF3YWl0IGdldFNlcnZpY2VDbGllbnQoKTtcbiAgICBjb25zdCBzaW5jZSA9IG5ldyBEYXRlKERhdGUubm93KCkgLSAyNCAqIDYwICogNjAgKiAxMDAwKS50b0lTT1N0cmluZygpO1xuICAgIGNvbnN0IHsgY291bnQsIGVycm9yIH0gPSBhd2FpdCBzdXBhYmFzZVxuICAgICAgLmZyb20oXCJhaV91c2FnZV9sb2dzXCIpXG4gICAgICAuc2VsZWN0KFwiaWRcIiwgeyBjb3VudDogXCJleGFjdFwiLCBoZWFkOiB0cnVlIH0pXG4gICAgICAuZXEoXCJ1c2VyX2lkXCIsIHVzZXJJZClcbiAgICAgIC5lcShcImZ1bmN0aW9uX25hbWVcIiwgZnVuY3Rpb25OYW1lKVxuICAgICAgLmd0ZShcImNyZWF0ZWRfYXRcIiwgc2luY2UpXG4gICAgICAubm90KFwic3RhdHVzXCIsIFwiaW5cIiwgYCgke1NUQVRVU19GT1JBX0RBX1FVT1RBLmpvaW4oXCIsXCIpfSlgKVxuICAgICAgLm9yKGBhdHRlbXB0LmlzLm51bGwsYXR0ZW1wdC5sdGUuJHtRVU9UQV9BVFRFTVBUX01BWElNT31gKTtcbiAgICBpZiAoZXJyb3IpIHtcbiAgICAgIC8vIFJFVi1STDogc2VtIGxlaXR1cmEgZGEgY290YSBuw6NvIGjDoSBjb21vIGdhcmFudGlyIG8gdGV0byDigJQgcmVjdXNhICg1MDMpLlxuICAgICAgY29uc29sZS5lcnJvcihKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgIGxldmVsOiBcImVycm9yXCIsXG4gICAgICAgIHNvdXJjZTogXCJlZGdlXCIsXG4gICAgICAgIG1zZzogXCJbYWktZ3VhcmRzXSBsZWl0dXJhIGRhIGNvdGEgZGlhcmlhIGluZGlzcG9uaXZlbDsgY2hhbWFkYSByZWN1c2FkYSAoZmFpbC1jbG9zZWQpXCIsXG4gICAgICAgIGZ1bmN0aW9uOiBmdW5jdGlvbk5hbWUsXG4gICAgICAgIGVycm9yOiBlcnJvci5tZXNzYWdlLFxuICAgICAgfSkpO1xuICAgICAgcmV0dXJuIGVycm9yUmVzcG9uc2UoXCJDb250cm9sZSBkZSB1c28gZGUgSUEgaW5kaXNwb27DrXZlbCBubyBtb21lbnRvLiBUZW50ZSBub3ZhbWVudGUgZW0gaW5zdGFudGVzLlwiLCA1MDMsIHJlcSk7XG4gICAgfVxuICAgIGlmICgoY291bnQgPz8gMCkgPj0gcXVvdGEpIHtcbiAgICAgIC8vIFRoaXMgaXMgYSByb2xsaW5nIDI0LWhvdXIgcXVvdGEsIHNvIG5vIGZpeGVkIFJldHJ5LUFmdGVyIGlzIGFjY3VyYXRlLlxuICAgICAgcmV0dXJuIGVycm9yUmVzcG9uc2UoYENvdGEgZGnDoXJpYSBkZSBJQSBleGNlZGlkYSAoJHtxdW90YX0vZGlhKS4gVGVudGUgbm92YW1lbnRlIG1haXMgdGFyZGUuYCwgNDI5LCByZXEpO1xuICAgIH1cbiAgfSBjYXRjaCAoZXJyKSB7XG4gICAgLy8gUkVWLVJMOiBpbmZyYWVzdHJ1dHVyYSBpbmRpc3BvbsOtdmVsIOKGkiByZWN1c2EgKDUwMyksIG51bmNhIGxpYmVyYSBzZW0gdGV0by5cbiAgICBjb25zb2xlLmVycm9yKEpTT04uc3RyaW5naWZ5KHtcbiAgICAgIGxldmVsOiBcImVycm9yXCIsXG4gICAgICBzb3VyY2U6IFwiZWRnZVwiLFxuICAgICAgbXNnOiBcIlthaS1ndWFyZHNdIGxlaXR1cmEgZGEgY290YSBkaWFyaWEgZmFsaG91OyBjaGFtYWRhIHJlY3VzYWRhIChmYWlsLWNsb3NlZClcIixcbiAgICAgIGZ1bmN0aW9uOiBmdW5jdGlvbk5hbWUsXG4gICAgICBlcnJvcjogZXJyIGluc3RhbmNlb2YgRXJyb3IgPyBlcnIubWVzc2FnZSA6IFN0cmluZyhlcnIpLFxuICAgIH0pKTtcbiAgICByZXR1cm4gZXJyb3JSZXNwb25zZShcIkNvbnRyb2xlIGRlIHVzbyBkZSBJQSBpbmRpc3BvbsOtdmVsIG5vIG1vbWVudG8uIFRlbnRlIG5vdmFtZW50ZSBlbSBpbnN0YW50ZXMuXCIsIDUwMywgcmVxKTtcbiAgfVxuICByZXR1cm4gbnVsbDtcbn1cbiJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQTs7Ozs7Ozs7Ozs7Ozs7Ozs7O0NBa0JDLEdBQ0QsU0FBUyxZQUFZLFFBQVEsbUNBQW1DO0FBQ2hFLFNBQVMsY0FBYyxFQUFFLGFBQWEsRUFBRSxjQUFjLEVBQUUsVUFBVSxRQUFRLGtCQUFrQjtBQUM1RixTQUFTLG1CQUFtQixRQUFRLHdCQUF3QjtBQUM1RCxTQUFTLG9CQUFvQixFQUFFLG9CQUFvQixRQUFRLGdCQUFnQjtBQTZCM0UsTUFBTSwyQkFBMkI7QUFDakMsTUFBTSxzQkFBc0I7QUFDNUIsTUFBTSxnQ0FBZ0M7QUFFdEMsMkZBQTJGLEdBQzNGLFNBQVM7RUFDUCxPQUFPLGFBQWEsV0FBVyxpQkFBaUIsV0FBVyw4QkFBOEI7SUFDdkYsTUFBTTtNQUFFLGdCQUFnQjtJQUFNO0VBQ2hDO0FBQ0Y7QUFDQSxJQUFJLHVCQUErRTtBQUNuRixTQUFTO0VBQ1AsSUFBSSxDQUFDLHNCQUFzQjtJQUN6Qix1QkFBdUIsUUFBUSxPQUFPLEdBQ25DLElBQUksQ0FBQyxxQkFDTCxLQUFLLENBQUMsQ0FBQztNQUNOLHVCQUF1QjtNQUN2QixNQUFNO0lBQ1I7RUFDSjtFQUNBLE9BQU87QUFDVDtBQUVBLG9GQUFvRixHQUNwRixTQUFTLFlBQVksS0FBYSxFQUFFLGFBQXFCO0VBQ3ZELE1BQU0sV0FBVyxLQUFLLEdBQUcsQ0FBQyxHQUFHLEtBQUssS0FBSyxDQUFDLGtCQUFrQjtFQUMxRCxPQUFPLElBQUksS0FBSyxLQUFLLEtBQUssQ0FBQyxRQUFRLFlBQVk7QUFDakQ7QUFFQSw0RUFBNEUsR0FDNUUsT0FBTyxTQUFTLG9CQUNkLEtBQXVCLEVBQ3ZCLFlBQW9CLEVBQ3BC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
// denoCacheMetadata=6672846584791931426,16802019783487859447