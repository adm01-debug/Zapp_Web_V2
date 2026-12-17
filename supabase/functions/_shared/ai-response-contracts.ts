/**
 * Contratos de SAÍDA do modelo (etapa IA-025 do plano de IA).
 *
 * Antes deste módulo, cada Edge Function de IA validava a resposta do modelo no
 * braço: `JSON.parse` + regex + coerção manual, cada uma inventando o próprio
 * default (`sentimentScore ??? 50`, `customerSatisfaction ??? 3`,
 * `churnRisk || 'low'`, `keyPoints.slice(0, 5)`). Isso transformava um modelo
 * que devolvia lixo em uma análise plausível — silenciosamente errada.
 *
 * Regra de ouro deste contrato:
 *   1. Campo opcional AUSENTE permanece ausente (`undefined`) — nunca ganha
 *      default. Quem consome decide o que fazer com a ausência.
 *   2. Valor com TIPO ou FAIXA errada é REJEITADO, não corrigido/coagido.
 *      `'80'` não vira 80; `'purple'` não vira `'neutro'`.
 *   3. `buildAiEnvelope` só escreve as chaves que receberam valor — nada de
 *      `context: undefined` poluindo o objeto serializado.
 *
 * Uso:
 *   const parsed = parseModelOutput(ConversationAnalysisOutput, rawJson);
 *   if (!parsed.ok) return buildAiEnvelope({ capability, status: 'error', error: parsed.errors });
 *   return buildAiEnvelope({ capability, status: 'ok', data: parsed.data });
 *
 * Os vocabulários canônicos de sentimento/urgência vivem em `ai-vocabulary.ts`
 * (fonte única): o enum do schema é construído A PARTIR deles, então não existe
 * lista duplicada para dessincronizar.
 */
import { z } from "npm:zod@3.23.8";
import { SENTIMENT_VALUES, URGENCY_VALUES } from "./ai-vocabulary.ts";

// `SENTIMENT_VALUES`/`URGENCY_VALUES` podem chegar como tupla `as const` ou como
// array largo, dependendo de quem os declara. O cast normaliza o tipo para o
// que `z.enum` exige sem alterar nada em runtime — os valores continuam sendo
// exatamente os do vocabulário canônico.
type EnumValues = readonly [string, ...string[]];
const asEnumValues = (values: readonly string[]): EnumValues =>
  values as unknown as EnumValues;

// ─── Vocabulários fixos do domínio ───────────────────────────
// Espelham os literais já usados nas Edge Functions e na coluna do banco.
export const DEPARTMENT_VALUES = [
  "vendas",
  "compras",
  "logistica",
  "rh",
  "financeiro",
  "sac",
  "outros",
] as const;

export const CONVERSATION_STATUS_VALUES = [
  "resolvido",
  "pendente",
  "aguardando_cliente",
  "aguardando_atendente",
  "escalado",
] as const;

export const CHURN_RISK_VALUES = ["low", "medium", "high"] as const;

// ─── Blocos reutilizados entre as capacidades ────────────────
const departmentSchema = z.enum(DEPARTMENT_VALUES);
const conversationStatusSchema = z.enum(CONVERSATION_STATUS_VALUES);
const churnRiskSchema = z.enum(CHURN_RISK_VALUES);
const sentimentSchema = z.enum(asEnumValues(SENTIMENT_VALUES));
const urgencySchema = z.enum(asEnumValues(URGENCY_VALUES));

/** Notas 1-10 da atuação do atendente. Objeto opcional; quando presente, os
 *  quatro eixos são obrigatórios (nota parcial não é nota). */
export const AgentPerformanceSchema = z.object({
  empathy: z.number().min(1).max(10),
  clarity: z.number().min(1).max(10),
  efficiency: z.number().min(1).max(10),
  knowledge: z.number().min(1).max(10),
});

// ─── Capacidade: análise de conversa ─────────────────────────
/**
 * Saída esperada de `ai-conversation-analysis`.
 * Opcionais (`sentimentScore`, `customerSatisfaction`, `agentPerformance`,
 * `churnRisk`, `salesOpportunity`) NÃO têm default: ausência é ausência.
 */
export const ConversationAnalysisOutput = z.object({
  department: departmentSchema,
  relationshipType: z.string(),
  summary: z.string().min(1),
  status: conversationStatusSchema,
  keyPoints: z.array(z.string()).max(5),
  nextSteps: z.array(z.string()),
  sentiment: sentimentSchema,
  sentimentScore: z.number().min(0).max(100).optional(),
  customerSatisfaction: z.number().min(1).max(5).optional(),
  topics: z.array(z.string()).max(5),
  urgency: urgencySchema,
  agentPerformance: AgentPerformanceSchema.optional(),
  churnRisk: churnRiskSchema.optional(),
  salesOpportunity: z.string().nullable().optional(),
});

// ─── Capacidade: resumo de conversa ──────────────────────────
/**
 * Mesmos campos da análise. `department` e `relationshipType` são OPCIONAIS
 * aqui porque o resumo pode não devolvê-los — e, quando não devolve, o campo
 * fica ausente em vez de receber `'outros'`/`'não identificado'` inventado.
 */
export const ConversationSummaryOutput = ConversationAnalysisOutput.extend({
  department: departmentSchema.optional(),
  relationshipType: z.string().optional(),
});

// ─── Capacidade: respostas sugeridas ─────────────────────────
/** `ai-suggest-reply` devolve EXATAMENTE 3 sugestões. */
export const SuggestedReplyItemSchema = z.object({
  type: z.string(),
  text: z.string().min(1),
  emoji: z.string().optional(),
  // `source` é pedido pelo prompt (título do artigo da KB) e exibido pela
  // interface. Sem a chave aqui, o parse o descartaria em silêncio e a fonte
  // sumiria da tela — sem erro nenhum.
  source: z.string().nullable().optional(),
});

export const SuggestedRepliesOutput = z
  .array(SuggestedReplyItemSchema)
  .length(3);

/**
 * Envelope que o modelo devolve para esta capacidade: `{ "suggestions": [ ... ] }`.
 *
 * O array é obrigatório, do tipo array e com EXATAMENTE 3 itens válidos: um
 * `suggestions` ausente, em string/objeto, com quantidade diferente ou com texto
 * vazio é REJEITADO aqui — não entra no render normal com forma errada.
 */
export const SuggestedRepliesEnvelope = z.object({
  suggestions: SuggestedRepliesOutput,
});

// ─── Capacidade: auto-tag ────────────────────────────────────
/** `ai-auto-tag` devolve tags com confiança em 0-1 (não 0-100). */
export const AutoTagItemSchema = z.object({
  name: z.string().min(1),
  // Confiança OPCIONAL: ausente é ausente. O consumidor grava `null` (a coluna
  // aceita null) em vez de inventar 0 — o código antigo coagia
  // `Number(t.confidence) || 0`. Quando vem, é número em 0-1 (não percentual).
  confidence: z.number().min(0).max(1).optional(),
});

export const AutoTagOutput = z.object({
  tags: z.array(AutoTagItemSchema),
});

// ─── Capacidade: chatbot L1 ──────────────────────────────────
/**
 * Saída esperada de `chatbot-l1`.
 *
 * `confidence` é NÚMERO de verdade: `'0.9'` (string) ou `95` (percentual) são
 * REJEITADOS em vez de coagidos — o código antigo comparava
 * `result.confidence < 0.6` sobre o que viesse, e uma string passava batido.
 * Ausente continua ausente (não vira 0).
 *
 * `detected_sentiment` é o sentimento CANÔNICO (pt-BR). O legado em inglês é
 * traduzido e o valor desconhecido é omitido ANTES de chegar aqui — o contrato
 * não adivinha sentimento.
 */
export const ChatbotL1Output = z.object({
  handled: z.boolean(),
  response: z.string().min(1),
  transfer_to_human: z.boolean(),
  transfer_reason: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1).optional(),
  matched_article: z.string().nullable().optional(),
  // IA-087: id do artigo citado. Tolerante de propósito — tipo errado aqui NÃO
  // pode virar `invalid_output` (calaria o bot); a validação contra os artigos
  // injetados acontece depois, em `validateCitation`.
  matched_article_id: z.unknown().optional(),
  detected_intent: z.string().nullable().optional(),
  detected_sentiment: sentimentSchema.optional(),
});

// ─── Capacidade: tratamento de objeção ───────────────────────
export const ObjectionHandlerEnvelope = z.object({
  objectionType: z.enum(['preco', 'prazo', 'quantidade_minima', 'concorrente', 'chefe', 'qualidade', 'frete', 'generica']),
  isSmokescreen: z.boolean(),
  confidence: z.number().min(0).max(1),
  brindeLetter: z.enum(['B', 'R', 'I', 'N', 'D', 'E']).optional(),
  script: z.array(z.string().min(1)).min(1),
  suggestedReply: z.string().min(1),
  coaching: z.string().optional(),
});

// ─── Capacidade: âncora de preço ─────────────────────────────
export const PriceAnchorEnvelope = z.object({
  triggered: z.boolean(),
  strategy: z.string().optional(),
  anchorScript: z.string(),
  costPerUseScript: z.string(),
  reframing: z.string().optional(),
  confidence: z.number().min(0).max(1),
});

// ─── Capacidade: risco de perda ──────────────────────────────
export const LossRiskEnvelope = z.object({
  level: z.enum(['low', 'medium', 'high']),
  riskScore: z.number().min(0).max(100),
  signals: z.array(z.string()),
  recoveryAction: z.string(),
  script: z.string(),
  urgency: z.enum(['now', 'today', 'this_week', 'monitor']),
});

// ─── Capacidade: calculadora de prazo ────────────────────────
export const DeadlineCalculatorEnvelope = z.object({
  feasibility: z.enum(['ok', 'tight', 'impossible']),
  productionDays: z.number().int().min(0),
  daysUntilEvent: z.number().int().nullable(),
  lastOrderDate: z.string().nullable(),
  message: z.string().min(1),
  alternatives: z.array(z.string()),
  urgencyLevel: z.enum(['low', 'medium', 'high', 'critical']),
});

// ─── Capacidade: temperatura do lead ─────────────────────────
export const LeadTemperatureEnvelope = z.object({
  temperature: z.number().min(0).max(100),
  temperatureLabel: z.enum(['cold', 'warm', 'hot']),
  interestScore: z.number().min(0).max(100),
  urgencyScore: z.number().min(0).max(100),
  capacityScore: z.number().min(0).max(100),
  signals: z.array(z.string()),
  recommendedAction: z.string().min(1),
  nextBestOffer: z.string(),
});

// ─── Capacidade: recomendação de produto ─────────────────────
const ProductRecommendationItemSchema = z.object({
  product: z.string().min(1),
  category: z.string().min(1),
  reasoning: z.string(),
  estimatedPrice: z.string(),
  confidence: z.number().min(0).max(1),
  urgency: z.enum(['low', 'medium', 'high']),
});

export const ProductRecommendationEnvelope = z.object({
  recommendations: z.array(ProductRecommendationItemSchema).min(1).max(3),
  topPick: z.string().min(1),
  upsellOpportunity: z.string(),
});

// ─── Capacidade: briefing comercial (IA-151) ─────────────────
export const BriefingComercialEnvelope = z.object({
  finalidade: z.string().min(1),
  publico: z.string().min(1),
  quantidade: z.string().min(1),
  orcamento: z.string().min(1),
});

// ─── Capacidade: análise multimodal ──────────────────────────
export const MultimodalAnalysisEnvelope = z.object({
  description: z.string().min(1),
  extractedText: z.array(z.string()),
  dominantColors: z.array(z.string()),
  keyElements: z.array(z.string()),
  brandingOpportunity: z.string(),
  suggestedReply: z.string().min(1),
  confidence: z.number().min(0).max(1),
});

// ─── Capacidade: transcrição de áudio (IA-025) ───────────────
/**
 * Resposta do provedor de transcrição: `text` tem de existir e ser string.
 * String VAZIA é válida (áudio sem fala); ausente ou de outro tipo é falha.
 */
export const TranscriptionProviderOutput = z.object({ text: z.string() }).passthrough();

// ─── Capacidade: comando de voz (IA-025) ─────────────────────
export const VOICE_AGENT_ACTIONS = ["search", "filter", "navigate", "sort", "clear", "answer"] as const;

/**
 * Argumentos da ferramenta `execute_voice_command`. Sem teto em `response`: o
 * corte em 500 caracteres continua na sanitização do handler. `data` é
 * conferido campo a campo pela sanitização (rotas, ordenação, filtros).
 */
export const VoiceAgentRawOutput = z.object({
  action: z.enum(VOICE_AGENT_ACTIONS),
  response: z.string().trim().min(1),
  data: z.record(z.unknown()).nullable().optional(),
});

// ─── Tipos inferidos (o "por capacidade" do consumidor) ──────
export type ConversationAnalysisOutput = z.infer<typeof ConversationAnalysisOutput>;
export type ConversationSummaryOutput = z.infer<typeof ConversationSummaryOutput>;
export type SuggestedRepliesOutput = z.infer<typeof SuggestedRepliesOutput>;
export type AutoTagOutput = z.infer<typeof AutoTagOutput>;
export type ChatbotL1Output = z.infer<typeof ChatbotL1Output>;
export type AgentPerformance = z.infer<typeof AgentPerformanceSchema>;
export type ObjectionHandlerEnvelope = z.infer<typeof ObjectionHandlerEnvelope>;
export type PriceAnchorEnvelope = z.infer<typeof PriceAnchorEnvelope>;
export type LossRiskEnvelope = z.infer<typeof LossRiskEnvelope>;
export type DeadlineCalculatorEnvelope = z.infer<typeof DeadlineCalculatorEnvelope>;
export type LeadTemperatureEnvelope = z.infer<typeof LeadTemperatureEnvelope>;
export type ProductRecommendationEnvelope = z.infer<typeof ProductRecommendationEnvelope>;
export type BriefingComercialEnvelope = z.infer<typeof BriefingComercialEnvelope>;
export type MultimodalAnalysisEnvelope = z.infer<typeof MultimodalAnalysisEnvelope>;
export type VoiceAgentRawOutput = z.infer<typeof VoiceAgentRawOutput>;

// ─── Parser com erros achatados ──────────────────────────────
/** Erro de contrato com o caminho achatado (ex.: `keyPoints.5`). */
export interface ContractIssue {
  path: string;
  message: string;
}

export type ParseModelOutputResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: ContractIssue[] };

/**
 * Valida a saída crua do modelo contra um schema, sem coagir nada:
 * - sucesso  → `{ ok: true, data }` com o valor já tipado;
 * - falha    → `{ ok: false, errors }`, cada erro com `path` achatado
 *   (`resultado.error.issues[i].path.join('.')`).
 *
 * O `path` achatado é o que permite apontar o índice exato de um array
 * (`keyPoints.5`) em vez do genérico `keyPoints`.
 */
export function parseModelOutput<T>(
  schema: z.ZodType<T>,
  raw: unknown,
): ParseModelOutputResult<T> {
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })),
  };
}

// ─── Envelope comum de execução ──────────────────────────────
export type AiRunStatus = "ok" | "partial" | "error";

export interface AiEnvelopeInput<T = unknown> {
  capability: string;
  status: AiRunStatus;
  context?: unknown;
  evidence?: unknown;
  error?: unknown;
  data?: T;
}

/**
 * Envelope comum a toda execução de IA, para observabilidade uniforme.
 *
 * Só escreve as chaves que receberam um valor NÃO-`undefined` — assim uma
 * capacidade que não produz `evidence` não carrega `evidence: undefined` no
 * objeto (que sumiria no `JSON.stringify` de qualquer forma, mas mentiria em
 * `'evidence' in envelope`). `null` explícito É preservado: significa "sei que
 * não há", diferente de "não se aplica".
 */
export function buildAiEnvelope<T = unknown>(
  input: AiEnvelopeInput<T>,
): { capability: string; status: AiRunStatus } & Partial<{
  context: unknown;
  evidence: unknown;
  error: unknown;
  data: T;
}> {
  const envelope: {
    capability: string;
    status: AiRunStatus;
    context?: unknown;
    evidence?: unknown;
    error?: unknown;
    data?: T;
  } = { capability: input.capability, status: input.status };

  if (input.context !== undefined) envelope.context = input.context;
  if (input.evidence !== undefined) envelope.evidence = input.evidence;
  if (input.error !== undefined) envelope.error = input.error;
  if (input.data !== undefined) envelope.data = input.data;

  return envelope;
}
