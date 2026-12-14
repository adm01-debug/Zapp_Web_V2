/**
 * L-04 / IA-107 — MOTOR DE EXECUÇÃO dos fluxos visuais do Chatbot.
 *
 * Antes deste módulo o editor de fluxos salvava `chatbot_flows.nodes` e
 * `chatbot_flows.edges` e NADA lia o grafo: a edge `chatbot-l1` é um agente de
 * IA por conexão (escolhe o fluxo `ai_l1` só para saber se está ativo), e
 * `chatbot_executions` não tinha escritor. O cartão `ChatbotHonestNotice`
 * existia exatamente para avisar o usuário disso ("os fluxos ainda não
 * respondem sozinhos").
 *
 * Este arquivo é a parte PURA do motor: interpreta o grafo e devolve uma lista
 * de ações (`text`, `transfer`, `pause`, `done`). Nada de banco, nada de rede —
 * a persistência e o envio ficam em `chatbot-engine-runtime.ts`. Assim o
 * comportamento do grafo pode ser testado sem Supabase.
 *
 * Tipos de nó (contrato do editor, `ChatbotNodeDialogs.tsx:21-30`):
 *   start | message | question | condition | action | delay | transfer | end
 * Campos (`ChatbotNode['data']`): content, options[], condition{field,operator,
 * value}, action, delaySeconds, transferTo.
 *
 * Ramos de saída usam `edges[].condition` (`true`/`false`, do editor de
 * Condição) ou a POSIÇÃO da aresta (ramo 1 = primeira opção da pergunta).
 */

export type EngineNodeType =
  | 'start'
  | 'message'
  | 'question'
  | 'condition'
  | 'action'
  | 'delay'
  | 'transfer'
  | 'end';

export interface EngineNode {
  id: string;
  /** O editor grava string livre; tipo desconhecido vira falha explícita. */
  type: string;
  data?: {
    label?: string;
    content?: string;
    options?: string[];
    condition?: { field?: string; operator?: string; value?: string };
    action?: string;
    delaySeconds?: number;
    transferTo?: string;
  } | null;
}

export interface EngineEdge {
  id?: string;
  source: string;
  target: string;
  label?: string;
  /** 'true' | 'false' nos ramos de um nó Condição. */
  condition?: string;
}

export interface EngineFlow {
  id: string;
  name: string;
  trigger_type: string;
  trigger_value: string | null;
  nodes: EngineNode[];
  edges: EngineEdge[];
  variables?: Record<string, unknown> | null;
  whatsapp_connection_id?: string | null;
}

export type EngineAction =
  | { kind: 'text'; text: string }
  | { kind: 'transfer'; reason: string | null }
  | {
    kind: 'pause';
    nodeId: string;
    /** ISO do instante de retomada; null = espera resposta do contato. */
    resumeAt: string | null;
    awaitingReply: boolean;
  }
  | { kind: 'done' };

export type EngineStatus = 'completed' | 'failed' | 'paused';

export interface EngineState {
  nodeId: string | null;
  variables: Record<string, unknown>;
  steps: number;
  warnings: string[];
}

export interface EngineResult {
  actions: EngineAction[];
  state: EngineState;
  status: EngineStatus;
  error?: string;
}

export interface EngineContext {
  /** Texto recebido do contato (vazio quando o fluxo começa por gatilho). */
  message: string;
  /** `now` injetável: o nó Aguardar precisa de instante previsível no teste. */
  now?: () => number;
  maxSteps?: number;
}

const DEFAULT_MAX_STEPS = 60;

/** Separa `trigger_value` em termos: vírgula/barra/quebra de linha, sem vazio. */
export function parseTriggerList(raw: string | null | undefined): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .split(/[,;\n|]/)
    .map((termo) => termo.trim().toLowerCase())
    .filter((termo) => termo.length > 0);
}

/**
 * Gatilho por palavra-chave: o termo casa quando aparece como palavra no texto
 * (evita "oi" casar dentro de "foi"). Termo com espaço/caractere especial casa
 * por substring, que é o que o autor espera ao digitar uma frase.
 */
export function matchesTrigger(message: string, raw: string | null | undefined): boolean {
  const termos = parseTriggerList(raw);
  if (termos.length === 0) return false;
  const texto = message.toLowerCase();
  return termos.some((termo) => {
    if (/^[a-z0-9_-]+$/.test(termo)) {
      const re = new RegExp(`(^|[^a-z0-9_-])${termo}([^a-z0-9_-]|$)`, 'u');
      return re.test(texto);
    }
    return texto.includes(termo);
  });
}

/** `menu` com valor vazio (ou `*`) casa qualquer mensagem — é o menu principal. */
export function matchesMenuTrigger(message: string, raw: string | null | undefined): boolean {
  const termos = parseTriggerList(raw);
  if (termos.length === 0 || termos.includes('*')) return true;
  return matchesTrigger(message, raw);
}

export function findStartNode(flow: EngineFlow): EngineNode | null {
  const nodes = Array.isArray(flow.nodes) ? flow.nodes : [];
  return nodes.find((no) => no.type === 'start') ?? nodes[0] ?? null;
}

export function findNode(flow: EngineFlow, nodeId: string | null): EngineNode | null {
  if (!nodeId) return null;
  const nodes = Array.isArray(flow.nodes) ? flow.nodes : [];
  return nodes.find((no) => no.id === nodeId) ?? null;
}

function edgesFrom(flow: EngineFlow, nodeId: string): EngineEdge[] {
  const edges = Array.isArray(flow.edges) ? flow.edges : [];
  return edges.filter((aresta) => aresta.source === nodeId && typeof aresta.target === 'string');
}

function edgeBranch(edge: EngineEdge): string {
  return typeof edge.condition === 'string' ? edge.condition.trim().toLowerCase() : '';
}

/**
 * Aresta de saída de um nó comum: a primeira cadastrada. Nó Condição escolhe o
 * ramo marcado (`true`/`false`); sem marcação, `true` = primeira aresta e
 * `false` = segunda — o editor permite ligar as duas sem rotular.
 */
export function pickEdge(flow: EngineFlow, node: EngineNode, branch?: boolean): EngineEdge | null {
  const arestas = edgesFrom(flow, node.id);
  if (arestas.length === 0) return null;
  if (branch === undefined) return arestas[0];
  const alvo = branch ? 'true' : 'false';
  const marcada = arestas.find((aresta) => edgeBranch(aresta) === alvo);
  if (marcada) return marcada;
  const semMarcacao = arestas.filter((aresta) => edgeBranch(aresta) === '');
  if (semMarcacao.length === 0) return null;
  return branch ? semMarcacao[0] : semMarcacao[1] ?? null;
}

/** Compara o valor do contexto com o esperado, conforme o operador do editor. */
export function evaluateCondition(
  operator: string | undefined,
  fieldValue: unknown,
  expected: string | undefined,
): boolean {
  const atual = fieldValue === null || fieldValue === undefined ? '' : String(fieldValue);
  const alvo = expected === undefined || expected === null ? '' : String(expected);
  switch ((operator ?? 'equals').trim().toLowerCase()) {
    case 'equals':
      return atual.trim().toLowerCase() === alvo.trim().toLowerCase();
    case 'not_equals':
      return atual.trim().toLowerCase() !== alvo.trim().toLowerCase();
    case 'contains':
      return atual.toLowerCase().includes(alvo.toLowerCase());
    case 'not_contains':
      return !atual.toLowerCase().includes(alvo.toLowerCase());
    case 'greater_than': {
      const a = Number(atual);
      const b = Number(alvo);
      return Number.isFinite(a) && Number.isFinite(b) && a > b;
    }
    case 'less_than': {
      const a = Number(atual);
      const b = Number(alvo);
      return Number.isFinite(a) && Number.isFinite(b) && a < b;
    }
    default:
      return false;
  }
}

/**
 * Campo da condição → valor. Nomes aceitos (os que o autor digita no editor):
 * `mensagem`/`resposta`/`ultima_mensagem` = texto recebido; qualquer outro nome
 * é lido das variáveis do fluxo (`variavel.nome` também vale).
 */
export function resolveConditionField(
  field: string | undefined,
  ctx: { message: string; variables: Record<string, unknown> },
): unknown {
  const nome = (field ?? 'mensagem').trim().toLowerCase();
  if (nome === '' || nome === 'mensagem' || nome === 'resposta' || nome === 'resposta_do_contato' ||
    nome === 'ultima_mensagem') {
    return ctx.message;
  }
  const chave = nome.startsWith('variavel.') ? nome.slice('variavel.'.length) : nome;
  return ctx.variables[chave];
}

/** Substitui `{{chave}}` no texto pelo valor da variável; ausente fica vazio. */
export function interpolate(text: string, variables: Record<string, unknown>): string {
  return text.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, chave: string) => {
    const valor = variables[chave];
    return valor === null || valor === undefined ? '' : String(valor);
  });
}

/** Lista numerada das opções, no formato que o contato digita de volta. */
export function renderQuestion(content: string, options: string[] | undefined, variables: Record<string, unknown>): string {
  const corpo = interpolate(content ?? '', variables).trim();
  const lista = Array.isArray(options) ? options.filter((o) => typeof o === 'string' && o.trim().length > 0) : [];
  if (lista.length === 0) return corpo;
  const menu = lista.map((opcao, indice) => `*${indice + 1}.* ${interpolate(opcao, variables).trim()}`).join('\n');
  return corpo.length > 0 ? `${corpo}\n\n${menu}` : menu;
}

/**
 * Resposta do contato → índice da opção (0-based). Aceita o número digitado e o
 * texto da opção. `null` = não casou nenhuma opção.
 */
export function parseAnswer(reply: string, options: string[] | undefined): number | null {
  const lista = Array.isArray(options) ? options : [];
  if (lista.length === 0) return null;
  const texto = reply.trim().toLowerCase();
  if (texto.length === 0) return null;
  const numero = Number(texto.replace(/[^0-9]/g, ''));
  if (/^\s*\d+\s*\.?\s*$/.test(texto) || /^(opcao|opção)\s*\d+$/.test(texto)) {
    if (Number.isInteger(numero) && numero >= 1 && numero <= lista.length) return numero - 1;
  }
  const exato = lista.findIndex((opcao) => opcao.trim().toLowerCase() === texto);
  if (exato >= 0) return exato;
  const parcial = lista.findIndex((opcao) => opcao.trim().length > 0 && texto.includes(opcao.trim().toLowerCase()));
  return parcial >= 0 ? parcial : null;
}

interface ActionCommand {
  nome: string;
  valor: string;
}

/**
 * `data.action` do nó Ação é texto livre no editor. Formatos reconhecidos:
 * `set_variable:chave=valor`, `send_message:texto`, `transfer:motivo`, `end`.
 * Sem formato (`acao` solta) é aceito como aviso, não como falha.
 */
export function parseActionCommand(raw: string | undefined): ActionCommand | null {
  if (typeof raw !== 'string') return null;
  const texto = raw.trim();
  if (texto.length === 0) return null;
  const separador = texto.indexOf(':');
  if (separador < 0) return { nome: texto.toLowerCase(), valor: '' };
  return {
    nome: texto.slice(0, separador).trim().toLowerCase(),
    valor: texto.slice(separador + 1).trim(),
  };
}

function stateOf(
  nodeId: string | null,
  variables: Record<string, unknown>,
  steps: number,
  warnings: string[],
): EngineState {
  return { nodeId, variables, steps, warnings };
}

/**
 * Caminha o grafo a partir de `state.nodeId` (ou do nó Início) e devolve as
 * ações. Para no primeiro nó que precisa do contato (pergunta/aguardar) ou que
 * encerra o fluxo (fim/transferência).
 */
export function advanceFlow(flow: EngineFlow, state: EngineState, ctx: EngineContext): EngineResult {
  const now = ctx.now ?? (() => Date.now());
  const maxSteps = ctx.maxSteps ?? DEFAULT_MAX_STEPS;
  const variables: Record<string, unknown> = { ...state.variables };
  const warnings = [...state.warnings];
  const actions: EngineAction[] = [];
  let atual = state.nodeId ?? findStartNode(flow)?.id ?? null;
  let steps = state.steps;

  while (atual && steps < maxSteps) {
    const node = findNode(flow, atual);
    if (!node) {
      return {
        actions,
        state: stateOf(atual, variables, steps, warnings),
        status: 'failed',
        error: `no_inexistente:${atual}`,
      };
    }
    steps += 1;
    const data = node.data ?? {};

    switch (node.type) {
      case 'start': {
        const aresta = pickEdge(flow, node);
        atual = aresta?.target ?? null;
        break;
      }
      case 'message': {
        const texto = renderQuestion(data.content ?? '', undefined, variables);
        if (texto.length > 0) actions.push({ kind: 'text', text: texto });
        const aresta = pickEdge(flow, node);
        atual = aresta?.target ?? null;
        break;
      }
      case 'question': {
        const prompt = renderQuestion(data.content ?? '', data.options, variables);
        actions.push({ kind: 'text', text: prompt });
        actions.push({ kind: 'pause', nodeId: node.id, resumeAt: null, awaitingReply: true });
        return { actions, state: stateOf(node.id, variables, steps, warnings), status: 'paused' };
      }
      case 'condition': {
        const campo = resolveConditionField(data.condition?.field, { message: ctx.message, variables });
        const resultado = evaluateCondition(data.condition?.operator, campo, data.condition?.value);
        const aresta = pickEdge(flow, node, resultado);
        atual = aresta?.target ?? null;
        break;
      }
      case 'action': {
        const comando = parseActionCommand(data.action);
        if (!comando) {
          warnings.push(`acao_vazia:${node.id}`);
        } else if (comando.nome === 'set_variable') {
          const igual = comando.valor.indexOf('=');
          if (igual > 0) {
            const chave = comando.valor.slice(0, igual).trim();
            const valor = interpolate(comando.valor.slice(igual + 1).trim(), variables);
            if (chave.length > 0) variables[chave] = valor;
          } else {
            warnings.push(`acao_invalida:${node.id}`);
          }
        } else if (comando.nome === 'send_message') {
          const texto = renderQuestion(comando.valor, undefined, variables);
          if (texto.length > 0) actions.push({ kind: 'text', text: texto });
        } else if (comando.nome === 'transfer') {
          actions.push({ kind: 'transfer', reason: comando.valor.length > 0 ? comando.valor : null });
          return { actions, state: stateOf(node.id, variables, steps, warnings), status: 'completed' };
        } else if (comando.nome === 'end') {
          actions.push({ kind: 'done' });
          return { actions, state: stateOf(node.id, variables, steps, warnings), status: 'completed' };
        } else {
          // Ação sem formato reconhecido não pode derrubar o fluxo: fica no
          // histórico da execução para o autor corrigir o texto.
          warnings.push(`acao_desconhecida:${comando.nome}`);
        }
        const aresta = pickEdge(flow, node);
        atual = aresta?.target ?? null;
        break;
      }
      case 'delay': {
        const segundos = Number(data.delaySeconds);
        const espera = Number.isFinite(segundos) && segundos > 0 ? segundos : 5;
        const resumeAt = new Date(now() + espera * 1000).toISOString();
        actions.push({ kind: 'pause', nodeId: node.id, resumeAt, awaitingReply: false });
        return { actions, state: stateOf(node.id, variables, steps, warnings), status: 'paused' };
      }
      case 'transfer': {
        const motivo = typeof data.transferTo === 'string' && data.transferTo.trim().length > 0
          ? interpolate(data.transferTo.trim(), variables)
          : null;
        actions.push({ kind: 'transfer', reason: motivo });
        return { actions, state: stateOf(node.id, variables, steps, warnings), status: 'completed' };
      }
      case 'end': {
        actions.push({ kind: 'done' });
        return { actions, state: stateOf(node.id, variables, steps, warnings), status: 'completed' };
      }
      default: {
        return {
          actions,
          state: stateOf(node.id, variables, steps, warnings),
          status: 'failed',
          error: `tipo_de_no_desconhecido:${node.type}`,
        };
      }
    }
  }

  if (atual) {
    return {
      actions,
      state: stateOf(atual, variables, steps, warnings),
      status: 'failed',
      error: `passos_demais:${maxSteps}`,
    };
  }
  actions.push({ kind: 'done' });
  return { actions, state: stateOf(null, variables, steps, warnings), status: 'completed' };
}

/**
 * Retomada de um nó Pergunta com a resposta do contato. Resposta fora das
 * opções NÃO encerra a execução: reenvia a pergunta e continua pausada (o
 * contato pode ter digitado qualquer coisa). Depois de `maxReprompts` o fluxo
 * segue pela primeira aresta, para não prender o contato num menu.
 */
export function answerQuestion(
  flow: EngineFlow,
  state: EngineState,
  reply: string,
  ctx: Omit<EngineContext, 'message'> & { maxReprompts?: number },
): EngineResult {
  const node = findNode(flow, state.nodeId);
  if (!node || node.type !== 'question') {
    return advanceFlow(flow, state, { ...ctx, message: reply });
  }
  const data = node.data ?? {};
  const opcoes = Array.isArray(data.options) ? data.options : [];
  const escolha = parseAnswer(reply, opcoes);
  const variables: Record<string, unknown> = { ...state.variables, resposta: reply };
  const warnings = [...(state.warnings ?? [])];

  if (escolha === null) {
    const tentativas = Number(state.variables?.__reprovados ?? 0) + 1;
    const limite = ctx.maxReprompts ?? 3;
    if (tentativas <= limite) {
      variables.__reprovados = tentativas;
      return {
        actions: [{
          kind: 'text',
          text: renderQuestion(data.content ?? '', opcoes, variables),
        }, { kind: 'pause', nodeId: node.id, resumeAt: null, awaitingReply: true }],
        state: stateOf(node.id, variables, state.steps + 1, warnings),
        status: 'paused',
      };
    }
    warnings.push(`resposta_invalida:${node.id}`);
  }

  delete variables.__reprovados;
  if (escolha !== null && opcoes[escolha] !== undefined) {
    variables.opcao = escolha + 1;
    variables.opcao_texto = opcoes[escolha];
  }

  const arestas = edgesFrom(flow, node.id);
  let alvo: string | null = null;
  if (escolha !== null && escolha < arestas.length) {
    alvo = arestas[escolha].target;
  } else if (arestas.length > 0) {
    alvo = arestas[0].target;
  }
  return advanceFlow(flow, stateOf(alvo, variables, state.steps + 1, warnings), { ...ctx, message: reply });
}
