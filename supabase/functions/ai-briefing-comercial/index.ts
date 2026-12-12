import { handleCors, errorResponse, jsonResponse, requireAuth, Logger } from "../_shared/validation.ts";
import { parseBody, validationErrorResponse } from "../_shared/schemas.ts";
import { extractUserIdFromRequest } from "../_shared/ai-usage.ts";
import { generateWithRouting, type GenerateParams, type GenerateResult } from "../_shared/ai-generate.ts";
import { enforceAiGuards } from "../_shared/ai-guards.ts";
import { parseJsonObject } from "../_shared/ai-json.ts";
import { BriefingComercialEnvelope, buildAiEnvelope, parseModelOutput } from "../_shared/ai-response-contracts.ts";
import { AiBriefingComercialSchema } from "../_shared/schemas.ts";

export interface AiBriefingComercialDeps {
  authorize?: (req: Request) => Promise<{ userId: string } | Response>;
  enforceGuards?: (opts: { functionName: string; userId: string; req: Request }) => Promise<Response | null>;
  generate?: (params: GenerateParams) => Promise<GenerateResult>;
}

export async function handleAiBriefingComercial(
  req: Request,
  deps: AiBriefingComercialDeps = {},
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;
  const authorize = deps.authorize ?? requireAuth;
  const authCheck = await authorize(req);
  if (authCheck instanceof Response) return authCheck;
  const __uid = (authCheck as { userId: string }).userId;
  const guards = deps.enforceGuards ?? enforceAiGuards;
  const __guard = await guards({ functionName: "ai-briefing-comercial", userId: __uid, req });
  if (__guard) return __guard;

  const log = new Logger("ai-briefing-comercial");
  const userId = extractUserIdFromRequest(req);

  try {
    const parsed = parseBody(AiBriefingComercialSchema, await req.json());
    if (!parsed.success) return validationErrorResponse(parsed, req);
    const { messages } = parsed.data;
    const requestId = parsed.data.requestId ?? null;

    const systemPrompt = `Você é um analista comercial B2B de brindes corporativos. Extraia da conversa SOMENTE o que o cliente disse, sem inventar.

Responda APENAS em JSON:
{
  "finalidade": "<para que é o brinde, ex.: evento, lembrança, campanha — 'não informado' se não houver>",
  "publico": "<quem recebe, ex.: colaboradores, clientes VIP — 'não informado' se não houver>",
  "quantidade": "<quantidade citada pelo cliente, como texto — 'não informado' se não houver>",
  "orcamento": "<valor/faixa citada pelo cliente, como texto — 'não informado' se não houver>"
}

Nunca estime ou arredonde um número que o cliente não disse.`;

    const conversationHistory = Array.isArray(messages)
      ? messages.slice(-30).map((m) => ({
          role: m.sender === 'agent' ? 'assistant' : 'user',
          content: String(m.content || ''),
        }))
      : [];

    const generateParams: GenerateParams = {
      purpose: 'copilot',
      functionName: 'ai-briefing-comercial',
      userId,
      system: systemPrompt,
      messages: [...conversationHistory, { role: "user", content: "Monte o briefing comercial desta conversa." }],
      temperature: 0.2,
    };

    const generate = deps.generate;
    const { response, data } = generate
      ? await generate({ ...generateParams, requestId })
      : await generateWithRouting({ ...generateParams, requestId });

    if (!response.ok || !data) {
      if (response.status === 429) return errorResponse("Limite de requisicoes excedido.", 429, req);
      if (response.status === 402) return errorResponse("Creditos insuficientes.", 402, req);
      throw new Error(`AI gateway error [${response.status}]`);
    }

    const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })
      .choices?.[0]?.message?.content;

    const rawOutput = parseJsonObject(content as string);

    const validated = parseModelOutput(BriefingComercialEnvelope, rawOutput);
    if (!validated.ok) {
      log.warn("Model output rejected by contract", {
        errors: validated.errors.map((i) => `${i.path}: ${i.message}`).slice(0, 8),
      });
      return jsonResponse(buildAiEnvelope({
        capability: 'ai-briefing-comercial',
        status: 'error',
        error: 'Resposta do modelo fora do contrato.',
        evidence: { errors: validated.errors },
      }), 502, req);
    }

    log.done(200);
    return jsonResponse({ ...validated.data, requestId: requestId ?? undefined }, 200, req);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    log.error("Unhandled error", { error: errorMessage });
    return errorResponse(errorMessage, 500, req);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleAiBriefingComercial(req));
}
