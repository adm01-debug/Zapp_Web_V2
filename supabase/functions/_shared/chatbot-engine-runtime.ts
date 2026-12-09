/**
 * L-04 — RUNTIME do motor de fluxos: liga o grafo ao banco e ao pipeline de
 * envio. A parte pura (grafo/ações) está em `chatbot-engine.ts`; aqui só existe
 * I/O, sempre com falha fechada — nada do motor pode derrubar o processamento
 * da mensagem recebida no webhook.
 */

import {
  advanceFlow,
  answerQuestion,
  findNode,
  matchesMenuTrigger,
  matchesTrigger,
  pickEdge,
  type EngineAction,
  type EngineFlow,
  type EngineResult,
  type EngineState,
} from './chatbot-engine.ts';
import type { EvolutionDbClient, EvolutionRow } from './evolution-types.ts';

/** Envio e transferência entram por injeção: evita import circular com o webhook. */
export interface ChatbotEngineDeps {
  sendText(params: { contactId: string; connectionId: string; clientMessageId: string; texto: string }): Promise<void>;
  transfer(params: { contactId: string; connectionId: string; note: string | null }): Promise<void>;
}

export interface ChatbotEngineParams {
  connectionId: string;
  contactId: string;
  inboundMessageId: string;
  content: string;
  assignedTo: string | null;
}

/** Teto de resposta por execução: grafo em laço/errado não vira spam. */
const MAX_MENSAGENS_POR_EXECUCAO = 8;
const MAX_TENTATIVAS_MENU = 3;
const MAX_RETOMADAS = 20;

/** UUID determinístico por (execução, passo) — o UNIQUE de `messages` deduplica. */
export function engineStepClientMessageId(
  contactId: string,
  connectionId: string,
  inboundMessageId: string,
  flowId: string,
  step: number,
): string {
  const semente = `${contactId}|chatbot-engine|${connectionId}|${inboundMessageId}|${flowId}|${step}`;
  const hex: string[] = [];
  for (let pista = 0; pista < 4; pista++) {
    let h = (0x811c9dc5 ^ Math.imul(pista + 1, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < semente.length; i++) {
      h ^= semente.charCodeAt(i) + pista;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    hex.push(h.toString(16).padStart(8, '0'));
  }
  const raw = hex.join('');
  return `${raw.slice(0, 8)}-${raw.slice(8, 12)}-4${raw.slice(13, 16)}-a${raw.slice(17, 20)}-${raw.slice(20, 32)}`;
}

function toFlow(row: EvolutionRow): EngineFlow | null {
  if (typeof row?.id !== 'string') return null;
  return {
    id: row.id,
    name: typeof row.name === 'string' ? row.name : '',
    trigger_type: typeof row.trigger_type === 'string' ? row.trigger_type : 'keyword',
    trigger_value: typeof row.trigger_value === 'string' ? row.trigger_value : null,
    nodes: Array.isArray(row.nodes) ? row.nodes as EngineFlow['nodes'] : [],
    edges: Array.isArray(row.edges) ? row.edges as EngineFlow['edges'] : [],
    variables: (row.variables && typeof row.variables === 'object') ? row.variables as Record<string, unknown> : {},
    whatsapp_connection_id: typeof row.whatsapp_connection_id === 'string' ? row.whatsapp_connection_id : null,
  };
}

function toState(row: EvolutionRow, nodeId: string | null): EngineState {
  const variaveis = (row?.variables && typeof row.variables === 'object')
    ? { ...(row.variables as Record<string, unknown>) }
    : {};
  return {
    nodeId,
    variables: variaveis,
    steps: Number.isFinite(Number(row?.steps)) ? Number(row.steps) : 0,
    warnings: Array.isArray(row?.warnings) ? row.warnings as string[] : [],
  };
}

/**
 * Escolhe o fluxo que deve responder esta mensagem. Prioridade:
 * 1. `first_message` para contato que nunca escreveu antes;
 * 2. `keyword` cujo termo aparece no texto;
 * 3. `menu` (valor vazio/`*` = menu principal).
 * `ai_l1` fica de fora: é o fluxo do agente de IA, tratado por `chatbot-l1`.
 */
export async function escolherFluxo(
  supabase: EvolutionDbClient,
  params: { connectionId: string; contactId: string; inboundMessageId: string; content: string },
): Promise<EngineFlow | null> {
  const { data: fluxos, error } = await supabase.from('chatbot_flows')
    .select('id, name, trigger_type, trigger_value, nodes, edges, variables, whatsapp_connection_id')
    .eq('whatsapp_connection_id', params.connectionId)
    .eq('is_active', true)
    .in('trigger_type', ['first_message', 'keyword', 'menu'])
    .order('created_at', { ascending: true });
  if (error) {
    console.warn('[CHATBOT-ENGINE] leitura de fluxos falhou (fail-closed):', error.message);
    return null;
  }
  const lista = (Array.isArray(fluxos) ? fluxos : []).map((row) => toFlow(row as EvolutionRow)).filter((f): f is EngineFlow => f !== null);
  if (lista.length === 0) return null;

  const porTipo = (tipo: string) => lista.filter((f) => f.trigger_type === tipo);

  const primeiro = porTipo('first_message');
  if (primeiro.length > 0) {
    // Contato já conversou antes (qualquer mensagem que não seja esta)? Então
    // não é primeira mensagem. Falha de leitura = assume que não é (fail-closed),
    // porque disparar boas-vindas para cliente antigo é pior que não disparar.
    const { data: anteriores, error: errAnteriores } = await supabase.from('messages')
      .select('id').eq('contact_id', params.contactId)
      .not('id', 'eq', params.inboundMessageId)
      .not('sender', 'eq', 'agent')
      .limit(1);
    if (errAnteriores) {
      console.warn('[CHATBOT-ENGINE] leitura de mensagens anteriores falhou:', errAnteriores.message);
    } else if (!Array.isArray(anteriores) || anteriores.length === 0) {
      return primeiro[0];
    }
  }

  const porPalavra = porTipo('keyword').find((f) => matchesTrigger(params.content, f.trigger_value));
  if (porPalavra) return porPalavra;

  return porTipo('menu').find((f) => matchesMenuTrigger(params.content, f.trigger_value)) ?? null;
}

interface AplicacaoResultado {
  respondeu: boolean;
  textos: number;
}

/** Executa as ações no mundo real: textos pelo pipeline oficial, transferência pela RPC. */
async function aplicarAcoes(
  deps: ChatbotEngineDeps,
  params: ChatbotEngineParams,
  flowId: string,
  actions: EngineAction[],
): Promise<AplicacaoResultado> {
  let respondeu = false;
  let textos = 0;
  for (const acao of actions) {
    if (acao.kind === 'text') {
      if (textos >= MAX_MENSAGENS_POR_EXECUCAO) {
        console.warn('[CHATBOT-ENGINE] teto de mensagens por execução atingido:', flowId);
        break;
      }
      textos += 1;
      await deps.sendText({
        contactId: params.contactId,
        connectionId: params.connectionId,
        clientMessageId: engineStepClientMessageId(
          params.contactId,
          params.connectionId,
          params.inboundMessageId,
          flowId,
          textos,
        ),
        texto: acao.text,
      });
      respondeu = true;
    } else if (acao.kind === 'transfer') {
      await deps.transfer({
        contactId: params.contactId,
        connectionId: params.connectionId,
        note: acao.reason,
      });
      respondeu = true;
    }
  }
  return { respondeu, textos };
}

async function registrarContagemDeExecucao(supabase: EvolutionDbClient, flowId: string): Promise<void> {
  const { error } = await supabase.rpc('bump_chatbot_flow_execution', { p_flow_id: flowId });
  if (error) console.warn('[CHATBOT-ENGINE] contagem do fluxo não gravada:', error.message);
}

function statusParaBanco(result: EngineResult): string {
  if (result.status === 'paused') return 'paused';
  if (result.status === 'failed') return 'failed';
  return 'completed';
}

/**
 * Ponto de entrada do webhook. Devolve `true` quando o motor de fluxos tratou a
 * mensagem — nesse caso o webhook NÃO aciona o `chatbot-l1`, para dois bots não
 * responderem o mesmo cliente.
 *
 * NUNCA lança: erro aqui é registrado e o webhook segue.
 */
export async function triggerChatbotEngineIfNeeded(
  supabase: EvolutionDbClient,
  params: ChatbotEngineParams,
  deps: ChatbotEngineDeps,
): Promise<boolean> {
  try {
    if (params.assignedTo) return false;
    const texto = params.content.trim();
    if (texto.length === 0) return false;

    // 1) Execução pausada deste contato nesta conexão: a mensagem é a resposta
    //    de um nó Pergunta (ou o fim de um Aguardar já vencido).
    const { data: pausada, error: errPausada } = await supabase.from('chatbot_executions')
      .select('id, flow_id, current_node_id, status, variables, steps, warnings, resume_at, flow:chatbot_flows(id, name, trigger_type, trigger_value, nodes, edges, variables, whatsapp_connection_id)')
      .eq('contact_id', params.contactId)
      .eq('whatsapp_connection_id', params.connectionId)
      .eq('status', 'paused')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (errPausada) {
      console.warn('[CHATBOT-ENGINE] leitura de execução pausada falhou (fail-closed):', errPausada.message);
      return false;
    }

    if (pausada && typeof pausada.id === 'string') {
      const row = pausada as EvolutionRow;
      const flow = toFlow((row.flow && typeof row.flow === 'object' ? row.flow : {}) as EvolutionRow);
      if (flow) {
        const nodeId = typeof row.current_node_id === 'string' ? row.current_node_id : null;
        const no = findNode(flow, nodeId);
        let resultado: EngineResult | null = null;

        if (no?.type === 'question') {
          resultado = answerQuestion(flow, toState(row, nodeId), texto, {
            maxReprompts: MAX_TENTATIVAS_MENU,
            maxSteps: 60,
          });
        } else if (no?.type === 'delay') {
          // Aguardar: só continua depois do prazo. Antes disso a mensagem do
          // contato não é resposta de nada — o fluxo segue pausado.
          const prazo = typeof row.resume_at === 'string' ? Date.parse(row.resume_at) : Number.NaN;
          if (!Number.isFinite(prazo) || prazo > Date.now()) return false;
          const aresta = pickEdge(flow, no);
          resultado = advanceFlow(
            flow,
            { ...toState(row, aresta?.target ?? null), steps: 0 },
            { message: texto },
          );
        }

        if (resultado) {
          const aplicado = await aplicarAcoes(deps, params, flow.id, resultado.actions);
          const { error: errUpdate } = await supabase.from('chatbot_executions').update({
            current_node_id: resultado.state.nodeId,
            status: statusParaBanco(resultado),
            variables: {
              ...resultado.state.variables,
              connection_id: params.connectionId,
              inbound_message_id: params.inboundMessageId,
              last_message: texto,
              warnings: resultado.state.warnings,
            },
            steps: resultado.state.steps,
            warnings: resultado.state.warnings,
            resume_at: resultado.actions.find((a) => a.kind === 'pause' && a.resumeAt)?.kind === 'pause'
              ? (resultado.actions.find((a) => a.kind === 'pause' && a.resumeAt) as { resumeAt: string }).resumeAt
              : null,
            error_message: resultado.error ?? null,
            completed_at: resultado.status === 'paused' ? null : new Date().toISOString(),
          }).eq('id', pausada.id);
          if (errUpdate) console.warn('[CHATBOT-ENGINE] atualização da execução falhou:', errUpdate.message);
          return aplicado.respondeu;
        }
      }
      // Execução pausada em nó que não consome resposta: encerra para não prender
      // o contato num fluxo quebrado (o histórico guarda o motivo).
      await supabase.from('chatbot_executions').update({
        status: 'cancelled',
        error_message: 'execucao_pausada_em_no_invalido',
        completed_at: new Date().toISOString(),
      }).eq('id', pausada.id);
    }

    // 2) Sem execução pausada: procura o fluxo que deve responder.
    const flow = await escolherFluxo(supabase, params);
    if (!flow) return false;

    const estadoInicial: EngineState = {
      nodeId: null,
      variables: { ...(flow.variables ?? {}) },
      steps: 0,
      warnings: [],
    };
    const resultado = advanceFlow(flow, estadoInicial, { message: texto });

    const criadaId = await persistirExecucao(supabase, {
      flowId: flow.id,
      contactId: params.contactId,
      connectionId: params.connectionId,
      inboundMessageId: params.inboundMessageId,
      texto,
    }, resultado);

    // Mensagem que o fluxo não consome (só `end`/condição vazia) não "responde":
    // devolve false para o L1 poder atender — mas só quando nada saiu no grafo.
    const aplicado = await aplicarAcoes(deps, params, flow.id, resultado.actions);
    await registrarContagemDeExecucao(supabase, flow.id);
    if (criadaId && !aplicado.respondeu) {
      console.log('[CHATBOT-ENGINE] fluxo sem resposta aplicável:', flow.id, criadaId);
    }
    return aplicado.respondeu;
  } catch (err) {
    console.error('[CHATBOT-ENGINE] erro inesperado no motor:', err instanceof Error ? err.message : String(err));
    return false;
  }
}

async function persistirExecucao(
  supabase: EvolutionDbClient,
  params: { flowId: string; contactId: string; connectionId: string; inboundMessageId: string; texto: string },
  resultado: EngineResult,
): Promise<string | null> {
  const pausa = resultado.actions.find((a) => a.kind === 'pause');
  const { data: criada, error: errInsert } = await supabase.from('chatbot_executions').insert({
    flow_id: params.flowId,
    contact_id: params.contactId,
    whatsapp_connection_id: params.connectionId,
    current_node_id: resultado.state.nodeId,
    status: statusParaBanco(resultado),
    variables: {
      ...resultado.state.variables,
      connection_id: params.connectionId,
      inbound_message_id: params.inboundMessageId,
      last_message: params.texto,
      warnings: resultado.state.warnings,
    },
    steps: resultado.state.steps,
    warnings: resultado.state.warnings,
    resume_at: pausa && pausa.kind === 'pause' ? pausa.resumeAt : null,
    error_message: resultado.error ?? null,
    completed_at: resultado.status === 'paused' ? null : new Date().toISOString(),
  }).select('id').maybeSingle();
  if (errInsert) {
    console.warn('[CHATBOT-ENGINE] gravação da execução falhou:', errInsert.message);
    return null;
  }
  return typeof criada?.id === 'string' ? criada.id : null;
}

/**
 * Gatilho EXTERNO (`trigger_type = 'webhook'`): outro sistema pede a execução de
 * um fluxo para um contato. É o único gatilho do editor que não nasce de uma
 * mensagem recebida; roda o grafo com o texto informado (opcional) e responde
 * como qualquer execução — envia, transfere, grava histórico e conta.
 */
export async function executarFluxoPorGatilhoExterno(
  supabase: EvolutionDbClient,
  deps: ChatbotEngineDeps,
  entrada: { flowId: string; contactId: string; connectionId: string; message?: string },
): Promise<{ executado: boolean; mensagens: number; status: string }> {
  const { data: linha, error } = await supabase.from('chatbot_flows')
    .select('id, name, trigger_type, trigger_value, nodes, edges, variables, whatsapp_connection_id')
    .eq('id', entrada.flowId)
    .eq('whatsapp_connection_id', entrada.connectionId)
    .eq('is_active', true)
    .maybeSingle();
  if (error) {
    console.warn('[CHATBOT-ENGINE] gatilho externo: leitura do fluxo falhou:', error.message);
    return { executado: false, mensagens: 0, status: 'fluxo_indisponivel' };
  }
  const flow = linha ? toFlow(linha as EvolutionRow) : null;
  if (!flow) return { executado: false, mensagens: 0, status: 'fluxo_indisponivel' };
  if (flow.trigger_type !== 'webhook') {
    return { executado: false, mensagens: 0, status: 'gatilho_incompativel' };
  }

  const texto = (entrada.message ?? '').trim();
  const inboundMessageId = `webhook:${flow.id}:${entrada.contactId}:${Date.now()}`;
  const resultado = advanceFlow(flow, {
    nodeId: null,
    variables: { ...(flow.variables ?? {}) },
    steps: 0,
    warnings: [],
  }, { message: texto });

  await persistirExecucao(supabase, {
    flowId: flow.id,
    contactId: entrada.contactId,
    connectionId: entrada.connectionId,
    inboundMessageId,
    texto,
  }, resultado);
  const aplicado = await aplicarAcoes(deps, {
    connectionId: entrada.connectionId,
    contactId: entrada.contactId,
    inboundMessageId,
    content: texto,
    assignedTo: null,
  }, flow.id, resultado.actions);
  await registrarContagemDeExecucao(supabase, flow.id);
  return { executado: true, mensagens: aplicado.textos, status: resultado.status };
}

/**
 * Tick de retomada: execuções pausadas em nó Aguardar com prazo vencido. Chamado
 * pela edge `chatbot-engine` (cron `chatbot-engine-resume`). Devolve quantas
 * execuções foram retomadas.
 */
export async function resumeExpiredExecutions(
  supabase: EvolutionDbClient,
  deps: ChatbotEngineDeps,
  limit = 20,
): Promise<number> {
  const { data: vencidas, error } = await supabase.from('chatbot_executions')
    .select('id, flow_id, contact_id, whatsapp_connection_id, current_node_id, status, variables, steps, warnings, resume_at, flow:chatbot_flows(id, name, trigger_type, trigger_value, nodes, edges, variables, whatsapp_connection_id)')
    .eq('status', 'paused')
    .not('resume_at', 'is', null)
    .filter('resume_at', 'lte', new Date().toISOString())
    .order('resume_at', { ascending: true })
    .limit(limit);
  if (error) {
    console.warn('[CHATBOT-ENGINE] leitura de retomadas falhou:', error.message);
    return 0;
  }
  const lista = Array.isArray(vencidas) ? vencidas : [];
  if (lista.length === 0) return 0;

  // Um contato com atendente assumido não recebe mensagem do bot.
  const contatosComAtendente = new Set<string>();
  const ids = [...new Set(lista.map((r) => (r as EvolutionRow).contact_id).filter((v): v is string => typeof v === 'string'))];
  if (ids.length > 0) {
    const { data: contatos } = await supabase.from('contacts')
      .select('id, assigned_to').in('id', ids).not('assigned_to', 'is', null);
    for (const c of Array.isArray(contatos) ? contatos : []) {
      const id = (c as EvolutionRow).id;
      if (typeof id === 'string') contatosComAtendente.add(id);
    }
  }

  let retomadas = 0;
  for (const linha of lista) {
    const row = linha as EvolutionRow;
    if (typeof row.id !== 'string' || typeof row.flow_id !== 'string') continue;
    const contactId = typeof row.contact_id === 'string' ? row.contact_id : '';
    const connectionId = typeof row.whatsapp_connection_id === 'string' ? row.whatsapp_connection_id : '';
    if (!contactId || !connectionId) continue;
    if (contatosComAtendente.has(contactId)) {
      await supabase.from('chatbot_executions').update({
        status: 'cancelled',
        error_message: 'conversa_assumida_por_atendente',
        completed_at: new Date().toISOString(),
      }).eq('id', row.id);
      continue;
    }
    const flow = toFlow((row.flow && typeof row.flow === 'object' ? row.flow : {}) as EvolutionRow);
    if (!flow) continue;
    const nodeId = typeof row.current_node_id === 'string' ? row.current_node_id : null;
    const no = findNode(flow, nodeId);
    if (no?.type !== 'delay') {
      await supabase.from('chatbot_executions').update({
        status: 'cancelled',
        error_message: 'retomada_em_no_invalido',
        completed_at: new Date().toISOString(),
      }).eq('id', row.id);
      continue;
    }
    const aresta = pickEdge(flow, no);
    const estado = toState(row, aresta?.target ?? null);
    const varsRetomada = estado.variables;
    const resultado = advanceFlow(flow, { ...estado, steps: 0 }, {
      message: typeof varsRetomada.last_message === 'string' ? String(varsRetomada.last_message) : '',
    });
    const inboundId = typeof varsRetomada.inbound_message_id === 'string'
      ? String(varsRetomada.inbound_message_id)
      : `resume:${row.id}:${Date.now()}`;
    await aplicarAcoes(deps, {
      connectionId,
      contactId,
      inboundMessageId: inboundId,
      content: '',
      assignedTo: null,
    }, flow.id, resultado.actions);
    const pausa = resultado.actions.find((a) => a.kind === 'pause');
    await supabase.from('chatbot_executions').update({
      current_node_id: resultado.state.nodeId,
      status: statusParaBanco(resultado),
      variables: { ...resultado.state.variables, warnings: resultado.state.warnings },
      steps: resultado.state.steps,
      warnings: resultado.state.warnings,
      resume_at: pausa && pausa.kind === 'pause' ? pausa.resumeAt : null,
      error_message: resultado.error ?? null,
      completed_at: resultado.status === 'paused' ? null : new Date().toISOString(),
    }).eq('id', row.id);
    retomadas += 1;
    if (retomadas >= MAX_RETOMADAS) break;
  }
  return retomadas;
}
