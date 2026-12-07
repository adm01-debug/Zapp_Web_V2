/**
 * AI Proxy Edge Function
 * Roteia chamadas de IA pelo provedor configurado no painel e só troca de fornecedor
 * com autorização EXPLÍCITA no config (nunca por destino fixo em env).
 *
 * Bloco 04 (IA-031/034/035/037/038): roteamento determinístico via _shared/ai-routing.ts
 * (sem `limit(1)` sem ORDER BY e sem inventar provedor), modelo decidido pelo SERVIDOR,
 * política de sistema sem sobrescrever mensagem do cliente e config do provedor lida
 * apenas pelos filtros do módulo de roteamento.
 *
 * Bloco 04 / PR-2 (IA-036/039/040):
 *  - IA-036: `assertCapabilities` roda ANTES do dispatch com o pedido derivado do corpo
 *    (vision/tools/json/streaming); pedido não coberto → 400 com o `code` da capacidade.
 *  - IA-039: fallback só com `config.allow_fallback === true` E destino existente/ativo
 *    em `config.fallback_provider_id`, diferente da origem. O OpenRouter fixo por env
 *    deixou de ser destino; motivo e destino efetivos vão para o metadata da auditoria.
 *  - IA-040: campo `test` — destino fixo por `provider_id`, fallback desligado, modelo
 *    efetivo de `resolveModel`, timeout por chamada e classificação própria da falha.
 *
 * SL-014 / B5 (2ª leva): o cliente NÃO escolhe destino nem modelo. Fora do diagnóstico
 * (`test:true`, restrito a admin/supervisor) um `provider_id` no corpo responde 400
 * (`PROVIDER_ID_NOT_ALLOWED`) e o campo `model` deixou de existir no schema — o modelo é
 * sempre o do cadastro do provedor (`resolveModel(provider, null)`), nunca um pedido do corpo.
 */
import { handleCors, errorResponse, jsonResponse, Logger, requireEnv, requireAuth, createAuthedClient } from "../_shared/validation.ts";
import { z, parseBody, validationErrorResponse } from "../_shared/schemas.ts";
import { logAiUsageDetached, extractTokenUsage, extractUserIdFromRequest, medirStream, registrarConsumoDeDiagnostico } from "../_shared/ai-usage.ts";
import { enforceAiGuards } from "../_shared/ai-guards.ts";
import { callLovableAI, callOpenAICompatible, callCustomWebhook, LOVABLE_AI_ENDPOINT, withRetry } from "../_shared/ai-providers.ts";
import { validateAiProviderEndpoint, validateAiProviderSecretBinding, type AiHostResolver } from "../_shared/ai-provider-egress.ts";
import {
  AiRoutingError,
  resolveProvider,
  resolveModel,
  composeMessages,
  filterConfigBody,
  filterHeaders,
  filterExtraBody,
  type AiProviderRow,
} from "../_shared/ai-routing.ts";
import { isAiProviderEnabled } from "../_shared/ai-feature-flags.ts";
import {
  AiCapabilityError,
  assertCapabilities,
  type AiCapabilityNeed,
  type AiFeature,
  type AiModality,
} from "../_shared/ai-capabilities.ts";
import { redactAiMessages } from "../_shared/redact-pii.ts";
import { createClient } from "npm:@supabase/supabase-js@2.87.1";

const AiProxySchema = z.object({
  messages: z.array(z.object({
    role: z.string().max(50),
    // IA-036: partes não-textuais (vision) precisam CHEGAR aqui para serem recusadas
    // com código (`UNSUPPORTED_MODALITY`) em vez de virarem 400 genérico de schema.
    content: z.union([z.string().max(50000), z.array(z.any())]),
  })).min(1).max(100),
  // SL-014/B5 — o cliente não escolhe destino nem modelo: o campo `model` saiu do schema
  // (o modelo é o do cadastro do provedor) e `provider_id` só é destino no diagnóstico de
  // provedor (`test:true`, restrito a admin/supervisor). Fora dele a requisição é recusada
  // com 400 — nunca atendida por outro provedor em silêncio.
  use_for: z.enum(['copilot', 'analysis', 'summary', 'tagging', 'auto_reply']).default('copilot'),
  provider_id: z.string().uuid().optional(),
  tools: z.any().optional(),
  tool_choice: z.any().optional(),
  stream: z.boolean().optional().default(false),
  // IA-036: JSON estruturado exige a feature `json` declarada pelo provedor.
  response_format: z.any().optional(),
  // IA-040: diagnóstico de UM provedor (destino fixo, sem fallback).
  test: z.boolean().optional().default(false),
  // IA-048: identidade da requisição, ecoada no corpo (só eco — sem efeito novo).
  requestId: z.string().uuid("requestId must be a valid UUID").optional(),
});

/** Teto de tempo por chamada no modo teste (IA-040). */
const TEST_TIMEOUT_MS = 15_000;

/**
 * Conteúdo do diagnóstico é FIXO no servidor (R2-API-032): o cliente não
 * escolhe o que se mede — um `test:true` com messages/tools/model do corpo
 * virava chamada paga de graça. O modelo sai de `resolveModel(provider, null)`
 * e o orçamento tem teto próprio; para os tipos sem corpo de config
 * (lovable_ai, custom_webhook) o teto é este conteúdo fixo + TEST_TIMEOUT_MS.
 */
const DIAGNOSTIC_MESSAGES: ProxyMessage[] = [{ role: "user", content: "ping" }];
const DIAGNOSTIC_MAX_TOKENS = 32;

/** Mensagem no formato aceito pelos helpers de chamada (`_shared/ai-providers.ts`). */
type ProxyMessage = { role: string; content: unknown };

/** Códigos do diagnóstico de teste (IA-040) — taxonomia fechada do desenho. */
type TestCode = 'ROUTING' | 'CAPABILITY' | 'MISSING_KEY' | 'QUOTA' | 'CONTRACT' | 'NETWORK';

/**
 * Motivo auditável do fallback (IA-039): as mesmas classes, menos as que nunca
 * chegam ao dispatch — roteamento e capacidade falham ANTES de qualquer chamada.
 */
type FailureClass = Exclude<TestCode, 'ROUTING' | 'CAPABILITY'>;

/**
 * A configuração do provedor impede a chamada — sempre ANTES de qualquer fetch
 * (endpoint/segredo ausente ou tipo sem caminho de chamada). O modo teste (IA-040)
 * classifica como MISSING_KEY sem tocar a rede.
 */
class ProviderConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderConfigError';
  }
}

/**
 * Endpoint validado (IA-016) ou falha de configuração ANTES do fetch: só https
 * público, sem credencial embutida, IP literal, porta não padrão ou host interno.
 * A mensagem não repete a URL.
 */
function requireProviderEndpoint(raw: string): string {
  const result = validateAiProviderEndpoint(raw);
  if (!result.ok) {
    throw new ProviderConfigError(`Endpoint inválido para este provedor: ${result.reason}.`);
  }
  return raw;
}

/** Segredo do provedor ou falha de configuração (nunca chamar o provedor sem chave). */
function requireProviderSecret(secretName: string | null, endpoint: string): string {
  if (!secretName) {
    throw new ProviderConfigError("api_key_secret_name nao configurado para este provedor.");
  }
  // IA-EGRESS-001: nome vem do banco (configurável). Só passa nome que esteja na
  // ALLOWLIST explícita de credenciais de provedor — qualquer outro secret
  // (de infraestrutura ou não enumerado) não pode virar credencial de provedor.
  // IA-017: e a chave só sai para o host do próprio provedor.
  const secretValidation = validateAiProviderSecretBinding(secretName, endpoint);
  if (!secretValidation.ok) {
    throw new ProviderConfigError(`Nome de secret inválido para este provedor: ${secretValidation.reason}.`);
  }
  const value = Deno.env.get(secretValidation.value);
  if (!value) {
    throw new ProviderConfigError(`Segredo ${secretValidation.value} nao encontrado nos secrets (Deno.env).`);
  }
  return value;
}

/** Campo "presente" no corpo (null/undefined = ausente, não é pedido). */
function present(value: unknown): boolean {
  return value !== undefined && value !== null;
}

/** Normaliza a config vinda do banco (nunca confia no formato). */
function asPlainConfig(config: unknown): Record<string, unknown> {
  return (config && typeof config === 'object' && !Array.isArray(config))
    ? config as Record<string, unknown>
    : {};
}

/**
 * IA-039 — config reduzida às CHAVES PRÓPRIAS: herança de protótipo (ex.: config
 * literal com `__proto__`) não autoriza fallback nem aponta destino. `Object.entries`
 * só devolve chaves próprias enumeráveis e `Object.fromEntries` as recria como
 * propriedade própria (inclusive `__proto__`, via CreateDataProperty) — então
 * `allow_fallback`/`fallback_provider_id` só são lidos como chave própria.
 */
function ownConfig(config: unknown): Record<string, unknown> {
  return Object.fromEntries(Object.entries(asPlainConfig(config)));
}

/**
 * Config para chamadas de chat (openai_compatible/google_gemini): corpo apenas com a
 * allowlist do módulo e cabeçalhos apenas com os nomes permitidos. Nenhum espalhamento
 * de config cru — `headers`/`extra_body` do painel nunca vão direto.
 *
 * IA-036: o `response_format` do cliente (quando presente) só entra no corpo porque a
 * capacidade `json` já foi exigida — sem isso o parâmetro sumia em silêncio.
 */
function chatProviderConfig(config: unknown, responseFormat?: unknown): Record<string, unknown> {
  const raw = asPlainConfig(config);
  const body = filterConfigBody(raw);
  if (present(responseFormat)) body['response_format'] = responseFormat;
  return {
    ...body,
    headers: filterHeaders(raw['headers']),
  };
}

/**
 * Config para webhook/agente: preserva as chaves específicas do provedor (ex.: auth_scheme
 * e parâmetros próprios) mas tira as reservadas; `extra_body` e cabeçalhos passam pelos filtros.
 */
function webhookProviderConfig(config: unknown): Record<string, unknown> {
  const raw = asPlainConfig(config);
  return {
    ...filterExtraBody(raw),
    headers: filterHeaders(raw['headers']),
    extra_body: filterExtraBody(raw['extra_body']),
  };
}

/**
 * IA-036 — modalidade exigida por uma PARTE não-textual do conteúdo (null = texto).
 *  - áudio (`input_audio`, `audio_url`, `{"type":"audio..."}`) → `audio_stt`, que é o
 *    caso de ENTRADA de áudio (transcrição); `audio_tts`/`audio_sts` não são pedidos aqui;
 *  - imagem (`image_url`, `{"type":"image..."}`) → `vision`;
 *  - parte não-textual sem tipo reconhecido → `vision` (comportamento anterior): o
 *    provedor que não declarar a modalidade recusa, nada é aceito em silêncio.
 */
function partModality(part: unknown): AiModality | null {
  if (part === null || typeof part !== 'object') return null;
  const record = part as Record<string, unknown>;
  if (present(record['input_audio']) || present(record['audio_url'])) return 'audio_stt';
  if (present(record['image_url'])) return 'vision';
  const type = record['type'];
  if (typeof type !== 'string' || type === 'text') return null;
  if (type.includes('audio')) return 'audio_stt';
  if (type.includes('image')) return 'vision';
  return 'vision';
}

/**
 * IA-036 — modalidade não-texto pedida pelo corpo (`undefined` = só texto).
 * Imagem → `vision`; áudio → `audio_stt`; ambos são partes não-texto.
 *
 * Escolha com os DOIS presentes: prevalece `audio_stt`. O pedido carrega UMA modalidade,
 * e áudio é a mais específica/restritiva das duas (é a que menos provedores declaram e
 * está no aceite literal do IA-036) — pedir `vision` aqui perderia o requisito de áudio,
 * que é exatamente o defeito corrigido. Imagem presente junto de áudio volta a ser
 * exigida quando o áudio não estiver no payload.
 */
function nonTextModality(messages: Array<{ content: unknown }>): AiModality | undefined {
  let sawVision = false;
  for (const message of messages) {
    const content = message?.content;
    if (typeof content === 'string' || content === null || content === undefined) continue;
    if (Array.isArray(content)) {
      for (const part of content as unknown[]) {
        const modality = partModality(part);
        if (modality === 'audio_stt') return 'audio_stt';
        if (modality === 'vision') sawVision = true;
      }
    } else if (present(content)) {
      // Conteúdo não-texto fora do formato de partes: mesmo gatilho de antes (vision).
      sawVision = true;
    }
  }
  return sawVision ? 'vision' : undefined;
}

/**
 * IA-036 — pedido de capacidade derivado do CORPO (nunca adivinhado): conteúdo de imagem →
 * vision, de áudio → audio_stt; tools/tool_choice → feature tools; response_format → feature
 * json; stream → feature streaming.
 */
function capabilityNeedFromBody(body: {
  messages: Array<{ content: unknown }>;
  tools: unknown;
  tool_choice: unknown;
  stream: boolean;
  response_format: unknown;
}): AiCapabilityNeed {
  const features: AiFeature[] = [];
  if (present(body.tools) || present(body.tool_choice)) features.push('tools');
  if (present(body.response_format)) features.push('json');
  if (body.stream) features.push('streaming');

  return {
    modality: nonTextModality(body.messages),
    features,
  };
}

/** Mensagem de erro legível (nunca "undefined"). */
function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Corpo da resposta em texto; corpo já consumido não derruba a classificação. */
async function bodyText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return '';
  }
}

/** Texto da primeira escolha — só para o `detail` do diagnóstico (IA-040). */
function firstMessageContent(data: Record<string, unknown>): string {
  const choices = Array.isArray(data['choices']) ? (data['choices'] as unknown[]) : [];
  const first = choices[0] as { message?: { content?: unknown } } | undefined;
  const content = first?.message?.content;
  return typeof content === 'string' ? content : 'ok';
}

/** Modelo que o caminho de fallback realmente usou (auditoria não mente). */
type FallbackDestination = { id: string; name: string };

/** Status HTTP do erro de roteamento — mesma decisão nos dois caminhos. */
function routingStatus(err: AiRoutingError): number {
  // NO_PROVIDER/AMBIGUOUS_PROVIDER caem no default 503; só estes dois saem da regra.
  const status = err.code === 'PROVIDER_INACTIVE' ? 409 : err.code === 'BAD_PURPOSE' ? 400 : 503;
  return status;
}

/**
 * Resposta explícita de roteamento. NÃO usa errorResponse: em 5xx ele troca o corpo por
 * "Internal server error" e o cliente ficaria sem o código (NO_PROVIDER/AMBIGUOUS_PROVIDER).
 * Estes casos nunca caem no fallback.
 */
function routingErrorResponse(err: AiRoutingError, req: Request): Response {
  // A mensagem do módulo já lista os ids conflitantes no AMBIGUOUS_PROVIDER.
  return jsonResponse({ error: { code: err.code, message: err.message } }, routingStatus(err), req);
}

/** Opções de dispatch que não vêm do cliente (IA-036 e IA-040). */
interface DispatchOptions {
  /** `response_format` pedido pelo cliente: só chega a quem declara a feature `json`. */
  responseFormat?: unknown;
  /** Teto de tempo por chamada (modo teste). Ausente = comportamento atual do helper. */
  timeoutMs?: number;
  /** Orçamento de saída do diagnóstico (R2-API-032). Ausente = sem teto próprio. */
  maxTokens?: number;
  /**
   * IA-016 — resolver DNS do egress validado. Produção usa o default do
   * `validatedAiFetch` (`denoAiHostResolver`, A+AAAA). Só o controle/teste injeta
   * um resolver, porque o contrato roda sem rede e um endpoint de teste não resolve.
   */
  dns?: AiHostResolver;
}

/**
 * Só manda `options` ao helper quando há algo a mandar: sem teto e sem resolver
 * injetado a chamada é a de hoje (`validatedAiFetch` com o resolver de produção).
 */
function providerCallOptions(
  options: DispatchOptions,
): { timeoutMs?: number; dns?: AiHostResolver } | undefined {
  const out: { timeoutMs?: number; dns?: AiHostResolver } = {};
  const timeoutMs = options.timeoutMs;
  if (typeof timeoutMs === 'number' && timeoutMs > 0) out.timeoutMs = timeoutMs;
  if (options.dns) out.dns = options.dns;
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Despacha para o provedor já resolvido. O modelo é SEMPRE o decidido pelo servidor
 * (`resolveModel`), em todos os ramos — inclusive lovable_ai (IA-035).
 *
 * Toda falha de configuração sai daqui como `ProviderConfigError` (antes do fetch), o que
 * dá ao modo teste a classe MISSING_KEY sem depender do texto da mensagem (IA-040).
 */
function dispatchProvider(
  provider: AiProviderRow,
  model: string | null,
  messages: ProxyMessage[],
  tools: unknown,
  toolChoice: unknown,
  stream: boolean,
  options: DispatchOptions = {},
): () => Promise<Response> {
  switch (provider.provider_type) {
    case 'lovable_ai': {
      const apiKey = requireProviderSecret('LOVABLE_API_KEY', LOVABLE_AI_ENDPOINT);
      return () => callLovableAI({ messages, apiKey, model: model ?? undefined, tools, toolChoice, stream, options: providerCallOptions(options) });
    }
    case 'openai_compatible':
    case 'google_gemini': {
      if (!provider.api_endpoint) throw new ProviderConfigError("Endpoint da API nao configurado para este provedor.");
      const endpoint = requireProviderEndpoint(provider.api_endpoint);
      const apiKey = requireProviderSecret(provider.api_key_secret_name, endpoint);
      const config = chatProviderConfig(provider.config, options.responseFormat);
      // R2-API-032: o orçamento do diagnóstico é decidido pelo servidor — entra
      // DEPOIS do filtro para que um max_tokens do painel não o derrube.
      if (typeof options.maxTokens === "number") config["max_tokens"] = options.maxTokens;
      return () => callOpenAICompatible({
        endpoint, apiKey, messages,
        model: model ?? undefined, tools, toolChoice, stream, config,
        options: providerCallOptions(options),
      });
    }
    case 'custom_webhook':
    case 'custom_agent': {
      if (!provider.api_endpoint) throw new ProviderConfigError("Endpoint nao configurado para este agente/webhook.");
      const endpoint = requireProviderEndpoint(provider.api_endpoint);
      const secretName = provider.api_key_secret_name;
      // IA-EGRESS-001: o webhook também manda a chave por cabeçalho; o nome do
      // secret vem do banco (configurável) e só passa se estiver na allowlist de
      // credenciais de provedor.
      let apiKey: string | undefined;
      if (secretName) {
        // IA-017: a chave só vai ao webhook se o host dele for o do provedor da chave.
        const secretValidation = validateAiProviderSecretBinding(secretName, endpoint);
        if (!secretValidation.ok) {
          throw new ProviderConfigError(`Nome de secret inválido para este provedor: ${secretValidation.reason}.`);
        }
        apiKey = Deno.env.get(secretValidation.value) ?? undefined;
      }
      // IA-016: o webhook também passa pelo egress validado, então ele recebe o
      // mesmo `options` (teto e resolver DNS) que os outros adaptadores.
      const config = webhookProviderConfig(provider.config);
      return () => callCustomWebhook({ endpoint, apiKey, messages, config, options: providerCallOptions(options) });
    }
    default:
      // Tipo desconhecido não tem caminho de chamada. Antes caía no OpenRouter fixo por
      // env — que deixou de existir (IA-039): agora é falha explícita de configuração.
      throw new ProviderConfigError(`Tipo de provedor nao suportado: ${provider.provider_type}.`);
  }
}

/**
 * IA-040 — modo teste: diagnostica UM provedor (destino fixo por `provider_id`).
 *
 * Regras duras:
 *  - NUNCA troca de serviço (sem fallback): a falha é do provedor testado;
 *  - usa o modelo EFETIVO de `resolveModel` e o devolve no corpo;
 *  - chave/endpoint ausentes falham ANTES de qualquer fetch (MISSING_KEY);
 *  - classifica a falha com status coerente e devolve no sucesso o `provider_id` testado.
 * Sem retry: o diagnóstico mede UMA tentativa real (latency_ms honesto).
 */
async function runProviderTest(params: {
  req: Request;
  log: Logger;
  provider: AiProviderRow;
  model: string | null;
  messages: ProxyMessage[];
  tools: unknown;
  toolChoice: unknown;
  stream: boolean;
  responseFormat: unknown;
  need: AiCapabilityNeed;
  /** Identidade do chamador autenticado — vai para o log de consumo (R2-API-032). */
  userId: string;
  /** Mesmo requestId do fluxo normal (IA-051), para o consumo do diagnóstico não quebrar o contrato. */
  requestId?: string | null;
  /** IA-016 — resolver DNS do egress (só o contrato injeta; produção usa o default). */
  dns?: AiHostResolver;
}): Promise<Response> {
  const startTime = Date.now();
  const { req, log, provider, model } = params;

  /**
   * R2-API-032 — ponto ÚNICO de registro do diagnóstico. A chamada ao provedor
   * é paga mesmo em modo teste: sair sem gravar virava consumo invisível. É
   * chamado em TODA saída (sucesso e falha) com finalidade própria
   * (`provider_test`), identidade do chamador e destino fixo — nunca se
   * confunde com geração operacional.
   */
  const registrarConsumo = async (resultado: {
    ok: boolean;
    code: TestCode | null;
    inputTokens?: number;
    outputTokens?: number;
    usageUnknown?: boolean;
  }): Promise<void> => {
    await registrarConsumoDeDiagnostico({
      userId: params.userId,
      providerId: provider.id,
      providerType: provider.provider_type,
      providerName: provider.name,
      model,
      ok: resultado.ok,
      code: resultado.code,
      inputTokens: resultado.inputTokens,
      outputTokens: resultado.outputTokens,
      usageUnknown: resultado.usageUnknown,
      durationMs: Date.now() - startTime,
      requestId: params.requestId ?? null,
    });
  };

  /** Falha do diagnóstico: sempre com o provedor testado identificado no corpo. */
  const fail = async (code: TestCode, status: number, detail: string): Promise<Response> => {
    log.warn('Provider test failed', { code, provider: provider.name, status, detail });
    await registrarConsumo({ ok: false, code, usageUnknown: true });
    return jsonResponse({
      ok: false,
      code,
      provider_id: provider.id,
      provider_name: provider.name,
      model_used: model,
      latency_ms: Date.now() - startTime,
      detail,
    }, status, req);
  };

  // IA-036: capacidade declarada recusada AQUI (sem dispatch) e na taxonomia do teste.
  try {
    assertCapabilities(provider, params.need);
  } catch (capErr) {
    if (capErr instanceof AiCapabilityError) return fail('CAPABILITY', 400, capErr.message);
    throw capErr;
  }

  // Endpoint/segredo ausentes são falha de configuração: nada de fetch com chave vazia.
  let callFn: () => Promise<Response>;
  try {
    callFn = dispatchProvider(provider, model, params.messages, params.tools, params.toolChoice, params.stream, {
      responseFormat: params.responseFormat,
      timeoutMs: TEST_TIMEOUT_MS,
      dns: params.dns,
      maxTokens: DIAGNOSTIC_MAX_TOKENS,
    });
  } catch (configErr) {
    if (configErr instanceof ProviderConfigError) {
      const alvo = provider.api_key_secret_name ?? provider.api_endpoint ?? provider.name;
      return fail('MISSING_KEY', 404, `${alvo}: ${errorText(configErr)}`);
    }
    throw configErr;
  }

  let response: Response;
  try {
    response = await callFn();
  } catch (netErr) {
    // fetch lançou/abortou — o estouro do AbortController cai aqui.
    return fail('NETWORK', 502, errorText(netErr));
  }

  const body = await bodyText(response);

  if (!response.ok) {
    const detail = `HTTP ${response.status}: ${body.slice(0, 300)}`;
    if (response.status === 429 || response.status === 402) return fail('QUOTA', 429, detail);
    if (response.status >= 500) return fail('NETWORK', 502, detail);
    return fail('CONTRACT', 400, detail);
  }

  if (params.stream) {
    // Streaming não traz JSON de uso: a validação é o evento ter chegado.
    if (body.trim() === '') return fail('CONTRACT', 400, 'Resposta vazia do provedor.');
    await registrarConsumo({ ok: true, code: null, usageUnknown: true });
    log.done(200, { provider: provider.name, test: true, streaming: true });
    return jsonResponse({
      ok: true,
      code: null,
      provider_id: provider.id,
      provider_name: provider.name,
      model_used: model,
      latency_ms: Date.now() - startTime,
      detail: 'streaming: eventos recebidos',
    }, 200, req);
  }

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return fail('CONTRACT', 400, 'Resposta do provedor nao e JSON valido.');
  }
  if (!Array.isArray(data['choices']) || data['choices'].length === 0) {
    return fail('CONTRACT', 400, 'Resposta do provedor fora da forma esperada (sem choices).');
  }

  const { inputTokens, outputTokens } = extractTokenUsage(data);
  await registrarConsumo({ ok: true, code: null, inputTokens, outputTokens });
  log.done(200, { provider: provider.name, test: true, tokens: inputTokens + outputTokens });
  // O corpo do sucesso carrega o provedor TESTADO — nunca o de outro serviço.
  return jsonResponse({
    ok: true,
    code: null,
    provider_id: provider.id,
    provider_name: provider.name,
    model_used: model,
    latency_ms: Date.now() - startTime,
    detail: firstMessageContent(data).slice(0, 200),
    input_tokens: inputTokens,
    output_tokens: outputTokens,
  }, 200, req);
}

/** Falha ao montar/executar o dispatch, na taxonomia do modo teste (IA-039). */
function classifyDispatchError(err: unknown): FailureClass {
  return err instanceof ProviderConfigError ? 'MISSING_KEY' : 'NETWORK';
}

/** Falha devolvida pelo provedor por HTTP, na mesma taxonomia (IA-040). */
function classifyHttpFailure(status: number): FailureClass {
  if (status === 429 || status === 402) return 'QUOTA';
  // 5xx: o provedor não entregou resposta utilizável (a taxonomia não tem balde próprio).
  if (status >= 500) return 'NETWORK';
  return 'CONTRACT';
}

/**
 * IA-040 — o corpo pede o MODO TESTE (`test === true`)?
 *
 * `enforceAiGuards` roda ANTES do parse do corpo (ordem preservada para o caminho normal),
 * então o corpo é espiado por CLONE só para saber se é teste — a requisição original segue
 * intacta para o parse. Corpo ausente/ilegível/inválido ⇒ `false` (fluxo comum, com guardas).
 */
async function isTestRequest(req: Request): Promise<boolean> {
  try {
    const raw = (await req.clone().json()) as Record<string, unknown> | null;
    return raw !== null && typeof raw === 'object' && raw['test'] === true;
  } catch {
    return false;
  }
}

/**
 * R2-API-032 — o diagnóstico de provedor exige papel de administrador ou
 * supervisor. Antes, bastava `test: true` no corpo para pular TODA a guarda e
 * fazer chamada paga sem cota nem registro.
 *
 * Falha FECHADA: erro na RPC nunca libera — 503, e nenhum fetch ao provedor.
 */
/**
 * IA-058 — finalidade (`use_for`) e modalidade da chamada, lidas do corpo por CLONE (a
 * requisição original segue intacta para o parse do handler). São o que dizem ao guard
 * QUAL capacidade checar no bloqueio por anomalia de consumo: sem elas o guard não
 * sabe qual `(modality, purpose)` está pausada. Corpo ilegível devolve `null` — o
 * handler responde 400 logo abaixo, antes de qualquer chamada ao provedor.
 */
const AI_PROXY_PURPOSES = new Set(['copilot', 'analysis', 'summary', 'tagging', 'auto_reply']);

async function espiarPedidoDeIA(req: Request): Promise<{ purpose: string | null; modality: string }> {
  try {
    const raw = (await req.clone().json()) as Record<string, unknown> | null;
    if (raw === null || typeof raw !== 'object') return { purpose: null, modality: 'text' };
    const useFor = raw['use_for'];
    const purpose = typeof useFor === 'string' && AI_PROXY_PURPOSES.has(useFor) ? useFor : 'copilot';
    // Mesmo critério do handler: conteúdo em PARTES (não texto puro) é vision.
    const messages = Array.isArray(raw['messages']) ? (raw['messages'] as unknown[]) : [];
    const temParte = messages.some((m) =>
      m !== null && typeof m === 'object' && Array.isArray((m as Record<string, unknown>)['content']));
    return { purpose, modality: temParte ? 'vision' : 'text' };
  } catch {
    return { purpose: null, modality: 'text' };
  }
}

async function exigirDiagnosticoAutorizado(req: Request, userId: string): Promise<Response | null> {
  try {
    const chamador = await createAuthedClient(req);
    const { data, error } = await chamador.rpc("is_admin_or_supervisor", { _user_id: userId });
    if (error) throw error;
    if (data !== true) return errorResponse("O diagnostico de provedor e restrito a administradores e supervisores.", 403, req);
    return null;
  } catch (_err) {
    return errorResponse("Nao foi possivel confirmar a permissao para o diagnostico.", 503, req);
  }
}

export async function handleAiProxy(
  req: Request,
  /**
   * IA-016 — dependências injetáveis do egress. Em produção o `Deno.serve` chama
   * `handleAiProxy(req)` e o `validatedAiFetch` usa o resolver de produção
   * (`denoAiHostResolver`). O contrato offline injeta um resolver porque o
   * endpoint de teste não resolve DNS. Nada aqui afrouxa a política: só o
   * RESOLVEDOR muda, a validação de política/IP privado continua a mesma.
   */
  deps: { dns?: AiHostResolver } = {},
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;
  const authCheck = await requireAuth(req);
  if (authCheck instanceof Response) return authCheck;
  const __uid = (authCheck as { userId: string }).userId;
  // IA-040/R2-API-032: o modo teste não roda `enforceAiGuards` (uma cota estourada
  // devolveria 429 e o painel mostraria falha genérica em vez do diagnóstico real),
  // mas isso NUNCA foi licença para chamada livre: o diagnóstico agora exige papel
  // de admin/supervisor via RPC, com falha FECHADA. Para requisições comuns o
  // guard roda exatamente como antes (mesma ordem/status).
  const pedidoDeDiagnostico = await isTestRequest(req);
  // Uma só leitura do corpo (clone) alimenta o bloqueio de capacidade (IA-058).
  const pedidoDeIA = espiarPedidoDeIA(req);
  // Resolvida UMA vez: o log do stream é assíncrono e não pode depender de nova leitura.
  const modalidadeDoPedido = (await pedidoDeIA).modality;
  const guarda = pedidoDeDiagnostico
    ? await exigirDiagnosticoAutorizado(req, __uid)
    // IA-058: a finalidade (`use_for`) e a modalidade do pedido vão para o guard, que
    // recusa SÓ a capacidade bloqueada por anomalia de consumo. `test` é diagnóstico
    // de admin e não chama a IA em produção; a leitura do corpo é feita sem consumir o
    // stream porque o handler já clona a requisição adiante.
    : await enforceAiGuards({
      functionName: "ai-proxy",
      userId: __uid,
      req,
      aiPurpose: (await pedidoDeIA).purpose,
      aiModality: (await pedidoDeIA).modality,
    });
  if (guarda) return guarda;

  const log = new Logger("ai-proxy");
  const userId = extractUserIdFromRequest(req);

  try {
    // O limite é POR USUÁRIO, decidido em `enforceAiGuards` acima (contador
    // compartilhado e atômico + cota diária, IA-043). O contador em memória por
    // IP saiu: era por isolate, zerava no cold start e fazia colegas atrás do
    // mesmo NAT dividirem a cota.
    const parsed = parseBody(AiProxySchema, await req.json());
    if (!parsed.success) return validationErrorResponse(parsed, req);

    const { messages, use_for, provider_id, tools, tool_choice, stream, response_format, test, requestId } = parsed.data;
    // O schema já aplica o default 'copilot'; o `?? ` só fecha o tipo (parseBody infere a entrada).
    const purpose = use_for ?? 'copilot';
    const isTest = test === true;
    const streamRequested = stream ?? false;
    // O conteúdo pode vir em partes (vision); a checagem de capacidade recusa a
    // modalidade quando o provedor não a declara, então o formato dos helpers vale aqui.
    // L-40 — CPF/CNPJ/cartão não vão legíveis para o provedor; a máscara é do SERVIDOR
    // porque o cliente não é confiável (bundle velho, integração externa).
    const chatMessages = redactAiMessages(messages) as ProxyMessage[];

    // IA-040: destino fixo. Sem `provider_id` não há provedor a diagnosticar.
    if (isTest && !provider_id) {
      return jsonResponse({
        ok: false,
        code: 'PROVIDER_REQUIRED',
        provider_id: null,
        provider_name: null,
        model_used: null,
        latency_ms: 0,
        detail: 'Informe provider_id para testar um provedor.',
      }, 400, req);
    }

    // SL-014/B5 — fora do diagnóstico o destino NÃO vem do corpo. Recusar é mais honesto
    // do que atender por outro provedor: era exatamente a escolha silenciosa (qualquer
    // provedor ativo cadastrado, inclusive `custom_webhook` com o segredo do servidor) o
    // defeito registrado. O destino é resolvido por finalidade + padrão (IA-034).
    if (!isTest && present(provider_id)) {
      return jsonResponse({
        error: {
          code: 'PROVIDER_ID_NOT_ALLOWED',
          message: 'provider_id so e aceito no diagnostico de provedor (test: true).',
        },
      }, 400, req);
    }

    // IA-036: o pedido de capacidade é derivado do corpo, nunca adivinhado.
    const need = capabilityNeedFromBody({
      messages: chatMessages,
      tools,
      tool_choice,
      stream: streamRequested,
      response_format,
    });

    const supabaseUrl = requireEnv("SUPABASE_URL");
    const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Roteamento determinístico: 0 padrão -> NO_PROVIDER, 2+ -> AMBIGUOUS_PROVIDER (nunca escolhe um).
    let provider: AiProviderRow;
    let routing: ReturnType<typeof resolveModel>;
    try {
      // SL-014/B5 — o filtro por id é do diagnóstico: fora dele o valor é `null`, para que
      // nenhum caminho volte a deixar o corpo escolher o destino.
      const requestedProviderId = isTest ? provider_id ?? null : null;
      const base = supabase.from('ai_providers').select('*');
      const filtered = requestedProviderId
        // sem filtro de is_active: o módulo distingue INATIVO (409) de inexistente (503)
        ? base.eq('id', requestedProviderId)
        : base.eq('is_active', true).contains('use_for', [purpose]).eq('is_default', true).order('id');
      const { data } = await filtered;
      provider = resolveProvider((data ?? []) as unknown as AiProviderRow[], purpose, requestedProviderId);
      // SL-014/B5 — modelo SEMPRE decidido pelo servidor: o corpo não tem mais `model`.
      routing = resolveModel(provider, null);
    } catch (routingErr) {
      if (routingErr instanceof AiRoutingError) {
        log.warn("Routing recusado", { code: routingErr.code, use_for: purpose, provider_id });
        // IA-040: no modo teste o roteamento também é diagnóstico (código + status coerentes).
        if (isTest) {
          return jsonResponse({
            ok: false,
            code: 'ROUTING',
            provider_id: provider_id ?? null,
            provider_name: null,
            model_used: null,
            latency_ms: 0,
            detail: routingErr.message,
          }, routingStatus(routingErr), req);
        }
        return routingErrorResponse(routingErr, req);
      }
      throw routingErr;
    }

    const providerType = provider.provider_type;
    const providerName = provider.name;

    // IA-040: modo teste sai ANTES do fallback, com destino fixo. R2-API-032:
    // conteúdo/modelo/orçamento são do SERVIDOR (o cliente não escolhe o que se
    // mede) e o consumo real é registrado com finalidade própria dentro de
    // `runProviderTest` — diagnóstico continua fora da cota diária do guard,
    // mas nunca mais sem registro.
    if (isTest) {
      return await runProviderTest({
        req, log, provider, model: resolveModel(provider, null).model,
        messages: DIAGNOSTIC_MESSAGES,
        tools: undefined, toolChoice: undefined, stream: streamRequested,
        responseFormat: undefined,
        need: capabilityNeedFromBody({
          messages: DIAGNOSTIC_MESSAGES,
          tools: undefined,
          tool_choice: undefined,
          stream: streamRequested,
          response_format: undefined,
        }),
        userId: __uid,
        requestId,
        dns: deps.dns,
      });
    }

    log.info("Routing AI call", { provider: providerName, type: providerType, use_for, model: routing.model });

    // SL-010 / IA-009 §2.2 — provedor DESLIGADO não é tocado nem por esta rota.
    // O gate do `ai-generate` cobre o roteador de produto; aqui é a rota de transporte,
    // que integração externa e bundle velho chamam direto. Sem esta checagem o kill
    // switch valeria só no caminho que ninguém usa para burlar. Diagnóstico (`test:true`)
    // sai antes, de propósito: ele existe para medir um provedor específico.
    if (!(await isAiProviderEnabled(providerType))) {
      const motivo = `Provedor de IA (${providerType}) desligado em feature_flags.`;
      log.warn("Provedor desligado por feature flag", { provider: providerName, type: providerType });
      return jsonResponse({ error: { code: "AI_DISABLED", message: motivo } }, 503, req);
    }

    // IA-036: capacidade declarada ANTES do dispatch — o cliente recebe o `code` da
    // capacidade (mesmo formato do erro de roteamento), não um 5xx opaco.
    try {
      assertCapabilities(provider, need);
    } catch (capErr) {
      if (capErr instanceof AiCapabilityError) {
        log.warn("Capacidade nao declarada pelo provedor", { code: capErr.code, provider: providerName, use_for: purpose });
        return jsonResponse({ error: { code: capErr.code, message: capErr.message } }, 400, req);
      }
      throw capErr;
    }

    // Política do servidor vira mensagem própria; nenhuma mensagem do cliente é removida/reescrita (IA-037).
    const finalMessages = composeMessages(provider.system_prompt, chatMessages);

    // Auditoria da substituição de modelo (IA-035). Desde SL-014/B5 o corpo não carrega
    // `model`: `model_requested` só sai não-nulo se o próprio servidor pedir um modelo.
    const modelMetadata = {
      model_requested: routing.modelRequested,
      model_used: routing.model,
      model_substituted: routing.modelSubstituted,
    };

    // IA-039: fallback EXPLÍCITO. `allow_fallback === true` é CONDIÇÃO NECESSÁRIA (padrão
    // = negado) e o destino só vem de `config.fallback_provider_id` — o OpenRouter fixo por
    // env deixou de ser destino. Em modo teste (destino fixo) nunca há troca.
    // IA-039: autorização e destino valem apenas como CHAVE PRÓPRIA do config — herança de
    // protótipo (ex.: config literal com `__proto__`) não autoriza troca de fornecedor.
    const originConfig = ownConfig(provider.config);
    const fallbackAllowed = !isTest && originConfig.allow_fallback === true;
    const rawFallbackId = originConfig.fallback_provider_id;
    const fallbackProviderId = typeof rawFallbackId === 'string' && rawFallbackId.trim() !== ''
      ? rawFallbackId
      : null;

    /**
     * Destino do fallback: precisa existir em `ai_providers`, estar ativo e ser DIFERENTE
     * da origem. Sem autorização (ou sem destino válido) não há troca de fornecedor.
     */
    const loadFallbackTarget = async (): Promise<AiProviderRow | null> => {
      if (!fallbackAllowed || fallbackProviderId === null) return null;
      const { data } = await supabase.from('ai_providers').select('*').eq('id', fallbackProviderId);
      const rows = (data ?? []) as unknown as AiProviderRow[];
      const target = rows.find((row) => row?.id === fallbackProviderId) ?? null;
      if (target === null) return null;
      // Mesma linha da origem e provedor desligado não são destinos aceitáveis.
      // O destino do fallback também respeita o kill switch do §2.2.
      if (target.id !== provider.id && target.is_active === true) {
        return (await isAiProviderEnabled(target.provider_type)) ? target : null;
      }
      return null;
    };

    /** IA-039: o destino também precisa COBRIR o pedido (formato/capacidade) — nada de troca cega. */
    const coveredFallbackTarget = async (): Promise<AiProviderRow | null> => {
      const target = await loadFallbackTarget();
      if (target === null) return null;
      try {
        assertCapabilities(target, need);
        return target;
      } catch (capErr) {
        if (capErr instanceof AiCapabilityError) {
          log.warn("Fallback recusado: destino nao declara capacidade", { code: capErr.code, provider: target.name });
          return null;
        }
        throw capErr;
      }
    };

    const startTime = Date.now();
    let response: Response;
    let usedFallback = false;
    let modelUsed = routing.model;
    let fallbackReason: FailureClass | null = null;
    let fallbackTo: FallbackDestination | null = null;

    try {
      const callFn = dispatchProvider(provider, modelUsed, finalMessages, tools, tool_choice, streamRequested, { responseFormat: response_format, dns: deps.dns });
      response = await withRetry(callFn, 2, 500);
    } catch (dispatchErr) {
      fallbackReason = classifyDispatchError(dispatchErr);
      const target = await coveredFallbackTarget();
      // Sem autorização/destino válido o erro REAL sobe (nenhuma troca silenciosa).
      if (target === null) throw dispatchErr;
      log.warn("Dispatch falhou, usando o fallback configurado", {
        provider: providerName, fallback_to: target.name, reason: fallbackReason, error: errorText(dispatchErr),
      });
      fallbackTo = { id: target.id, name: target.name };
      modelUsed = resolveModel(target, null).model;
      response = await withRetry(
        dispatchProvider(target, modelUsed, composeMessages(target.system_prompt, chatMessages), tools, tool_choice, streamRequested, { responseFormat: response_format, dns: deps.dns }),
        2,
        500,
      );
      usedFallback = true;
    }

    const durationMs = Date.now() - startTime;

    if (!response.ok && !usedFallback) {
      const errText = await bodyText(response);
      log.warn("Provider returned error", {
        status: response.status, provider: providerName, error: errText.slice(0, 200),
      });

      if (response.status === 429) return errorResponse("Limite de requisicoes excedido. Tente novamente.", 429, req);
      if (response.status === 402) return errorResponse("Creditos insuficientes. Adicione creditos.", 402, req);

      fallbackReason = classifyHttpFailure(response.status);
      const target = await coveredFallbackTarget();
      if (target !== null) {
        log.warn("Falha do provedor, usando o fallback configurado", {
          provider: providerName, status: response.status, fallback_to: target.name, reason: fallbackReason,
        });
        fallbackTo = { id: target.id, name: target.name };
        modelUsed = resolveModel(target, null).model;
        response = await withRetry(
          dispatchProvider(target, modelUsed, composeMessages(target.system_prompt, chatMessages), tools, tool_choice, streamRequested, { responseFormat: response_format, dns: deps.dns }),
          2,
          500,
        );
        usedFallback = true;
      }
      // Sem destino válido a resposta original segue para o erro abaixo: o cliente vê a
      // falha do provedor de origem, não um 200 de outro fornecedor.
    }

    // IA-039: motivo e destino SEMPRE explícitos na auditoria (null quando não houve troca).
    const fallbackMetadata = {
      fallback_allowed: fallbackAllowed,
      fallback_reason: fallbackReason,
      fallback_to: fallbackTo ?? null,
      fallback_used: usedFallback,
    };

    if (!response.ok) {
      const errText = await bodyText(response);
      log.error("Final provider error", { status: response.status, error: errText.slice(0, 200) });
      await logAiUsageDetached({
        functionName: 'ai-proxy', userId,
        // IA-051 — id do clique (IA-048) no log de consumo.
        requestId,
        // IA-052 — rota EFETIVA. Quando houve troca, quem atendeu foi o destino
        // do fallback, não o provedor configurado: é isso que a etapa exige que
        // o log diga. O tipo do destino não é medido neste caminho, então vai
        // nulo em vez de herdar o tipo do provedor de origem (não inferir).
        providerId: usedFallback && fallbackTo !== null ? fallbackTo.id : provider.id,
        providerType: usedFallback ? null : providerType,
        providerName: usedFallback && fallbackTo !== null ? fallbackTo.name : providerName,
        purpose,
        // IA-058 — a modalidade REAL vai ao log: é por (modality, purpose) que o
      // bloqueio por anomalia pausa exatamente a capacidade afetada. 'text' fixo faria
      // uma visão bloqueada recusar chamada de texto.
      modality: modalidadeDoPedido,
        modelRequested: routing.model,
        fallbackUsed: usedFallback,
        model: modelUsed,
        durationMs, status: 'error',
        errorMessage: "HTTP " + response.status,
        metadata: {
          ...modelMetadata, model_used: modelUsed, model_resolved: routing.model,
          ...fallbackMetadata,
        },
      });
      return errorResponse("Erro do provedor: " + response.status, 502, req);
    }

    if (streamRequested) {
      log.done(200, { provider: usedFallback && fallbackTo !== null ? fallbackTo.name : providerName, streaming: true });
      // IA-053 — o stream é CHAMADA PAGA e, até aqui, não deixava linha nenhuma:
      // o `return` acontecia antes de qualquer registro. O consumo de um stream
      // só é conhecível no FIM (ou no cancelamento), então o corpo é embrulhado —
      // `medirStream` observa o que passou e chama o registrador UMA vez, sem
      // atrasar nem alterar um byte do que o cliente recebe.
      const corpoMedido = medirStream(response.body, (desfecho) =>
        logAiUsageDetached({
          functionName: 'ai-proxy', userId,
          requestId,
          // IA-052 — mesma rota efetiva do caminho não-streaming.
          providerId: usedFallback && fallbackTo !== null ? fallbackTo.id : provider.id,
          providerType: usedFallback ? null : providerType,
          providerName: usedFallback && fallbackTo !== null ? fallbackTo.name : providerName,
          purpose,
          // IA-058 — a modalidade REAL vai ao log: é por (modality, purpose) que o
      // bloqueio por anomalia pausa exatamente a capacidade afetada. 'text' fixo faria
      // uma visão bloqueada recusar chamada de texto.
      modality: modalidadeDoPedido,
          modelRequested: routing.model,
          fallbackUsed: usedFallback,
          model: modelUsed,
          // Mediu? grava o número. Não mediu? NULL + `usage_unknown` — NUNCA zero
          // por falta de dado: é literalmente o aceite desta etapa.
          inputTokens: desfecho.usage?.inputTokens,
          outputTokens: desfecho.usage?.outputTokens,
          usageUnknown: desfecho.usage === null,
          durationMs,
          status: desfecho.error !== null
            ? 'error'
            : desfecho.cancelled
              ? 'cancelled'
              : usedFallback ? 'fallback' : 'success',
          errorMessage: desfecho.error,
          metadata: {
            ...modelMetadata, model_used: modelUsed, model_resolved: routing.model,
            ...fallbackMetadata,
            // Fatos medidos do stream: lastro para quem for estimar o consumo.
            streaming: true,
            stream_completed: desfecho.completed,
            stream_cancelled: desfecho.cancelled,
            stream_bytes: desfecho.bytes,
            stream_chunks: desfecho.chunks,
          },
        }),
      );
      return new Response(corpoMedido ?? response.body, {
        headers: { ...Object.fromEntries(response.headers), 'Content-Type': 'text/event-stream' },
      });
    }

    const data = await response.json();
    const { inputTokens, outputTokens, model } = extractTokenUsage(data);

    await logAiUsageDetached({
      functionName: 'ai-proxy', userId,
      // IA-051 — id do clique (IA-048) no log de consumo.
      requestId,
      // IA-052 — rota efetiva (mesma regra do log de erro: no fallback, quem
      // atendeu é o destino). `modality` é texto: o ai-proxy só proxya chat.
      providerId: usedFallback && fallbackTo !== null ? fallbackTo.id : provider.id,
      providerType: usedFallback ? null : providerType,
      providerName: usedFallback && fallbackTo !== null ? fallbackTo.name : providerName,
      purpose,
      // IA-058 — a modalidade REAL vai ao log: é por (modality, purpose) que o
      // bloqueio por anomalia pausa exatamente a capacidade afetada. 'text' fixo faria
      // uma visão bloqueada recusar chamada de texto.
      modality: modalidadeDoPedido,
      modelRequested: routing.model,
      fallbackUsed: usedFallback,
      model: model || modelUsed || null,
      inputTokens, outputTokens, durationMs,
      status: usedFallback ? 'fallback' : 'success',
      metadata: {
        ...modelMetadata, model_used: modelUsed, model_resolved: routing.model,
        ...fallbackMetadata,
      },
    });

    log.done(200, { provider: usedFallback && fallbackTo !== null ? fallbackTo.name : providerName, tokens: inputTokens + outputTokens });
    // IA-048: ecoa o identificador da requisição no corpo (só eco — sem efeito novo),
    // para o cliente descartar uma resposta que já não pertence ao contexto atual.
    const proxyBody = requestId && data && typeof data === 'object' && !Array.isArray(data)
      ? { ...(data as Record<string, unknown>), requestId }
      : data;
    return jsonResponse(proxyBody, 200, req);

  } catch (error) {
    log.error("Proxy error", { error: error instanceof Error ? error.message : String(error) });
    return errorResponse(error instanceof Error ? error.message : 'Unknown error', 500, req);
  }
}

if (import.meta.main) Deno.serve((req) => handleAiProxy(req));
