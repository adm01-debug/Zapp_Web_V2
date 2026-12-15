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
 */
import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { checkRateLimit, errorResponse, getCorsHeaders, requireEnv } from "./validation.ts";
import { enforceAiCapability } from "./ai-feature-flags.ts";
import { QUOTA_ATTEMPT_MAXIMO, STATUS_FORA_DA_QUOTA } from "./ai-usage.ts";

/** Escopos do plano de IA-043. Cada escopo tem seu próprio contador compartilhado. */
export type AiRateLimitScope = "user" | "org" | "service" | "provider";

export interface AiGuardOptions {
  functionName: string;
  userId: string | null | undefined;
  /** Max requests per user per minute (in-memory pre-check). Default 30. */
  perUserPerMinute?: number;
  /** Max successful calls per user per 24h (DB-backed). Default 500. */
  dailyQuota?: number;
  /** Organização do usuário, quando a chamada a conhece (escopo compartilhado por org). */
  organizationId?: string | null;
  /** Identidade de serviço/worker interno (escopo compartilhado por serviço). */
  serviceId?: string | null;
  /** Provedor de IA alvo da chamada (escopo compartilhado por provedor). */
  provider?: string | null;
  /** Modalidade efetiva da chamada, para o bloqueio por capacidade (IA-058). */
  aiModality?: string | null;
  /** Finalidade da chamada (`copilot`, `summary`…), para o bloqueio por capacidade (IA-058). */
  aiPurpose?: string | null;
  /** Limite por janela do contador compartilhado. Default = perUserPerMinute. */
  sharedPerMinute?: number;
  /** Janela (segundos) do contador compartilhado. Default 60. */
  sharedWindowSeconds?: number;
  req: Request;
}

const DEFAULT_PER_USER_PER_MIN = 30;
const DEFAULT_DAILY_QUOTA = 500;
const DEFAULT_SHARED_WINDOW_SECONDS = 60;

/** Cliente de service_role memoizado por isolate (mesmo padrão de _shared/validation.ts). */
function createServiceClient() {
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
}
let serviceClientPromise: Promise<ReturnType<typeof createServiceClient>> | null = null;
function getServiceClient(): Promise<ReturnType<typeof createServiceClient>> {
  if (!serviceClientPromise) {
    serviceClientPromise = Promise.resolve()
      .then(createServiceClient)
      .catch((err) => {
        serviceClientPromise = null;
        throw err;
      });
  }
  return serviceClientPromise;
}

/** Início determinístico da janela que contém `nowMs` (bucket de `windowSeconds`). */
function windowStart(nowMs: number, windowSeconds: number): Date {
  const bucketMs = Math.max(1, Math.floor(windowSeconds)) * 1000;
  return new Date(Math.floor(nowMs / bucketMs) * bucketMs);
}

/** Chave de escopo (sem a janela): `ai:<escopo>:<função>:<identificador>`. */
export function aiRateLimitScopeKey(
  scope: AiRateLimitScope,
  functionName: string,
  identity: string,
): string {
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
 */
export async function sharedRateLimit(opts: {
  key: string;
  limit: number;
  windowSeconds: number;
  now?: Date;
}): Promise<{ allowed: boolean; hits: number; limit: number }> {
  const { key, limit } = opts;
  const windowSeconds = opts.windowSeconds > 0
    ? Math.floor(opts.windowSeconds)
    : DEFAULT_SHARED_WINDOW_SECONDS;
  const start = windowStart((opts.now ?? new Date()).getTime(), windowSeconds);
  const windowedKey = `${key}:${start.toISOString()}`;

  const supabase = await getServiceClient();
  const { data, error } = await supabase.rpc("ai_rate_limit_hit", {
    p_key: windowedKey,
    p_window_start: start.toISOString(),
  });
  if (error) {
    throw new Error(`ai_rate_limit_hit failed: ${error.message ?? String(error)}`);
  }
  const hits = typeof data === "number" ? data : Number(data);
  if (!Number.isFinite(hits)) {
    throw new Error(`ai_rate_limit_hit returned a non-numeric hit count for ${windowedKey}`);
  }
  return { allowed: hits <= limit, hits, limit };
}

export interface AiRateLimitDecision {
  allowed: boolean;
  /** "shared" = veredito da RPC atômica; "local" = infra indisponível, decisão veio do pré-filtro em memória (o guard recusa). */
  source: "shared" | "local";
  hits: number;
  limit: number;
}

export interface AiRateLimitTarget {
  key: string;
  limit: number;
}

/** Escopos aplicáveis à chamada, sem inventar dado ausente (org/serviço/provedor só quando informados). */
export function aiRateLimitTargets(opts: AiGuardOptions, perMin: number): AiRateLimitTarget[] {
  const limit = opts.sharedPerMinute ?? perMin;
  const targets: AiRateLimitTarget[] = [];
  if (opts.userId) {
    targets.push({ key: aiRateLimitScopeKey("user", opts.functionName, opts.userId), limit });
  }
  if (opts.organizationId) {
    targets.push({ key: aiRateLimitScopeKey("org", opts.functionName, opts.organizationId), limit });
  }
  if (opts.serviceId) {
    targets.push({ key: aiRateLimitScopeKey("service", opts.functionName, opts.serviceId), limit });
  }
  if (opts.provider) {
    targets.push({ key: aiRateLimitScopeKey("provider", opts.functionName, opts.provider), limit });
  }
  return targets;
}

/**
 * Veredito autoritativo de rate limit para todos os escopos aplicáveis.
 *
 * Falha FECHADO quando a infraestrutura cai: o retorno registra que a decisão
 * veio do caminho local (`source: "local"`) e `allowed: false`, para o guard
 * recusar a chamada em vez de liberar tráfego ilimitado ao provedor pago.
 */
export async function checkSharedAiRateLimits(opts: {
  targets: AiRateLimitTarget[];
  windowSeconds?: number;
  now?: Date;
  functionName?: string;
}): Promise<AiRateLimitDecision> {
  const windowSeconds = opts.windowSeconds && opts.windowSeconds > 0
    ? opts.windowSeconds
    : DEFAULT_SHARED_WINDOW_SECONDS;
  let last: { hits: number; limit: number } = { hits: 0, limit: 0 };
  try {
    for (const target of opts.targets) {
      const result = await sharedRateLimit({
        key: target.key,
        limit: target.limit,
        windowSeconds,
        now: opts.now,
      });
      last = { hits: result.hits, limit: result.limit };
      if (!result.allowed) {
        return { allowed: false, source: "shared", hits: result.hits, limit: result.limit };
      }
    }
    return { allowed: true, source: "shared", hits: last.hits, limit: last.limit };
  } catch (err) {
    console.warn(JSON.stringify({
      level: "warn",
      source: "edge",
      msg: "[ai-guards] contador de rate limit compartilhado indisponivel; chamada recusada (fail-closed)",
      error: err instanceof Error ? err.message : String(err),
    }));
    return { allowed: false, source: "local", hits: last.hits, limit: last.limit };
  }
}

/**
 * IA-058 ? a capacidade (`(modality, purpose)`) está BLOQUEADA por anomalia de consumo?
 *
 * O bloqueio nasce do incidente (`ai_usage_incident_register`) com escopo de capacidade e
 * afeta SÓ aquela capacidade: o resto do sistema continua atendendo, como no F60 (conexão
 * em risco pausada com motivo). A recusa é EXPLÍCITA — degradar em silêncio para outro
 * provedor manteria o gasto e tornaria o bloqueio inútil.
 *
 * Falha de leitura FECHA (503), igual ao contador compartilhado (REV-RL): se não dá para
 * saber se a capacidade está bloqueada, não se chama o provedor pago.
 */
export type AiCapabilityBlockReader = (
  modality: string,
  purpose: string,
) => Promise<{ blocked: boolean; motivo?: string | null }>;

async function readCapabilityBlock(
  modality: string,
  purpose: string,
): Promise<{ blocked: boolean; motivo?: string | null }> {
  const supabase = await getServiceClient();
  const { data, error } = await supabase.rpc("ai_capability_blocked", {
    p_modality: modality,
    p_purpose: purpose,
  });
  if (error) throw new Error(error.message);
  return { blocked: data === true };
}

export interface AiCapabilityBlockOptions {
  /** Modalidade efetiva da chamada (`need.modality`, default `text`). */
  modality?: string | null;
  /** Finalidade da chamada (`copilot`, `analysis`, `summary`, `tagging`, `auto_reply`). */
  purpose?: string | null;
  req?: Request;
  /** Injeção para teste; em produção lê a RPC `ai_capability_blocked`. */
  readBlock?: AiCapabilityBlockReader;
}

/** `null` = capacidade liberada; `Response` (503) = capacidade bloqueada por incidente. */
export async function enforceAiCapabilityBlock(
  opts: AiCapabilityBlockOptions,
): Promise<Response | null> {
  const modality = opts.modality && opts.modality.trim() !== "" ? opts.modality.trim() : "text";
  const purpose = opts.purpose && opts.purpose.trim() !== "" ? opts.purpose.trim() : null;
  // Sem finalidade não há chave de capacidade: nada a consultar (e nada a recusar).
  if (purpose === null) return null;

  const read = opts.readBlock ?? readCapabilityBlock;
  let blocked: boolean;
  try {
    blocked = (await read(modality, purpose)).blocked === true;
  } catch (err) {
    console.warn(JSON.stringify({
      level: "warn",
      source: "edge",
      msg: "[ai-guards] leitura do bloqueio de capacidade indisponivel; chamada recusada (fail-closed)",
      modality,
      purpose,
      error: err instanceof Error ? err.message : String(err),
    }));
    return errorResponse(
      "Controle de consumo de IA indisponível no momento. Tente novamente em instantes.",
      503,
      opts.req,
    );
  }
  if (!blocked) return null;

  console.warn(JSON.stringify({
    level: "warn",
    source: "edge",
    msg: "[ai-feature-flags] capacidade de IA bloqueada por anomalia de consumo: sem chamada ao provedor",
    modality,
    purpose,
  }));
  return new Response(
    JSON.stringify({
      error: "AI capability blocked",
      code: "AI_CAPABILITY_BLOCKED",
      detail: `Capacidade ${modality}/${purpose} bloqueada por consumo anômalo. A liberação é manual.`,
      modality,
      purpose,
    }),
    { status: 503, headers: { ...getCorsHeaders(opts.req), "Content-Type": "application/json" } },
  );
}

export async function enforceAiGuards(opts: AiGuardOptions): Promise<Response | null> {
  const { functionName, userId, req } = opts;
  if (!userId) return errorResponse("Unauthenticated", 401, req);

  // 0) Kill switch por capacidade (IA-009). ANTES do pré-filtro, do contador
  //    compartilhado e da cota: capacidade desligada não reserva orçamento nem
  //    consome limite. Desliga SÓ o `enabled = false` booleano explícito; chave
  //    AUSENTE vale LIGADA (sem seed, ausência é "o operador não desligou"); erro
  //    de leitura ou valor não booleano FECHAM (fail-closed/503).
  const capability = await enforceAiCapability({ functionName, req });
  if (capability) return capability;

  // 0b) Bloqueio por anomalia de consumo (IA-058). Mesmo lugar do kill switch: antes
  //     do contador e da cota, porque capacidade bloqueada não consome limite nem
  //     orçamento. Só a capacidade afetada recusa.
  const bloqueio = await enforceAiCapabilityBlock({
    modality: opts.aiModality ?? "text",
    purpose: opts.aiPurpose ?? null,
    req,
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
    functionName,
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
    const { count, error } = await supabase
      .from("ai_usage_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("function_name", functionName)
      .gte("created_at", since)
      .not("status", "in", `(${STATUS_FORA_DA_QUOTA.join(",")})`)
      .or(`attempt.is.null,attempt.lte.${QUOTA_ATTEMPT_MAXIMO}`);
    if (error) {
      // REV-RL: sem leitura da cota não há como garantir o teto — recusa (503).
      console.error(JSON.stringify({
        level: "error",
        source: "edge",
        msg: "[ai-guards] leitura da cota diaria indisponivel; chamada recusada (fail-closed)",
        function: functionName,
        error: error.message,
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
      error: err instanceof Error ? err.message : String(err),
    }));
    return errorResponse("Controle de uso de IA indisponível no momento. Tente novamente em instantes.", 503, req);
  }
  return null;
}
