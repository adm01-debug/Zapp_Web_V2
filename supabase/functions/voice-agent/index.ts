import { requireAiIdentity } from "../_shared/ai-auth.ts";
import { handleCors, errorResponse, jsonResponse, Logger, requireEnv } from "../_shared/validation.ts";
import {
  CONSULTA_FONTES,
  consultaExigeTermo,
  consultarCopiloto,
  ehConsultaFonte,
  frasearConsulta,
  type ConsultaFonte,
} from "../_shared/voice-consulta.ts";
import { generateWithRouting } from "../_shared/ai-generate.ts";
import { parseModelOutput, VOICE_AGENT_ACTIONS, VoiceAgentRawOutput } from "../_shared/ai-response-contracts.ts";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const TranscriptSchema = z.object({
  transcript: z.string().min(1).max(2000).transform(s => s.trim()),
});

const VALID_ACTIONS = new Set<string>(VOICE_AGENT_ACTIONS);
const VALID_ROUTES = new Set([
  'inbox', 'dashboard', 'contacts', 'campaigns', 'team', 'settings',
  'sentiment-alerts', 'chatbot-builder', 'queues', 'knowledge-base',
  'calls', 'automations', 'groups', 'tags', 'wallet', 'crm360',
  'reports', 'security',
]);
const VALID_SORT = new Set(['newest', 'oldest', 'name', 'priority']);
/**
 * Fontes de `voice-copilot-action` que dependem da conversa ABERTA na tela: o
 * servidor não tem o `contactId`, então estas duas PASSAM para o front em
 * `data.consult` e quem resolve é `src/hooks/voice/consultaDeConversa.ts`.
 * As 6 de `CONSULTA_FONTES` são o oposto — resolvidas aqui e nunca publicadas.
 */
const CONSULTAS_DE_CONVERSA = new Set(['get_conversation_summary', 'search_files_in_conversation']);
/**
 * Ações que ESCREVEM na conversa. Também passam para o front, mas lá viram
 * PERGUNTA, não gravação: `src/hooks/voice/acaoDeEscritaDeVoz.ts` só executa
 * depois do "confirmar". A edge nunca as dispara sozinha — um erro de
 * transcrição não pode reatribuir o atendimento de ninguém.
 */
const ACOES_DE_ESCRITA = new Set(['assign_conversation', 'create_note']);
const VALID_SENTIMENT = new Set(['positive', 'negative', 'neutral']);

const SYSTEM_PROMPT = `Você é um assistente de voz inteligente para um sistema de CRM e atendimento ao cliente via WhatsApp.
Sua função é interpretar comandos de voz e retornar uma ação estruturada.

CONTEXTO: Sistema completo de gestão de conversas (inbox), contatos, campanhas, equipe de agentes, filas de atendimento, análise de sentimento, chatbot builder, dashboards de métricas, base de conhecimento, automações, VoIP, grupos de WhatsApp e CRM 360°.

AÇÕES DISPONÍVEIS:
- search: Buscar contatos, conversas ou informações
- navigate: Navegar para uma seção do sistema
- filter: Filtrar conversas ou contatos por critérios
- sort: Ordenar listas por critérios específicos
- clear: Limpar filtros ou busca atual
- answer: Responder uma pergunta sobre o sistema ou dar informações gerais

ROTAS DISPONÍVEIS PARA NAVEGAÇÃO (use exatamente o valor da rota):
- inbox (caixa de entrada, mensagens)
- dashboard (painel, métricas, visão geral)
- contacts (contatos, clientes)
- campaigns (campanhas, disparos)
- team (equipe, agentes, time)
- settings (configurações, ajustes)
- sentiment-alerts (alertas de sentimento, humor)
- chatbot-builder (chatbot, fluxos, bot)
- queues (filas, filas de atendimento)
- knowledge-base (base de conhecimento, FAQ, artigos)
- calls (chamadas, VoIP, telefone)
- automations (automações, regras automáticas)
- groups (grupos, grupos de WhatsApp)
- tags (tags, etiquetas, marcadores)
- wallet (carteira, wallet, carteira de clientes)
- crm360 (CRM, CRM 360, visão 360)
- reports (relatórios, reports, análises)
- security (segurança, proteção, auditoria, logs de auditoria, audit)

REGRA IMPORTANTE: Quando o usuário pedir para "abrir", "ir para", "mostrar" ou "navegar para" qualquer seção listada acima, SEMPRE use action="navigate" com a rota correspondente. NUNCA use action="answer" para pedidos de navegação.

DADO REAL (nunca invente número, nome ou quantidade): se a pergunta só puder ser
respondida consultando o sistema, use action="answer" E preencha data.consult com
a fonte que responde:
- get_queue_status: filas de atendimento e quais estão ativas
- list_agents: agentes ativos / quem está disponível para receber conversa
- get_dashboard_metrics: total de contatos, conversas abertas, alertas de sentimento negativo
- search_contacts: existe/qual é o contato tal (preencha também data.query)
- search_tasks: tarefas por assunto (preencha também data.query)
- search_catalog_products: produto no catálogo (preencha também data.query)
- get_conversation_summary: resumo/sentimento DESTA conversa aberta
- search_files_in_conversation: arquivos DESTA conversa (data.query opcional filtra)
Com data.consult preenchido, escreva em response apenas a moldura da frase, SEM
número e SEM nome: o sistema mede o valor e substitui a resposta pelo dado real.

GRAVAR NA CONVERSA (pede confirmação ao operador, você NÃO grava): se o pedido
for transferir a conversa aberta para um agente, use action="answer" com
data.write="assign_conversation" e data.query=NOME DO AGENTE. Se for anotar algo
na conversa, data.write="create_note" e data.query=TEXTO DA NOTA, exatamente
como ditado. Em response escreva só a confirmação de que entendeu; quem pergunta
"confirma?" é o aplicativo.

Responda SEMPRE usando a ferramenta execute_voice_command.
Seja conciso, amigável e responda em português brasileiro.
Máximo 2 frases na resposta.`;

/** Sanitize AI output to only allow valid enum values */
function sanitizeResult(raw: Record<string, unknown>): Record<string, unknown> {
  const action = VALID_ACTIONS.has(String(raw.action)) ? String(raw.action) : 'answer';
  const response = String(raw.response || 'Desculpe, não entendi o comando.').slice(0, 500);

  const data: Record<string, unknown> = {};
  const rawData = (raw.data && typeof raw.data === 'object') ? raw.data as Record<string, unknown> : {};

  if (typeof rawData.query === 'string') data.query = rawData.query.slice(0, 200);
  if (typeof rawData.route === 'string' && VALID_ROUTES.has(rawData.route)) data.route = rawData.route;
  if (typeof rawData.sortBy === 'string' && VALID_SORT.has(rawData.sortBy)) data.sortBy = rawData.sortBy;
  // Só as de conversa seguem para o front. As 6 do servidor ficam retidas de
  // propósito: já viraram frase medida aqui, publicá-las faria o front
  // consultar de novo o que acabou de ser lido.
  if (typeof rawData.consult === 'string' && CONSULTAS_DE_CONVERSA.has(rawData.consult)) {
    data.consult = rawData.consult;
  }
  if (typeof rawData.write === 'string' && ACOES_DE_ESCRITA.has(rawData.write)) {
    data.write = rawData.write;
  }

  if (rawData.filters && typeof rawData.filters === 'object') {
    const f = rawData.filters as Record<string, unknown>;
    const filters: Record<string, unknown> = {};
    if (typeof f.sentiment === 'string' && VALID_SENTIMENT.has(f.sentiment)) filters.sentiment = f.sentiment;
    if (typeof f.assigned === 'boolean') filters.assigned = f.assigned;
    if (typeof f.unread === 'boolean') filters.unread = f.unread;
    if (typeof f.contactType === 'string') filters.contactType = String(f.contactType).slice(0, 50);
    if (typeof f.category === 'string') filters.category = String(f.category).slice(0, 50);
    if (typeof f.status === 'string') filters.status = String(f.status).slice(0, 50);
    if (Object.keys(filters).length > 0) data.filters = filters;
  }

  return { action, response, data };
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  // IA-011: identidade de usuário verificada + cota antes de gastar provedor.
  const identity = await requireAiIdentity(req, "voice-agent");
  if (identity instanceof Response) return identity;

  const log = new Logger("voice-agent");

  try {
    const body = await req.json().catch(() => null);
    const parsed = TranscriptSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(JSON.stringify(parsed.error.flatten().fieldErrors), 400, req);
    }

    const { transcript } = parsed.data;
    log.info("Processing voice command", { transcript: transcript.substring(0, 100) });

    // Despacho central (auditoria do Bloco 05): sem URL fixa do gateway, sem chave
    // fixa no consumidor e sem modelo fixo — provedor e modelo são decididos no
    // servidor pela finalidade.
    const gen = await generateWithRouting({
      purpose: 'copilot',
      functionName: 'voice-agent',
      userId: identity.userId,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: transcript }],
      tools: [{
            type: 'function',
            function: {
              name: 'execute_voice_command',
              description: 'Execute a voice command from the user in the CRM system',
              parameters: {
                type: 'object',
                properties: {
                  action: {
                    type: 'string',
                    enum: ['search', 'filter', 'navigate', 'sort', 'clear', 'answer'],
                  },
                  response: {
                    type: 'string',
                    description: 'Friendly response to speak back in Portuguese (max 2 sentences)',
                  },
                  data: {
                    type: 'object',
                    properties: {
                      query: { type: 'string', description: 'Search query text' },
                      route: {
                        type: 'string',
                        enum: [...VALID_ROUTES],
                      },
                      sortBy: {
                        type: 'string',
                        enum: ['newest', 'oldest', 'name', 'priority'],
                      },
                      consult: {
                        type: 'string',
                        description: 'Fonte de dado real a consultar antes de responder (só com action=answer)',
                        enum: [...CONSULTA_FONTES, ...CONSULTAS_DE_CONVERSA],
                      },
                      write: {
                        type: 'string',
                        description: 'Acao que grava na conversa aberta; o app pede confirmacao antes (so com action=answer)',
                        enum: [...ACOES_DE_ESCRITA],
                      },
                      filters: {
                        type: 'object',
                        properties: {
                          sentiment: { type: 'string', enum: ['positive', 'negative', 'neutral'] },
                          assigned: { type: 'boolean' },
                          unread: { type: 'boolean' },
                          contactType: { type: 'string' },
                          category: { type: 'string' },
                          status: { type: 'string' },
                        },
                      },
                    },
                  },
                },
                required: ['action', 'response'],
                additionalProperties: false,
              },
            },
      }],
      toolChoice: { type: 'function', function: { name: 'execute_voice_command' } },
      timeoutMs: 12000,
    });

    // Degradação preservada, com os MESMOS códigos e mensagens de antes: o
    // despacho central não lança — devolve `ok:false` com a `response` do provedor
    // e o erro classificado, e registra o desfecho em ai_usage_logs.
    if (!gen.ok || !gen.data) {
      const status = gen.response.status;
      if (status === 429) return errorResponse('Rate limit exceeded', 429, req);
      if (status === 402) return errorResponse('AI credits exhausted', 402, req);
      const isTimeout = status === 504;
      log.error('AI gateway error', { status, detail: gen.errorCode ?? 'unknown' });
      return jsonResponse(
        { action: 'answer', response: isTimeout ? 'A IA demorou para responder. Tente novamente.' : 'Desculpe, houve um problema com a IA. Tente novamente.', data: {} },
        200,
        req
      );
    }

    const aiData = gen.data as {
      choices?: Array<{ message?: { tool_calls?: Array<{ function?: { arguments?: string } }>; content?: string } }>;
    };
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];

    let result: Record<string, unknown>;
    // Fonte de dado pedida pelo modelo. Fica FORA de `result`: `sanitizeResult`
    // copia só query/route/sortBy/filters, então `consult` nunca chega ao
    // front — o contrato de `VoiceAgentAction` segue idêntico.
    let fonteConsulta: ConsultaFonte | null = null;
    if (toolCall?.function?.arguments) {
      // IA-025: os argumentos da ferramenta passam pelo contrato. JSON quebrado
      // ou ação/resposta fora do schema NÃO viram 'answer' silencioso: a
      // resposta sai com `state: 'invalid_output'` e o motivo fica no log.
      let parsedArgs: unknown = undefined;
      try { parsedArgs = JSON.parse(toolCall.function.arguments); } catch { /* tratado abaixo */ }
      const validated = parsedArgs === undefined ? null : parseModelOutput(VoiceAgentRawOutput, parsedArgs);
      if (validated?.ok) {
        const bruto = validated.data as Record<string, unknown>;
        const dadoBruto = (bruto.data && typeof bruto.data === 'object')
          ? bruto.data as Record<string, unknown>
          : {};
        if (ehConsultaFonte(dadoBruto.consult)) fonteConsulta = dadoBruto.consult;
        result = { ...sanitizeResult(bruto), state: 'ok' };
      } else {
        log.warn('Saída do modelo fora do contrato', {
          errors: validated ? validated.errors.map((e) => `${e.path || 'raiz'}: ${e.message}`) : ['JSON inválido nos argumentos da ferramenta'],
        });
        const rawResponse = (parsedArgs && typeof parsedArgs === 'object') ? (parsedArgs as Record<string, unknown>).response : undefined;
        result = {
          action: 'answer',
          response: typeof rawResponse === 'string' && rawResponse.trim() !== '' ? rawResponse.slice(0, 500) : 'Desculpe, não entendi o comando.',
          data: {},
          state: 'invalid_output',
        };
      }
    } else {
      // Modelo respondeu em texto puro, sem a ferramenta: continua valendo como
      // 'answer'; só a resposta VAZIA é saída inválida.
      const content = aiData.choices?.[0]?.message?.content || '';
      let rawResult: Record<string, unknown>;
      try { rawResult = JSON.parse(content); } catch {
        rawResult = { action: 'answer', response: content || 'Desculpe, não entendi.' };
      }
      // Sanitize ALL AI output before returning to client
      result = { ...sanitizeResult(rawResult), state: content.trim() === '' ? 'invalid_output' : 'ok' };
    }

    // Troca a frase do modelo pela frase MEDIDA. Só em `answer`: nas outras
    // ações a resposta é a confirmação da navegação/filtro, não um dado.
    if (fonteConsulta && result.action === 'answer') {
      const dado = (result.data && typeof result.data === 'object')
        ? result.data as Record<string, unknown>
        : {};
      const termo = typeof dado.query === 'string' ? dado.query : '';

      if (consultaExigeTermo(fonteConsulta) && termo.trim() === '') {
        // Busca sem termo não tem resposta: o modelo pediu a fonte errada.
        log.warn('Consulta pedida sem termo de busca', { fonte: fonteConsulta });
      } else {
        const authHeader = req.headers.get('Authorization') ?? req.headers.get('authorization');
        if (!authHeader) {
          log.warn('Consulta pedida sem Authorization', { fonte: fonteConsulta });
        } else {
          // Env lido com tolerância: faltar variável NÃO pode derrubar a
          // resposta de voz inteira (o `requireEnv` cru lançaria e cairia no
          // catch geral, virando "Erro inesperado"). Sem env, só não consulta.
          let ambiente: { supabaseUrl: string; apikey: string } | null = null;
          try {
            ambiente = {
              supabaseUrl: requireEnv('SUPABASE_URL'),
              apikey: requireEnv('SUPABASE_ANON_KEY'),
            };
          } catch {
            log.warn('Consulta indisponível: env do gateway ausente', { fonte: fonteConsulta });
          }

          const desfecho = ambiente === null
            ? { ok: false as const, motivo: 'env_ausente' }
            : await consultarCopiloto(
              fonteConsulta,
              termo.trim() === '' ? {} : { query: termo.trim() },
              { ...ambiente, authHeader },
            );
          if (desfecho.ok) {
            const frase = frasearConsulta(fonteConsulta, desfecho.resultado);
            // `null` = não há frase honesta (fonte degradada/formato
            // inesperado): mantém a resposta do modelo em vez de afirmar
            // um número que ninguém mediu.
            if (frase) {
              result.response = frase;
              log.info('Resposta trocada por dado medido', { fonte: fonteConsulta });
            } else {
              log.warn('Consulta sem frase utilizável', { fonte: fonteConsulta });
            }
          } else {
            log.warn('Consulta ao copiloto falhou', { fonte: fonteConsulta, motivo: desfecho.motivo });
          }
        }
      }
    }

    log.done(200, { action: result.action, state: result.state });
    return jsonResponse(result, 200, req);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    log.error('Unhandled error', { error: msg });
    // Always return a usable response
    return jsonResponse(
      { action: 'answer', response: 'Erro inesperado. Tente novamente.', data: {} },
      200,
      req
    );
  }
});
