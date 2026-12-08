import {
  handleCors, errorResponse, jsonResponse,
  sanitizeString, isValidUUID, checkRateLimit, getClientIP, Logger, requireAuth,
} from "../_shared/validation.ts";
import { AiEnhanceMessageSchema, parseBody, validationErrorResponse } from "../_shared/schemas.ts";
import { extractUserIdFromRequest } from "../_shared/ai-usage.ts";
import { generateWithRouting } from "../_shared/ai-generate.ts";
import { enforceAiGuards } from "../_shared/ai-guards.ts";
import { avisoDeNumeros, conferirNumeros } from "../_shared/preservar-numeros.ts";

const tonePrompts: Record<string, string> = {
  professional: "Reescreva a mensagem abaixo de forma mais profissional, clara e educada. Mantenha o mesmo significado mas use linguagem corporativa e polida.",
  casual: "Reescreva a mensagem abaixo de forma mais casual, amigável e descontraída. Mantenha o mesmo significado mas use linguagem informal e acolhedora.",
  persuasive: "Reescreva a mensagem abaixo de forma mais persuasiva e convincente. Mantenha o mesmo significado mas torne-a mais impactante e motivadora.",
  empathetic: "Reescreva a mensagem abaixo de forma mais empática e acolhedora. Mantenha o mesmo significado mas demonstre compreensão e cuidado com o cliente.",
  concise: "Reescreva a mensagem abaixo de forma mais concisa e direta. Remova redundâncias e mantenha apenas o essencial, sem perder o significado.",
  detailed: "Reescreva a mensagem abaixo de forma mais detalhada e explicativa. Expanda as ideias para que fique mais completa e informativa.",
};

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;
  const authCheck = await requireAuth(req);
  if (authCheck instanceof Response) return authCheck;
  const __uid = (authCheck as { userId: string }).userId;
  const __guard = await enforceAiGuards({ functionName: "ai-enhance-message", userId: __uid, req, aiPurpose: "copilot" });
  if (__guard) return __guard;


  const log = new Logger("ai-enhance-message");
  const userId = extractUserIdFromRequest(req);

  try {
    const ip = getClientIP(req);
    const { allowed } = checkRateLimit(`enhance:${ip}`, 20, 60_000);
    if (!allowed) return errorResponse("Limite de requisições excedido. Tente novamente em 1 minuto.", 429, req);

    const parsed = parseBody(AiEnhanceMessageSchema, await req.json());
    if (!parsed.success) return validationErrorResponse(parsed, req);

    const { message, tone, contactName } = parsed.data;
    // IA-048: identidade da requisição, ecoada no corpo (só eco — sem efeito novo).
    const requestId = parsed.data.requestId ?? null;
    const systemPrompt = tonePrompts[tone as string];

    const firstName = contactName ? contactName.split(' ')[0] : null;
    const humanizationRule = firstName && firstName !== 'Cliente'
      ? `\n- REGRA CRÍTICA DE HUMANIZAÇÃO: O nome do cliente é "${firstName}". A mensagem reescrita DEVE obrigatoriamente começar mencionando o nome "${firstName}" de forma natural e humana (ex: "${firstName}, entendi sua solicitação..." ou "${firstName}, vou verificar isso..."). O cliente JAMAIS deve perceber que a resposta foi gerada por IA. Isso é OBRIGATÓRIO.`
      : '';

    log.info("Enhancing message", { tone, len: message.length, hasContactName: !!firstName });

    const { response, data } = await generateWithRouting({
      purpose: 'copilot',
      functionName: 'ai-enhance-message',
      userId,
      system: `Você trabalha em uma empresa distribuidora/comercial com múltiplos departamentos (Vendas, Compras, Logística, RH, Financeiro, SAC). Identifique o contexto da mensagem e adapte o tom adequadamente.

${systemPrompt}

Regras importantes:
- Retorne APENAS a mensagem reescrita, sem explicações, aspas ou prefixos.
- Não adicione saudações ou despedidas que não existiam na mensagem original.
- Mantenha o mesmo idioma da mensagem original.
- Mantenha emojis se houverem na mensagem original.
- NUNCA altere preços, quantidades, prazos, percentuais, datas, telefones ou códigos de pedido: copie cada número EXATAMENTE como está na mensagem original (IA-073).
- A mensagem é para ser enviada via WhatsApp.${humanizationRule}`,
      messages: [
        { role: "user", content: message },
      ],
    });

    if (!response.ok || !data) {
      if (response.status === 429) return errorResponse("Limite de requisições excedido. Tente novamente em alguns segundos.", 429, req);
      if (response.status === 402) return errorResponse("Créditos de IA esgotados. Adicione créditos nas configurações.", 402, req);
      throw new Error("Erro ao processar com IA");
    }

    let enhancedMessage = (data.choices as Array<{message: {content: string}}>)?.[0]?.message?.content?.trim();
    if (!enhancedMessage) throw new Error("Resposta vazia da IA");

    // IA-073 — a reescrita não pode mudar preço, prazo, percentual ou data: uma
    // troca de valor aqui vai direto para o cliente no WhatsApp. Confere e, se
    // houve perda, tenta UMA vez de novo com o erro explícito; persistindo, a
    // reescrita é descartada e o atendente recebe o texto original.
    let numeros = conferirNumeros(message, enhancedMessage);
    if (!numeros.ok) {
      log.info("Reescrita alterou numeros, tentando de novo", { perdidos: numeros.perdidos.map((n) => n.bruto) });
      const retry = await generateWithRouting({
        purpose: 'copilot',
        functionName: 'ai-enhance-message',
        userId,
        system: `Você trabalha em uma empresa distribuidora/comercial. Reescreva a mensagem mantendo TODOS os números idênticos.
${systemPrompt}

Regras importantes:
- Retorne APENAS a mensagem reescrita, sem explicações, aspas ou prefixos.
- Mantenha o mesmo idioma da mensagem original.
- NUNCA altere preços, quantidades, prazos, percentuais, datas, telefones ou códigos de pedido.
- A tentativa anterior mudou estes valores, o que é proibido: ${numeros.perdidos.map((n) => n.bruto).join(', ')}.`,
        messages: [{ role: "user", content: message }],
      });
      const retryText = retry.response.ok
        ? (retry.data?.choices as Array<{message: {content: string}}> | undefined)?.[0]?.message?.content?.trim()
        : undefined;
      if (retryText) {
        const numerosRetry = conferirNumeros(message, retryText);
        if (numerosRetry.ok) {
          enhancedMessage = retryText;
          numeros = numerosRetry;
        }
      }
    }

    log.done(200);
    if (!numeros.ok) {
      // Não entrega texto com valor trocado: o original é seguro por definição.
      return jsonResponse({
        enhanced: message,
        reverteuPorNumeros: true,
        numerosPerdidos: numeros.perdidos.map((n) => n.bruto),
        aviso: avisoDeNumeros(numeros),
        ...(requestId ? { requestId } : {}),
      }, 200, req);
    }

    return jsonResponse({ enhanced: enhancedMessage, ...(requestId ? { requestId } : {}) }, 200, req);
  } catch (error: unknown) {
    log.error("Unhandled error", { error: error instanceof Error ? error.message : String(error) });
    return errorResponse(error instanceof Error ? error.message : "Erro desconhecido", 500, req);
  }
});
