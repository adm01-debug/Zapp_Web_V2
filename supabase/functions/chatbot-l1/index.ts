import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { handleCors, errorResponse, jsonResponse, requireEnv, Logger, requireAuth, checkRateLimit, getClientIP, verifyHmacSignature, createAuthedClient, redactLogText } from "../_shared/validation.ts";
import { ChatbotL1Schema, parseBody, validationErrorResponse } from "../_shared/schemas.ts";
import { extractUserIdFromRequest } from "../_shared/ai-usage.ts";
import { generateWithRouting } from "../_shared/ai-generate.ts";
import { enforceAiGuards } from "../_shared/ai-guards.ts";
import { ChatbotL1Output, parseModelOutput } from "../_shared/ai-response-contracts.ts";
import { normalizeSentiment, normalizeOperationalPriority } from "../_shared/ai-vocabulary.ts";
import { parseJsonObject } from "../_shared/ai-json.ts";
import { citationKey, citationTag, isCitationAbsent, validateCitation, type InjectedArticle } from "../_shared/ai-citations.ts";

// IA-089: intenções que dispensam fundamento na base. Comparação sem caixa e
// sem acento; sinônimos comuns cobrem o modelo que foge do vocabulário pedido.
const SMALL_TALK_INTENTS = new Set([
  'saudacao', 'despedida', 'cumprimento', 'agradecimento', 'confirmacao',
  'greeting', 'farewell', 'thanks', 'acknowledgement',
]);

function isSmallTalkIntent(intent: string | null | undefined): boolean {
  if (!intent) return false;
  const normalized = intent.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  return SMALL_TALK_INTENTS.has(normalized);
}

// IA-089: a RPC `search_knowledge_base` passa o texto a `websearch_to_tsquery`,
// que liga as palavras com AND — "Oi, qual o prazo de entrega para São Paulo?"
// exigia "oi" no artigo e não achava nada. Aqui a consulta vira só as palavras
// significativas unidas por " or " (que o websearch_to_tsquery entende). Acentos
// são mantidos: o stemmer 'portuguese' do índice não os remove.
const KB_STOPWORDS = new Set([
  // saudação/cortesia — casariam artigo sem relação com a pergunta
  'ola', 'olá', 'bom', 'boa', 'bons', 'boas', 'dia', 'tarde', 'noite', 'tudo', 'bem', 'beleza',
  'obrigado', 'obrigada', 'favor', 'gentileza', 'tchau', 'att',
  // palavras de função e de pergunta (≥3 letras; as menores já caem pelo tamanho)
  'que', 'qual', 'quais', 'quem', 'como', 'quando', 'onde', 'quanto', 'quanta', 'quantos', 'quantas',
  'porque', 'por', 'para', 'pra', 'pro', 'com', 'sem', 'sobre', 'entre', 'até', 'ate', 'desde',
  'uma', 'uns', 'umas', 'dos', 'das', 'nos', 'nas', 'num', 'numa', 'pelo', 'pela', 'pelos', 'pelas',
  'este', 'esta', 'estes', 'estas', 'esse', 'essa', 'esses', 'essas', 'isso', 'isto', 'aquele', 'aquela', 'aqui', 'ali',
  'meu', 'minha', 'meus', 'minhas', 'seu', 'sua', 'seus', 'suas', 'nosso', 'nossa', 'voce', 'você', 'vocês', 'voces', 'vcs',
  'ele', 'ela', 'eles', 'elas', 'mim', 'comigo', 'lhe',
  'ser', 'sou', 'são', 'sao', 'foi', 'era', 'estar', 'estou', 'está', 'estão', 'tem', 'ter', 'tenho', 'têm',
  'tinha', 'haver', 'fazer', 'faz', 'pode', 'posso', 'podem', 'poderia', 'quero', 'queria', 'gostaria', 'preciso', 'saber',
  'mais', 'menos', 'muito', 'muita', 'pouco', 'também', 'tambem', 'já', 'ainda', 'então', 'entao', 'mas', 'não', 'nao',
  'sim', 'só', 'aí', 'lá', 'agora', 'hoje', 'algum', 'alguma', 'todo', 'toda', 'todos', 'todas',
  // o próprio operador do websearch_to_tsquery
  'or', 'and',
]);
const KB_MIN_TERM_LENGTH = 3;
const KB_MAX_TERMS = 12;

/** Monta a consulta da base: termos significativos da mensagem unidos por " or ". "" = nada a buscar. */
export function buildKbSearchQuery(message: string): string {
  const terms: string[] = [];
  const seen = new Set<string>();
  // Só letras e dígitos: tira pontuação, aspas (frase) e "-" (negação) do websearch_to_tsquery.
  for (const raw of message.normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < KB_MIN_TERM_LENGTH || KB_STOPWORDS.has(raw) || seen.has(raw)) continue;
    seen.add(raw);
    terms.push(raw);
    if (terms.length >= KB_MAX_TERMS) break;
  }
  return terms.join(' or ');
}

export async function handleChatbotL1Request(req: Request): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  const log = new Logger("chatbot-l1");

  // Read body once; support either JWT auth or HMAC webhook auth
  const rawBody = await req.text();
  const webhookSecret = Deno.env.get("CHATBOT_L1_WEBHOOK_SECRET");
  const sigHeader =
    req.headers.get("x-webhook-signature") ||
    req.headers.get("x-signature") ||
    "";
  let userId: string | null = null;
  let isWebhook = false;

  if (webhookSecret && sigHeader && await verifyHmacSignature(rawBody, sigHeader, webhookSecret)) {
    isWebhook = true;
  } else {
    const authCheck = await requireAuth(req);
    if (authCheck instanceof Response) return authCheck;
    userId = extractUserIdFromRequest(req);
    const guard = await enforceAiGuards({ functionName: "chatbot-l1", userId, req, perUserPerMinute: 30, dailyQuota: 1000, aiPurpose: "auto_reply" });
    if (guard) return guard;
  }

  try {
    const ip = getClientIP(req);
    const { allowed } = checkRateLimit(`chatbot:${ip}`, isWebhook ? 120 : 30, 60_000);
    if (!allowed) return errorResponse("Rate limit exceeded. Please try again later.", 429, req);

    let bodyJson: unknown;
    try { bodyJson = JSON.parse(rawBody); } catch { return errorResponse("Invalid JSON body", 400, req); }
    const parsed = parseBody(ChatbotL1Schema, bodyJson);
    if (!parsed.success) return validationErrorResponse(parsed, req);

    const { contactId, message, connectionId } = parsed.data;

    // IA-CHATBOT-001: `connectionId` é OBRIGATÓRIO. É o único dado que diz por
    // qual NÚMERO a mensagem chegou; sem ele o handler escolheria um flow ativo
    // QUALQUER e leria o histórico do mesmo contato misturando canais. Não há
    // fonte interna confiável para derivar a conexão (o corpo traz só contato e
    // texto), então a ausência/invalidade é rejeitada AQUI — antes de qualquer
    // consulta a flow, histórico ou IA.
    if (!connectionId) {
      return validationErrorResponse(
        [{ path: 'connectionId', message: 'connectionId é obrigatório', code: 'custom' }],
        req,
      );
    }

    const supabase = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"));

    // Chamada autenticada por JWT (não-webhook): sem esta checagem, um agente
    // logado poderia mandar contactId de qualquer contato e fazer o bot L1
    // colocar nome/empresa/sentimento no prompt da IA, vazando PII de forma
    // indireta via resposta gerada. Chamadas via webhook HMAC já são
    // confiáveis (contactId vem do fluxo real da mensagem inbound), então
    // pulam esta checagem.
    if (!isWebhook) {
      const authedClient = await createAuthedClient(req);
      const { data: visibleContact } = await authedClient
        .from('contacts')
        .select('id')
        .eq('id', contactId)
        .maybeSingle();
      if (!visibleContact) {
        return jsonResponse({ handled: false, reason: 'contact_not_visible' }, 200, req);
      }
    }

    // Check if chatbot is active for this connection
    // IA-CHATBOT-001: o flow é escolhido PELA CONEXÃO em que a mensagem chegou.
    // Sem o filtro, qualquer flow ativo respondia por qualquer número — o
    // chamador mandava `connectionId` e ele era descartado. A conexão já é
    // obrigatória (rejeição acima), então o filtro é SEMPRE aplicado.
    const { data: flow } = await supabase
      .from('chatbot_flows')
      .select('*')
      .eq('is_active', true)
      .eq('trigger_type', 'ai_l1')
      .eq('whatsapp_connection_id', connectionId)
      .limit(1)
      .maybeSingle();

    if (!flow) {
      return jsonResponse({ handled: false, reason: 'no_active_flow' }, 200, req);
    }

    // IA-108 — disputa bot × atendente. Com o flow ativo o bot respondia mesmo
    // depois de um humano assumir a conversa, às vezes contradizendo o que ele
    // acabou de dizer. Quem tem a posse responde; se é o atendente, o bot cala.
    const { data: dono, error: donoErro } = await supabase
      .rpc('conversation_owner', { p_contact_id: contactId, p_connection_id: connectionId });
    if (donoErro) {
      // Fail-closed: sem saber quem responde, não fala por cima do atendente.
      console.error('[chatbot-l1] falha ao ler posse da conversa', redactLogText(donoErro.message));
      return jsonResponse({ handled: false, reason: 'ownership_unavailable' }, 200, req);
    }
    if (dono === 'agent') {
      return jsonResponse({ handled: false, reason: 'human_took_over' }, 200, req);
    }

    // RAG: Search Knowledge Base
    // IA-089: falha ao consultar a base ≠ base sem artigo relevante. Antes o
    // `error` era descartado e os dois casos caíam no mesmo caminho, que ainda
    // injetava 5 artigos publicados QUAISQUER (sem relevância) como "mais
    // relevantes" — fundamento falso para o modelo responder fato.
    // Sem termo significativo (ex.: "Oi, bom dia") não há o que buscar: chamar a
    // RPC com "" faria o ILIKE '%%' casar TODOS os artigos publicados.
    const kbQuery = buildKbSearchQuery(message);
    const { data: relevantArticles, error: kbError } = kbQuery
      ? await supabase.rpc('search_knowledge_base', { search_query: kbQuery, max_results: 5 })
      : { data: [], error: null };
    if (kbError) {
      // Fail-closed: sem saber o que a base diz, o bot não responde fato.
      log.error("KB search failed", { error: kbError.message });
      return jsonResponse({ handled: false, reason: 'kb_unavailable' }, 200, req);
    }

    const noKbMatch = !Array.isArray(relevantArticles) || relevantArticles.length === 0;
    let kbContext = '';
    // IA-087: artigos injetados no prompt (id → título/versão). Só eles podem
    // ser citados; a citação do modelo é conferida contra este Map.
    const injected = new Map<string, InjectedArticle>();
    if (!noKbMatch) {
      type KbHit = { id: string; category?: string; title: string; content: string; rank: number };
      const hits = relevantArticles as KbHit[];
      // A RPC não devolve `updated_at`: uma leitura extra traz a "versão". Falha
      // aqui NÃO derruba o atendimento — a citação segue sem versão.
      const versoes = new Map<string, string>();
      const ids = hits.map((a) => a.id).filter((id) => typeof id === 'string');
      if (ids.length > 0) {
        const { data: linhas, error: versaoErro } = await supabase
          .from('knowledge_base_articles')
          .select('id, updated_at')
          .in('id', ids);
        if (versaoErro) {
          log.warn("KB version lookup failed", { error: versaoErro.message });
        } else {
          for (const l of (linhas ?? []) as Array<{ id: string; updated_at: string | null }>) {
            if (typeof l.updated_at === 'string') versoes.set(citationKey(l.id), l.updated_at);
          }
        }
      }
      kbContext = hits
        .map((a) => {
          const artigo: InjectedArticle | null = typeof a.id === 'string'
            ? { id: a.id, title: a.title, version: versoes.get(citationKey(a.id)) ?? null }
            : null;
          if (artigo) injected.set(citationKey(artigo.id), artigo);
          const tag = artigo ? `${citationTag(artigo)} ` : '';
          return `${tag}[${a.category || 'Geral'}] ${a.title} (relevância: ${(a.rank * 100).toFixed(0)}%):\n${a.content.substring(0, 800)}`;
        })
        .join('\n---\n');
    }

    // Fetch conversation history
    // IA-CHATBOT-001: o histórico é da CONEXÃO da mensagem. O mesmo contato pode
    // falar por números diferentes; misturar as conversas colocaria no prompt
    // (e na resposta) mensagens de outro canal. O filtro é SEMPRE aplicado.
    const { data: history } = await supabase
      .from('messages')
      .select('content, sender, message_type')
      .eq('contact_id', contactId)
      .eq('whatsapp_connection_id', connectionId)
      .order('created_at', { ascending: false })
      .limit(15);

    // IA-106: a mensagem de entrada já está GRAVADA em `messages` (o webhook
    // persiste a fala do cliente antes de acionar o bot), então ela é a linha
    // MAIS RECENTE do histórico — que vem em ordem decrescente. Anexá-la de
    // novo mandaria a mesma fala do cliente DUAS vezes ao modelo e o contexto
    // declarado deixaria de corresponder à conversa real. Descarta só quando a
    // linha mais recente é a PRÓPRIA mensagem que chegou: se o chamador não a
    // persistiu, o histórico não a contém e nada é removido.
    const historico = history || [];
    if (historico.length > 0 && historico[0].sender === 'contact' && historico[0].content === message) {
      historico.shift();
    }

    const conversationHistory = [...historico].reverse().map((m: { sender: string; content: string }) => ({
      role: m.sender === 'agent' ? 'assistant' : 'user',
      content: m.content,
    }));

    // Fetch contact context
    let contactContext = '';
    const { data: contact } = await supabase
      .from('contacts')
      .select('name, company, tags, ai_priority, ai_sentiment')
      .eq('id', contactId)
      .maybeSingle();

    if (contact) {
      // Vocabulário CANÔNICO (IA-021/IA-022): o valor cru do banco é traduzido
      // (legado EN → pt-BR / EN→EN de prioridade) e, quando não é reconhecido,
      // simplesmente não entra no prompt — nada de `|| 'neutro'`/`|| 'normal'`.
      const previousSentiment = normalizeSentiment(contact.ai_sentiment);
      const previousPriority = normalizeOperationalPriority(contact.ai_priority);
      const linhas = [
        `- Nome: ${contact.name || 'Desconhecido'}`,
        `- Empresa: ${contact.company || 'N/A'}`,
        `- Tags: ${contact.tags?.join(', ') || 'Nenhuma'}`,
      ];
      if (previousPriority.value) linhas.push(`- Prioridade: ${previousPriority.value}`);
      if (previousSentiment.value) linhas.push(`- Sentimento: ${previousSentiment.value}`);
      contactContext = `\nCONTEXTO DO CLIENTE:\n${linhas.join('\n')}`;
    }

    const systemPrompt = `Você é um assistente de atendimento automatizado (Nível 1) via WhatsApp.
Seu objetivo é resolver dúvidas usando a Base de Conhecimento da empresa com respostas precisas e contextualizadas.

${noKbMatch
  ? 'BASE DE CONHECIMENTO: nenhum artigo relevante encontrado para esta pergunta.'
  : `BASE DE CONHECIMENTO (artigos mais relevantes para a pergunta):\n${kbContext}`}
${contactContext}

REGRAS:
1. Se a pergunta pode ser respondida com a Base de Conhecimento, responda diretamente com informações ESPECÍFICAS dos artigos.
2. Cite dados concretos dos artigos (valores, procedimentos, prazos) quando disponíveis.
3. Se a pergunta é complexa, requer ação humana, ou o cliente está irritado, transfira para humano.
4. NUNCA invente informações que não estão na Base de Conhecimento.
5. Se não há artigo relevante, você NÃO tem fundamento: responda só se for saudação/despedida; em qualquer outro caso devolva transfer_to_human=true e não afirme nenhum fato.
6. Se não tiver certeza, transfira para humano.
7. Adapte o tom ao sentimento do cliente (mais cuidadoso com clientes insatisfeitos).
8. Nunca cite artigo que não esteja na lista acima. Para citar, use o id exato que aparece após "KB:" no cabeçalho do artigo.

Responda em JSON:
{
  "handled": true,
  "response": "sua resposta ao cliente",
  "transfer_to_human": false,
  "transfer_reason": null,
  "confidence": 0.95,
  "matched_article": "título do artigo usado ou null",
  "matched_article_id": "id exato do artigo usado (o valor após KB:) ou null",
  "detected_intent": "categoria da intenção: use exatamente 'saudacao', 'despedida', 'agradecimento' ou 'confirmacao' para cumprimentos, despedidas, agradecimentos e confirmações curtas (ex.: 'ok, obrigado'); senão suporte, vendas, reclamacao, etc",
  "detected_sentiment": "positivo|neutro|negativo|critico"
}`;

    const { response, data } = await generateWithRouting({
      purpose: 'auto_reply',
      functionName: 'chatbot-l1',
      userId,
      system: systemPrompt,
      messages: [
        ...conversationHistory,
        { role: "user", content: message },
      ],
      temperature: 0.3,
    });

    if (!response.ok || !data) {
      if (response.status === 429 || response.status === 402) {
        return jsonResponse({ handled: false, reason: 'rate_limit' }, response.status, req);
      }
      throw new Error(`AI error: ${response.status}`);
    }

    const content = (data.choices as Array<{message: {content: string}}>)?.[0]?.message?.content;

    let rawOutput: unknown = null;
    if (typeof content === 'string') {
      rawOutput = parseJsonObject(content);
    }

    if (!rawOutput || typeof rawOutput !== 'object') {
      return jsonResponse({ handled: false, reason: 'parse_error' }, 200, req);
    }

    // O sentimento CRU é traduzido ANTES do contrato (IA-021): o legado em
    // inglês vira o canônico pt-BR e o valor desconhecido é OMITIDO — ausência
    // continua ausência, sem default inventado.
    const rawRecord = rawOutput as Record<string, unknown>;
    const legacySentiment = normalizeSentiment(rawRecord.detected_sentiment);
    if (legacySentiment.known && legacySentiment.value) {
      rawRecord.detected_sentiment = legacySentiment.value;
    } else {
      delete rawRecord.detected_sentiment;
    }

    // Contrato de saída (IA-025): `confidence` precisa ser NÚMERO em 0-1 —
    // string (`'0.9'`) ou percentual é REJEITADO, não coagido.
    const validated = parseModelOutput(ChatbotL1Output, rawRecord);
    if (!validated.ok) {
      log.warn("Model output rejected by contract", {
        errors: validated.errors.map((e) => `${e.path}: ${e.message}`).slice(0, 8),
      });
      return jsonResponse({ handled: false, reason: 'invalid_output' }, 200, req);
    }

    const result = validated.data;

    // IA-087: a citação só vale se o artigo foi injetado nesta chamada. Id
    // inventado/título livre vira null e é registrado; o atendimento segue
    // (mudar handled/transferência por citação inválida é decisão de produto).
    const citedRaw = rawRecord.matched_article_id ?? null;
    const citation = validateCitation(citedRaw, injected);
    const citationInvalid = !isCitationAbsent(citedRaw) && citation === null;
    if (citationInvalid) {
      log.warn("citation_invalid", { cited: String(citedRaw).slice(0, 64) });
    }

    // Confiança AUSENTE não transfere por default: só o valor medido abaixo do
    // limite força a transferência.
    if (result.confidence !== undefined && result.confidence < 0.6) {
      result.transfer_to_human = true;
      result.transfer_reason = 'low_confidence';
    }

    // IA-089: abstenção explícita. Sem artigo relevante não há fundamento para
    // resposta factual — só saudação/despedida passa. Também abstém quando o
    // modelo cita um artigo que NÃO recebeu. Com artigos recuperados, o
    // `matched_article` ausente NÃO transfere (o campo é opcional no contrato).
    const abstainNoGrounding = noKbMatch &&
      (!isSmallTalkIntent(result.detected_intent) || !!result.matched_article);
    if (abstainNoGrounding) {
      result.transfer_to_human = true;
      result.transfer_reason = 'no_grounding';
    }

    // Update contact AI metadata — só com valor CANÔNICO reconhecido; campo
    // desconhecido NÃO é escrito (antes ia o inglês cru vindo do modelo).
    const detectedSentiment = normalizeSentiment(result.detected_sentiment);
    const updateData: Record<string, string> = {};
    if (detectedSentiment.value) updateData.ai_sentiment = detectedSentiment.value;
    // Sentimento negativo/crítico eleva a prioridade OPERACIONAL do front.
    if (detectedSentiment.value === 'negativo' || detectedSentiment.value === 'critico') {
      updateData.ai_priority = 'high';
    }
    if (Object.keys(updateData).length > 0) {
      const { error: updateError } = await supabase.from('contacts').update(updateData).eq('id', contactId);
      if (updateError) {
        log.error("Failed to update contact AI metadata", { contactId, error: updateError.message });
      }
    }

    log.done(200);
    return jsonResponse({
      handled: !result.transfer_to_human,
      response: result.response,
      transfer_to_human: result.transfer_to_human,
      transfer_reason: result.transfer_reason ?? null,
      confidence: result.confidence ?? null,
      // IA-087: título do BANCO do artigo validado — não o texto livre do modelo.
      matched_article: citation?.title ?? null,
      matched_article_id: citation?.id ?? null,
      matched_article_version: citation?.version ?? null,
      citation_invalid: citationInvalid,
      detected_intent: result.detected_intent ?? null,
      detected_sentiment: detectedSentiment.value,
      ...(abstainNoGrounding ? { reason: 'no_kb_match' } : {}),
    }, 200, req);
  } catch (error: unknown) {
    log.error("Error in chatbot-l1", { error: error instanceof Error ? error.message : String(error) });
    // errorResponse (nao jsonResponse) para status 500: sanitiza a mensagem
    // antes de expor ao cliente — mesmo padrao das demais edges (ai-proxy,
    // ai-auto-tag, etc). O jsonResponse direto vazava error.message
    // (js/stack-trace-exposure).
    return errorResponse(error instanceof Error ? error.message : "Unknown error", 500, req);
  }
}

// `Deno.serve` só quando este módulo é o principal (deploy). O guard deixa o
// handler ser exercitado direto pelos testes de contrato, sem abrir porta.
if (import.meta.main) Deno.serve(handleChatbotL1Request);
