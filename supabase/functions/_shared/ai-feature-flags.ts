/**
 * Kill switch por CAPACIDADE de IA lido no SERVIDOR (IA-009; achado B8 da IA-003).
 *
 * Lacuna que este módulo fecha: `feature_flags` só era lida no cliente
 * (`src/hooks/system/useFeatureFlag.ts`) e, no servidor, apenas por
 * `crm-integration`. Desligar a flag escondia o botão no front, mas quem chamasse
 * a Edge Function direto — ou um bundle velho — continuava consumindo provedor
 * pago. Aqui a capacidade é conferida DENTRO do caminho de execução, antes de
 * reservar orçamento, de bater no contador compartilhado ou de chamar o provedor.
 *
 * PADRÃO SEGURO (decidido neste cartão, SEM seed/migration): a AUSÊNCIA da chave
 * vale LIGADA — o operador não desligou a capacidade, e o padrão é a IA funcionar.
 * O que DESLIGA é só o `enabled = false` booleano explícito. Leitura não confiável
 * — erro do PostgREST, exceção ou valor de tipo inesperado — FECHA (bloqueia):
 * falha de leitura nunca reativa efeito automático, o mesmo princípio do
 * `fallback = false` do hook do cliente (que, no cliente, segue valendo).
 *
 * ESCOPO: as 10 capacidades do desenho IA-009 + copilot_live (CV-010), uma chave
 * por capacidade (`ai.capability.<capacidade>`). Chave por provedor (`ai.provider.*`)
 * e por conexão (`ai.bot.<connectionId>`) são o cartão irmão (SL-010 / IA-039) e
 * não entram aqui. Função SEM capacidade declarada no mapa abaixo não é barrada por
 * este gate (decisão explícita: função nova não nasce desligada por engano);
 * `ai-proxy` (transporte genérico, sem capacidade de produto) e os classificadores
 * `classify-*` ficam de fora pelo mesmo motivo — ver o relato do cartão.
 *
 * SEM CACHE, de propósito: a IA-009 exige desligamento IMEDIATO sem deploy, e um
 * cache — mesmo curto — reabriria a janela em que a flag já desligada ainda vale.
 * O custo é uma leitura do PostgREST por requisição de IA.
 */

import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { getCorsHeaders, requireEnv } from "./validation.ts";

/** Capacidades de IA do desenho IA-009 + Copiloto de Vendas (CV-010). */
export type AiCapability =
  | "suggest_reply"
  | "enhance_message"
  | "summary"
  | "conversation_analysis"
  | "auto_tag"
  | "churn"
  | "classify_tickets"
  | "transcribe_audio"
  | "voice"
  | "chatbot_l1"
  | "copilot_live";

/** Prefixo único das chaves de capacidade (nada de string solta no código). */
export const AI_CAPABILITY_FLAG_PREFIX = "ai.capability.";

/**
 * Função de IA -> capacidade que ela consome. É o mapa que dá nome à chave lida.
 *
 * Congelado: ninguém descobre uma capacidade nova mutando o objeto em runtime.
 * Quem não está aqui não passa por este gate — o mapa é a lista fechada do
 * desenho, não uma convenção por prefixo de nome de arquivo.
 */
export const AI_CAPABILITY_BY_FUNCTION: Readonly<Record<string, AiCapability>> = Object.freeze({
  "ai-suggest-reply": "suggest_reply",
  "ai-enhance-message": "enhance_message",
  "ai-conversation-summary": "summary",
  "ai-conversation-analysis": "conversation_analysis",
  "ai-auto-tag": "auto_tag",
  "ai-churn-analysis": "churn",
  "ai-classify-tickets": "classify_tickets",
  "ai-transcribe-audio": "transcribe_audio",
  "voice-agent": "voice",
  // SL-010b (decisão do cartão de decisão t_98090b40): a família de voz/áudio da
  // ElevenLabs INTEIRA responde a UMA chave só (`ai.capability.voice`), fiel ao
  // §2.1 do IA-009 — desligar a voz desliga a família toda, sem chave por função.
  "elevenlabs-dialogue": "voice",
  "elevenlabs-voice-design": "voice",
  "voice-changer": "voice",
  "chatbot-l1": "chatbot_l1",
  // CV-010: Copiloto de Vendas ao Vivo — chave `ai.capability.copilot_live`.
  // Desligar esta capacidade bloqueia TODA a família copilot-live sem deploy.
  "copilot-live": "copilot_live",
  // CV-081-102: as 7 edges de análise contextual do Copiloto RADAR (fases 8-11)
  // consomem a MESMA capacidade da família — desligar `copilot_live` barra
  // também elas, antes de reservar orçamento e de chamar o provedor pago.
  "ai-objection-handler": "copilot_live",
  "ai-price-anchor": "copilot_live",
  "ai-loss-risk": "copilot_live",
  "ai-product-recommendation": "copilot_live",
  "ai-briefing-comercial": "copilot_live",
  "ai-deadline-calculator": "copilot_live",
  "ai-lead-temperature": "copilot_live",
  "ai-multimodal-analysis": "copilot_live",
});

/** Chave canônica de uma capacidade: `ai.capability.<capacidade>`. */
export function aiCapabilityFlagKey(capability: AiCapability): string {
  return `${AI_CAPABILITY_FLAG_PREFIX}${capability}`;
}

/** Chave que a função deve ler, ou `null` quando ela não tem capacidade declarada. */
export function capabilityFlagKeyForFunction(functionName: string): string | null {
  const capability = Object.prototype.hasOwnProperty.call(AI_CAPABILITY_BY_FUNCTION, functionName)
    ? AI_CAPABILITY_BY_FUNCTION[functionName]
    : undefined;
  return capability ? aiCapabilityFlagKey(capability) : null;
}

/**
 * Leitura da flag. `true` = LIGADA, e isso inclui a LINHA AUSENTE (sem seed,
 * ausência é "o operador não desligou"); `false` = DESLIGADA, e só o
 * `enabled = false` booleano explícito desliga; `null` = NÃO FOI POSSÍVEL LER
 * (infra fora, env ausente, erro do PostgREST, exceção ou valor não booleano).
 * `false` e `null` bloqueiam — a diferença existe só para o log dizer se a IA
 * parou por decisão do operador ou por falha de leitura.
 */
export type CapabilityFlagReader = (key: string) => Promise<boolean | null>;

/** Cliente de service role memoizado por isolate (mesmo padrão de `ai-guards.ts`). */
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

/**
 * Lê `feature_flags.enabled` da chave (service role: a Edge não depende de RLS
 * nem de sessão de usuário para conferir a própria capacidade).
 *
 * Veredito em três estados:
 *  - `true`  → LIGADA: `enabled = true` explícito, ou LINHA AUSENTE (sem seed, a
 *    ausência da chave é o padrão "o operador não desligou", não um desligamento);
 *  - `false` → DESLIGADA: só o `false` booleano explícito desliga;
 *  - `null`  → INDETERMINADO: erro do PostgREST, exceção de rede ou valor de tipo
 *    inesperado (a coluna é booleana — qualquer outro tipo é leitura não
 *    confiável). O chamador bloqueia (fail-closed).
 */
export async function readCapabilityFlag(key: string): Promise<boolean | null> {
  try {
    const supabase = await getServiceClient();
    const { data, error } = await supabase
      .from("feature_flags")
      .select("enabled")
      .eq("key", key)
      .maybeSingle();
    if (error) {
      console.warn(JSON.stringify({
        level: "warn",
        source: "edge",
        msg: "[ai-feature-flags] falha ao ler a flag de capacidade; capacidade BLOQUEADA (fail-closed)",
        key,
        error: error.message ?? String(error),
      }));
      return null;
    }
    // Linha ausente: `.maybeSingle()` devolve `data = null` sem erro (0 linhas).
    // Não é desligamento nem falha de leitura: sem seed, o padrão é LIGADA.
    if (data === null || data === undefined) return true;
    const enabled = (data as { enabled?: unknown }).enabled;
    // A coluna é booleana; outro tipo (ex.: "true") é leitura não confiável e o
    // chamador bloqueia — nunca se liga IA a partir de valor que não se interpreta.
    if (typeof enabled !== "boolean") return null;
    return enabled;
  } catch (err) {
    console.warn(JSON.stringify({
      level: "warn",
      source: "edge",
      msg: "[ai-feature-flags] leitura da flag indisponivel; capacidade BLOQUEADA (fail-closed)",
      key,
      error: err instanceof Error ? err.message : String(err),
    }));
    return null;
  }
}

/**
 * Variante fail-closed: AUSÊNCIA da linha vale DESLIGADA.
 * Para capacidades que "nascem desligadas" (ex.: `copilot_live`) — o operador precisa
 * ligar de propósito; ao contrário do padrão IA-009 onde ausência = LIGADA.
 */
export async function readCapabilityFlagFailClosed(key: string): Promise<boolean | null> {
  try {
    const supabase = await getServiceClient();
    const { data, error } = await supabase
      .from("feature_flags")
      .select("enabled")
      .eq("key", key)
      .maybeSingle();
    if (error) {
      console.warn(JSON.stringify({
        level: "warn",
        source: "edge",
        msg: "[ai-feature-flags] falha ao ler a flag de capacidade; capacidade BLOQUEADA (fail-closed)",
        key,
        error: error.message ?? String(error),
      }));
      return null;
    }
    // Linha ausente = DESLIGADA (capacidade nasce desligada; sem seed o operador não ligou).
    if (data === null || data === undefined) return false;
    const enabled = (data as { enabled?: unknown }).enabled;
    if (typeof enabled !== "boolean") return null;
    return enabled;
  } catch (err) {
    console.warn(JSON.stringify({
      level: "warn",
      source: "edge",
      msg: "[ai-feature-flags] leitura da flag indisponivel; capacidade BLOQUEADA (fail-closed)",
      key,
      error: err instanceof Error ? err.message : String(err),
    }));
    return null;
  }
}

/** Resposta explícita de capacidade desativada (status >= 500 não esconde o motivo). */
function capabilityDisabledResponse(req: Request): Response {
  return new Response(
    JSON.stringify({ error: "AI capability disabled", code: "AI_CAPABILITY_DISABLED" }),
    {
      status: 503,
      headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
    },
  );
}

export interface AiCapabilityGateOptions {
  /** Slug da Edge Function (mesmo nome usado na cota/rate limit). */
  functionName: string;
  req: Request;
  /** Injeção para teste; em produção a leitura real do PostgREST. */
  readFlag?: CapabilityFlagReader;
}

/**
 * Veredito do gate: `null` = pode seguir; `Response` (503) = capacidade desligada.
 *
 * Nunca lança: erro do leitor conta como desligado (fail-closed), como manda o
 * padrão seguro da IA-009.
 */
export async function enforceAiCapability(
  opts: AiCapabilityGateOptions,
): Promise<Response | null> {
  const key = capabilityFlagKeyForFunction(opts.functionName);
  if (key === null) return null;

  const read = opts.readFlag ?? readCapabilityFlag;
  let enabled: boolean | null;
  try {
    enabled = await read(key);
  } catch (_err) {
    enabled = null;
  }
  if (enabled === true) return null;

  console.warn(JSON.stringify({
    level: "warn",
    source: "edge",
    msg: "[ai-feature-flags] capacidade de IA desativada: nenhuma reserva de orcamento nem chamada de provedor",
    function_name: opts.functionName,
    key,
    motivo: enabled === null ? "falha_de_leitura" : "flag_desligada",
  }));
  return capabilityDisabledResponse(opts.req);
}

/**
 * SL-010 / IA-009 §2.2 — chave que desliga UM PROVEDOR.
 *
 * A capacidade (§2.1) diz "esta função de IA está liberada"; o provedor diz "esta
 * infraestrutura paga está liberada". São decisões diferentes: um provedor fora do ar
 * (ou caro demais num dia) cai por esta chave sem desligar a capacidade inteira.
 */
export const AI_PROVIDER_FLAG_PREFIX = "ai.provider.";

/**
 * SL-010 / IA-009 §2.3 — chave que PAUSA a automação de UMA conexão.
 *
 * Pausa de bot não é permissão: existe para calar uma conexão sem derrubar as outras.
 */
export const AI_BOT_FLAG_PREFIX = "ai.bot.";

/**
 * `ai_providers.provider_type` → nome da chave como o desenho a nomeia (§2.2).
 *
 * O banco usa outro vocabulário (`openai_compatible`, `google_gemini`); sem a tradução,
 * a chave que o operador desliga conforme o desenho não seria a chave consultada aqui —
 * o desligamento documentado não desligaria nada. Tipo fora do mapa usa o próprio
 * `provider_type`, para nenhum provedor ficar sem chave.
 */
export const AI_PROVIDER_FLAG_NAME_BY_TYPE: Readonly<Record<string, string>> = Object.freeze({
  openai_compatible: "openai",
  google_gemini: "gemini",
  lovable_ai: "lovable_ai",
  custom_webhook: "custom_webhook",
  custom_agent: "custom_agent",
  elevenlabs: "elevenlabs",
});

/**
 * Parte de chave aceita pelo CHECK de `feature_flags`
 * (`^[a-z0-9][a-z0-9_.-]{0,63}$`, descontado o prefixo). Valor fora do formato não
 * pode existir na tabela: devolver `null` evita consultar uma chave que nunca casaria.
 */
function normalizeFlagKeyPart(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const parte = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_.-]{0,40}$/.test(parte) ? parte : null;
}

/** Chave do provedor (`ai.provider.<nome do desenho>`), ou `null` sem tipo válido. */
export function aiProviderFlagKey(providerType: unknown): string | null {
  const parte = normalizeFlagKeyPart(providerType);
  if (parte === null) return null;
  return `${AI_PROVIDER_FLAG_PREFIX}${AI_PROVIDER_FLAG_NAME_BY_TYPE[parte] ?? parte}`;
}

/** Chave de pausa da conexão (`ai.bot.<connectionId>`), ou `null` sem conexão válida. */
export function aiBotFlagKey(connectionId: unknown): string | null {
  const parte = normalizeFlagKeyPart(connectionId);
  return parte === null ? null : `${AI_BOT_FLAG_PREFIX}${parte}`;
}

/**
 * O provedor pode ser chamado AGORA?
 *
 * Mesma leitura tri-estado de `readCapabilityFlag`: linha ausente = LIGADO (o operador
 * não desligou), `false` = desligado, `null` = leitura não confiável. Aqui SÓ o `false`
 * explícito bloqueia: um blip do PostgREST (`null`) não pode derrubar toda a IA de uma
 * vez — e, nesse cenário, o portão de capacidade já bloqueia as funções mapeadas.
 * Tipo de provedor que não produz chave (vazio/nulo) não bloqueia — não há decisão de
 * operador para respeitar, e o `provider_type` é NOT NULL no banco.
 */
export async function isAiProviderEnabled(
  providerType: unknown,
  readFlag: CapabilityFlagReader = readCapabilityFlag,
): Promise<boolean> {
  const flagKey = aiProviderFlagKey(providerType);
  if (!flagKey) return true;
  let enabled: boolean | null;
  try {
    enabled = await readFlag(flagKey);
  } catch (_err) {
    enabled = null;
  }
  return enabled !== false;
}

/**
 * A automação desta conexão está PAUSADA? (`ai.bot.<connectionId>`, §2.3)
 *
 * Só `enabled = false` explícito pausa; linha ausente não pausa nada — o contrário
 * desligaria o bot de TODA conexão existente por omissão. Leitura que falhou também não
 * inventa pausa: o portão de capacidade (`readChatbotL1Flag`, fechado) já barra o bot
 * quando a leitura de `feature_flags` não é confiável.
 */
export async function isAiBotPaused(
  connectionId: unknown,
  readFlag: CapabilityFlagReader = readCapabilityFlag,
): Promise<boolean> {
  const flagKey = aiBotFlagKey(connectionId);
  if (!flagKey) return false;
  try {
    return (await readFlag(flagKey)) === false;
  } catch (_err) {
    return false;
  }
}
