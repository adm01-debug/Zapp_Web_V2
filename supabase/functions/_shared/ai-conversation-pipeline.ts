/**
 * Pipeline compartilhado das capacidades de CONVERSA por IA
 * (`ai-conversation-analysis` e `ai-conversation-summary`).
 *
 * POR QUE ESTE MÓDULO EXISTE: as duas funções nasceram uma copiando a outra —
 * checagem de visibilidade do contato, montagem do texto da conversa, corpo da
 * chamada ao modelo, extração do JSON, tradução do vocabulário legado e leitura
 * da resposta eram byte a byte iguais. O SonarCloud mediu 4,6% de duplicação em
 * código novo (limite 3%) exatamente nesses trechos; este módulo é a cópia
 * ÚNICA deles.
 *
 * O que é ESPECÍFICO de cada capacidade continua com ela e chega aqui como
 * PARÂMETRO explícito: schema Zod, prompt de sistema, esquema da ferramenta do
 * modelo e mensagens de erro. Nada aqui adivinha domínio nem inventa default:
 * valor ausente continua ausente, valor inválido continua rejeitado pelo
 * contrato de saída de quem chamou.
 *
 * O contrato HTTP público das duas funções não muda: mesmas mensagens, mesmos
 * status, mesma ordem de operações, mesmos campos gravados.
 *
 * POR QUE A ANÁLISE USA OS CONSTRUTORES DE RESPOSTA E O RESUMO NÃO: o contrato
 * de origem do `ai-conversation-summary` (teste que lê o fonte daquela função)
 * fixa a forma LITERAL do envelope de rejeição, do registro gravado na RPC e do
 * envelope de sucesso; por isso o resumo mantém esse trecho escrito no próprio
 * arquivo, usando daqui só as FÁBRICAS de envelope (`persistenceFailureEnvelope`
 * e `conversationRunEnvelope`), que são as mesmas para os dois. O
 * `ai-conversation-analysis` não tem essa amarra e chama os construtores de
 * resposta completos. É a única diferença de estilo entre as duas funções.
 */
import { jsonResponse, errorResponse, Logger, createAuthedClient } from "./validation.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { generateWithRouting } from "./ai-generate.ts";
import type { AiPurpose } from "./ai-routing.ts";
import { parseJsonObject } from "./ai-json.ts";
import { buildAiEnvelope, type ContractIssue } from "./ai-response-contracts.ts";
import type { NormalizedNumber } from "./ai-values.ts";
import { CONTEXT_CONTRACT_VERSION, CONTEXT_LIMITS, type ConversationContextBudget } from "./schemas.ts";
import { redactDocumentos } from "./redact-pii.ts";
import { conteudoParaIA } from "./conteudo-para-ia.ts";

/** Uma mensagem da conversa, como o corpo da requisição entrega. */
export interface ConversationTurn {
  /** Id da mensagem, quando conhecido. Alimenta a impressão digital (IA-070). */
  id?: string;
  sender?: string;
  content?: string;
  /** ISO 8601. Alimenta as métricas de tempo (IA-066). */
  created_at?: string;
}

/**
 * Checagem de visibilidade do contato (IA-004).
 *
 * A função roda com service_role (bypassa RLS): sem esta confirmação, qualquer
 * usuário autenticado poderia usar um `contactId` que não enxerga para ler
 * notas/sentimento/histórico (PII). Quem manda é a RLS real de `contacts`,
 * consultada por um client autenticado com o token do próprio usuário.
 * Contato inexistente/invisível é tratado como AUSENTE (`null`), nunca como
 * erro — a capacidade segue sem contexto de contato.
 */
export async function resolveVisibleContactId(
  req: Request,
  contactId?: string | null,
): Promise<string | null> {
  const candidate = contactId ?? null;
  if (!candidate) return candidate;

  const authedClient = await createAuthedClient(req);
  const { data: visibleContact } = await authedClient
    .from('contacts')
    .select('id')
    .eq('id', candidate)
    .maybeSingle();
  return visibleContact ? candidate : null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const PERIOD_PAGE_SIZE = 100;
/** Corte mais antigo aceito do cliente — mesmo teto do `periodDays` (365). */
const MAX_PERIOD_LOOKBACK_DAYS = 366;

/**
 * IA-062 — início do recorte no servidor. Usa o `periodStart` do cliente (o
 * mesmo corte em meia-noite local que a tela aplica) quando ele é uma data
 * válida e não vai além de um ano; senão, `agora - periodDays`.
 */
export function resolvePeriodSince(periodDays: number, periodStart?: string | null, now: Date = new Date()): string {
  const fallback = new Date(now.getTime() - periodDays * DAY_MS);
  if (!periodStart) return fallback.toISOString();
  const start = Date.parse(periodStart);
  if (Number.isNaN(start) || start < now.getTime() - MAX_PERIOD_LOOKBACK_DAYS * DAY_MS) {
    return fallback.toISOString();
  }
  return new Date(start).toISOString();
}

/**
 * IA-062 — janela de leitura do histórico no servidor. `null` em `since`/«until»
 * significa “sem corte” (Qualquer data); `lastInteraction` pede a leitura até o
 * início da última sessão contínua (mesmo gap de 4h da tela).
 */
export interface MessageWindow {
  since?: string | null;
  until?: string | null;
  lastInteraction?: boolean;
}

/** Mesmo intervalo que a tela trata como “mesma interação” (PeriodFilterSelector). */
const SESSION_GAP_MS = 4 * 60 * 60 * 1000;

/**
 * IA-062 — traduz o recorte escolhido no seletor para a janela que o servidor lê.
 * `days` é o comportamento antigo (`periodStart` ou `agora - periodDays`); `custom`
 * usa as duas pontas; `all` não corta nada; `last_interaction` delega ao leitor
 * (só se sabe onde a sessão começou lendo de trás para frente).
 */
export function resolveMessageWindow(input: {
  periodMode?: string | null;
  periodDays?: number | null;
  periodStart?: string | null;
  periodEnd?: string | null;
}, now: Date = new Date()): MessageWindow {
  const modo = input.periodMode ?? (typeof input.periodDays === 'number' ? 'days' : 'all');
  if (modo === 'all') return {};
  if (modo === 'last_interaction') return { lastInteraction: true };
  if (modo === 'custom') {
    // Data inválida não pode virar “sem corte” silencioso: nesse caso o cliente
    // errou o cálculo e a tela mostraria um recorte que o servidor ignorou.
    const since = input.periodStart ? Date.parse(input.periodStart) : NaN;
    const until = input.periodEnd ? Date.parse(input.periodEnd) : NaN;
    return {
      since: Number.isNaN(since) ? null : new Date(since).toISOString(),
      until: Number.isNaN(until) ? null : new Date(until).toISOString(),
    };
  }
  return { since: resolvePeriodSince(input.periodDays ?? 1, input.periodStart, now) };
}

/**
 * IA-062 — histórico do período buscado no SERVIDOR, não só o que a tela tinha
 * carregado. O `client` deve ser o autenticado do usuário (`createAuthedClient`):
 * quem decide o que ele pode ler é a RLS de `messages`.
 *
 * Lê do mais novo para o mais antigo, em páginas, até `cap` mensagens; devolve
 * em ordem cronológica. Aplica os mesmos tetos que o schema aplica ao corpo
 * (por mensagem e agregado — descartando as mais ANTIGAS) e mascara
 * CPF/CNPJ/cartão antes de qualquer coisa ir ao provedor de IA. Erro de leitura
 * é lançado: lista vazia silenciosa esconderia a falha.
 */
export async function loadPeriodMessages(
  client: SupabaseClient,
  contactId: string,
  sinceIso: string,
  cap: number = CONTEXT_LIMITS.maxMessages,
): Promise<ConversationTurn[]> {
<<<<<<< HEAD
  const newestFirst: Array<{ id?: string | null; sender?: string | null; content?: string | null; created_at?: string | null; message_type?: string | null; transcription?: string | null; caption?: string | null; media_filename?: string | null }> = [];
=======
  return loadWindowMessages(client, contactId, { since: sinceIso }, cap);
}

/**
 * IA-062 — leitura da janela resolvida: `since`/«until» opcionais e o modo
 * “última interação”, que para de página quando encontra o gap de sessão.
 * O resto (paginação, tetos do contrato, máscara de documento, ordem
 * cronológica) é exatamente o de `loadPeriodMessages`.
 */
export async function loadWindowMessages(
  client: SupabaseClient,
  contactId: string,
  window: MessageWindow,
  cap: number = CONTEXT_LIMITS.maxMessages,
): Promise<ConversationTurn[]> {
  const newestFirst: MessageRow[] = [];
>>>>>>> c2e3ee80de4 (feat: entrega o codigo real das 6 PRs em conflito (nao-doc))
  for (let offset = 0; offset < cap; offset += PERIOD_PAGE_SIZE) {
    const end = Math.min(offset + PERIOD_PAGE_SIZE, cap) - 1;
    let query = client
      .from('messages')
<<<<<<< HEAD
      .select('id, sender, content, message_type, created_at, transcription, caption, media_filename')
=======
      .select('id, sender, content, message_type, caption, media_filename, transcription, created_at')
>>>>>>> c2e3ee80de4 (feat: entrega o codigo real das 6 PRs em conflito (nao-doc))
      .eq('contact_id', contactId)
      .or('is_deleted.is.null,is_deleted.eq.false')
      .in('sender', ['agent', 'contact']);
    if (window.since) query = query.gte('created_at', window.since);
    if (window.until) query = query.lte('created_at', window.until);
    const { data, error } = await query
      .order('created_at', { ascending: false })
      .range(offset, end);
    if (error) throw new Error(`Falha ao ler o histórico do período: ${error.message}`);
    const page = Array.isArray(data) ? data : [];
    newestFirst.push(...page);
    // “Última interação”: a sessão termina no primeiro intervalo maior que o
    // gap; a mensagem anterior a ele já é a conversa de outro dia.
    if (window.lastInteraction && page.length >= 2) {
      for (let i = 0; i < page.length - 1; i++) {
        const novo = Date.parse(page[i]?.created_at ?? '');
        const velho = Date.parse(page[i + 1]?.created_at ?? '');
        if (!Number.isNaN(novo) && !Number.isNaN(velho) && novo - velho > SESSION_GAP_MS) {
          newestFirst.length = newestFirst.length - page.length + i + 1;
          return toTurns(newestFirst);
        }
      }
    }
    if (page.length < end - offset + 1) break;
  }

  return toTurns(newestFirst);
}

/** Linha lida de `messages` — traz o que o enriquecimento de mídia precisa. */
interface MessageRow {
  id?: string | null;
  sender?: string | null;
  content?: string | null;
  message_type?: string | null;
  caption?: string | null;
  media_filename?: string | null;
  transcription?: string | null;
  created_at?: string | null;
}

/** Prefixo da transcrição de áudio (mesmo texto do front, IA-139). */
const AUDIO_PREFIX = 'Áudio transcrito: ';
/** Teto da transcrição incluída por áudio. */
const MAX_TRANSCRIPTION = 1000;
const MEDIA_PLACEHOLDERS = new Set(['[Áudio]', '[Imagem]', '[Vídeo]', '[Documento]', '[Arquivo]']);

const textoLimpo = (valor: string | null | undefined): string =>
  typeof valor === 'string' ? valor.trim() : '';

function truncarTexto(texto: string, max: number): string {
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto;
}

/**
 * IA-139 levado para o servidor (IA-062): quando o histórico é lido do banco, o
 * áudio entrava como "[Audio]" e o documento só pelo nome. Usa transcrição e
 * legenda que já existem na mensagem, sem duplicar o que o webhook já gravou
 * no `content`. Máscara de PII continua sendo aplicada depois, em `toTurns`.
 */
export function enrichTurnContent(row: MessageRow): string {
  const content = typeof row.content === 'string' ? row.content : '';
  const tipo = row.message_type ?? 'text';
  const placeholder = MEDIA_PLACEHOLDERS.has(content.trim());

  if (tipo === 'audio' || tipo === 'ptt') {
    const transcricao = textoLimpo(row.transcription);
    if (!transcricao) return content;
    return AUDIO_PREFIX + truncarTexto(transcricao, MAX_TRANSCRIPTION);
  }

  if (tipo === 'document' || tipo === 'file') {
    const nome = textoLimpo(row.media_filename);
    if (!nome) return content;
    const legenda = textoLimpo(row.caption);
    const texto = legenda && legenda !== nome
      ? legenda
      : !placeholder && content.trim() !== nome ? content.trim() : '';
    return truncarTexto(
      texto ? `Documento ${nome}: ${texto}` : `Documento ${nome}`,
      CONTEXT_LIMITS.maxSingleMessageChars,
    );
  }

  if ((tipo === 'image' || tipo === 'video') && placeholder) {
    const legenda = textoLimpo(row.caption);
    if (!legenda) return content;
    return truncarTexto(`${tipo === 'image' ? 'Imagem' : 'Vídeo'} com legenda: ${legenda}`, CONTEXT_LIMITS.maxSingleMessageChars);
  }

  return content;
}

/** Tetos do contrato + máscara, na ordem cronológica. As mais novas ganham a vaga. */
function toTurns(newestFirst: MessageRow[]): ConversationTurn[] {
  const kept: ConversationTurn[] = [];
  let totalChars = 0;
  for (const row of newestFirst) {
<<<<<<< HEAD
    const original = (typeof row.content === 'string' ? row.content : '').slice(0, CONTEXT_LIMITS.maxSingleMessageChars);
    // IA-139: anexo entra como conteúdo enriquecido; se o enriquecimento não
    // couber no teto agregado, a mensagem volta ao `content` original — a mesma
    // conversa que hoje analisa não pode passar a ser cortada por causa disso.
    let content = conteudoParaIA(row).slice(0, CONTEXT_LIMITS.maxSingleMessageChars);
    if (totalChars + content.length > CONTEXT_LIMITS.maxTotalChars) {
      if (totalChars + original.length > CONTEXT_LIMITS.maxTotalChars) break;
      content = original;
    }
=======
    const content = enrichTurnContent(row).slice(0, CONTEXT_LIMITS.maxSingleMessageChars);
    if (totalChars + content.length > CONTEXT_LIMITS.maxTotalChars) break;
>>>>>>> c2e3ee80de4 (feat: entrega o codigo real das 6 PRs em conflito (nao-doc))
    totalChars += content.length;
    kept.push({
      id: row.id ?? undefined,
      sender: row.sender ?? undefined,
      content: redactDocumentos(content),
      created_at: row.created_at ?? undefined,
    });
  }
  return kept.reverse();
}

/** Métricas de tempo da conversa, medidas por timestamps (IA-066). */
export interface ConversationTimingMetrics {
  /** Primeira mensagem do recorte. */
  startedAt: string;
  /** Última mensagem do recorte. */
  lastAt: string;
  /** Duração total, da primeira à última mensagem. */
  totalMinutes: number;
  /** Média de espera do interlocutor: do envio dele até a 1ª resposta do nosso lado. */
  avgCustomerWaitMinutes: number | null;
  /** Maior espera do interlocutor. */
  maxCustomerWaitMinutes: number | null;
  /** Média da nossa resposta, do recebimento até o envio. */
  avgAgentResponseMinutes: number | null;
  /** Quantas esperas do interlocutor entraram na média. */
  customerWaits: number;
  /** Mensagens sem `created_at` — não entram no cálculo. */
  turnsWithoutTimestamp: number;
}

const arredondar = (minutos: number): number => Math.round(minutos * 10) / 10;

function minutosEntre(anterior: string, posterior: string): number | null {
  const a = Date.parse(anterior);
  const b = Date.parse(posterior);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return (b - a) / 60000;
}

/**
 * IA-066 — métricas de tempo medidas pelos timestamps das mensagens.
 *
 * Antes o prompt pedia ao modelo que "considerasse o tempo de resposta" sem
 * entregar nenhum número: o modelo então estimava (isto é, inventava) a espera.
 * Aqui a conta é feita em código, sobre os horários reais, e o resultado vai no
 * prompt como dado. Devolve `null` quando há menos de duas mensagens datadas.
 */
export function computeConversationTiming(turns: ConversationTurn[]): ConversationTimingMetrics | null {
  const datadas = turns.filter((t) => {
    if (!t.created_at) return false;
    return !Number.isNaN(Date.parse(t.created_at));
  });
  const turnsWithoutTimestamp = turns.length - datadas.length;
  if (datadas.length < 2) return null;

  const ordenadas = [...datadas].sort((a, b) => Date.parse(a.created_at!) - Date.parse(b.created_at!));
  const primeira = ordenadas[0].created_at!;
  const ultima = ordenadas[ordenadas.length - 1].created_at!;
  const duracao = minutosEntre(primeira, ultima) ?? 0;

  const esperasCliente: number[] = [];
  const respostasAgente: number[] = [];

  // Espera do interlocutor: da PRIMEIRA mensagem dele ainda sem resposta até a
  // nossa resposta. Contar par a par subestimaria a espera quando ele manda
  // várias mensagens seguidas (ele esperou desde a primeira).
  let primeiraSemResposta: string | null = null;
  for (let i = 0; i < ordenadas.length; i += 1) {
    const atual = ordenadas[i];
    const anterior = i > 0 ? ordenadas[i - 1] : null;
    if (atual.sender === 'agent') {
      if (primeiraSemResposta) {
        const delta = minutosEntre(primeiraSemResposta, atual.created_at!);
        if (delta !== null) esperasCliente.push(delta);
        primeiraSemResposta = null;
      }
      // Nós respondemos: o que veio do interlocutor depois conta como o nosso tempo de resposta.
    } else if (primeiraSemResposta === null) {
      primeiraSemResposta = atual.created_at!;
    }
    if (anterior && anterior.sender === 'agent' && atual.sender !== 'agent') {
      const delta = minutosEntre(anterior.created_at!, atual.created_at!);
      if (delta !== null) respostasAgente.push(delta);
    }
  }

  const media = (v: number[]): number | null =>
    v.length ? arredondar(v.reduce((s, x) => s + x, 0) / v.length) : null;

  return {
    startedAt: primeira,
    lastAt: ultima,
    totalMinutes: arredondar(duracao),
    avgCustomerWaitMinutes: media(esperasCliente),
    maxCustomerWaitMinutes: esperasCliente.length ? arredondar(Math.max(...esperasCliente)) : null,
    avgAgentResponseMinutes: media(respostasAgente),
    customerWaits: esperasCliente.length,
    turnsWithoutTimestamp,
  };
}

/**
 * Texto da conversa no formato que o prompt espera: `[quem falou]: conteúdo`.
 * `sender === 'agent'` é o nosso lado; qualquer outro valor é o interlocutor,
 * identificado pelo nome do contato (ou "Cliente" quando não há nome).
 */
export function buildConversationText(
  turns: ConversationTurn[],
  contactName?: string | null,
): string {
  const speaker = nomeDoInterlocutor(contactName);
  return turns
    .map((turn) => {
      const quem = turn.sender === 'agent' ? 'Atendente' : speaker;
      return `[${quem}]: ${neutralizarTurno(turn.content || '')}`;
    })
    .join('\n');
}

/**
 * IA-184 — injeção de prompt pelo texto do contato.
 *
 * O conteúdo de um turno é escrito pelo contato, de fora do sistema. Com uma
 * quebra de linha ele abria turno novo dentro do próprio turno e forjava
 * `[Atendente]:`, ou um nome de contato igual a "Atendente" trocava os papéis.
 * A defesa é no formato (tirar a capacidade de abrir linha e de abrir marcador),
 * não em lista de frases suspeitas — a lista erra nos dois sentidos: deixa passar
 * o que não previu e barra conversa legítima sobre o assunto.
 */
export function neutralizarTurno(texto: string): string {
  return texto
    // Um turno ocupa uma linha: sem linha nova não há turno nem seção novos.
    .replace(/\r\n|\r|\n/g, ' ⏎ ')
    // O marcador de papel deixa de abrir turno e continua legível para o modelo.
    .replace(/\[\s*([^\]\n]{1,40})\s*\]/g, '⟦$1⟧')
    // `===` deixa de fechar seção.
    .replace(/={3,}/g, '=');
}

/**
 * Nome do interlocutor no prefixo do turno. Se o contato se chama "Atendente"
 * (ou "Atendente:"...), o prefixo dele ficaria idêntico ao do nosso lado e o
 * modelo não distinguiria os papéis — por isso o nome recebe uma marca.
 */
function nomeDoInterlocutor(contactName?: string | null): string {
  const nome = (contactName || 'Cliente').replace(/[[\]\r\n]/g, ' ').trim() || 'Cliente';
  return nome.toLowerCase() === 'atendente' ? `${nome} (contato)` : nome;
}

/** Esquema da ferramenta do modelo: nomes das propriedades + obrigatórias. */
export interface ConversationToolSchema {
  properties: Record<string, unknown>;
  required: string[];
}

export interface ConversationToolDefinition {
  name: string;
  description: string;
  schema: ConversationToolSchema;
}

/** Propriedades do esquema da ferramenta iguais nas duas capacidades. */
export const CONVERSATION_STATUS_TOOL_SCHEMA = {
  type: "string",
  enum: ["resolvido", "pendente", "aguardando_cliente", "aguardando_atendente", "escalado"],
};

export const KEY_POINTS_TOOL_SCHEMA = {
  type: "array",
  items: { type: "string" },
  description: "Key points (max 5)",
};

export const NEXT_STEPS_TOOL_SCHEMA = {
  type: "array",
  items: { type: "string" },
  description: "Actionable next steps",
};

export const SENTIMENT_TOOL_SCHEMA = {
  type: "string",
  enum: ["positivo", "neutro", "negativo", "critico"],
};

export const CHURN_RISK_TOOL_SCHEMA = {
  type: "string",
  enum: ["low", "medium", "high"],
};

/** Campos do contato usados no prompt (a projeção vem por parâmetro). */
export interface ContactPromptFields {
  name?: string | null;
  company?: string | null;
  tags?: string[] | null;
  ai_priority?: string | null;
  ai_sentiment?: string | null;
  notes?: string | null;
  contact_type?: string | null;
}

/** Campos das análises anteriores usados no prompt. */
export interface RecentAnalysisPromptFields {
  sentiment?: string | null;
  sentiment_score?: number | null;
  summary?: string | null;
  urgency?: string | null;
  created_at?: string | null;
}

/**
 * Contexto de contato do prompt: a linha visível do contato e as três últimas
 * análises dele. A busca é a mesma nas duas capacidades (mesmas tabelas, mesmo
 * limit); o que muda é a PROJEÇÃO de colunas que cada prompt aproveita — por
 * isso ela vem por parâmetro, junto com o client service_role já criado por
 * quem chama. A ordem das duas consultas é a que existia em cada função.
 */
export async function loadContactPromptContext(input: {
  supabase: SupabaseClient;
  contactId: string;
  contactColumns: string;
  analysisColumns: string;
}): Promise<{ contact: ContactPromptFields | null; recentAnalyses: RecentAnalysisPromptFields[] }> {
  const { data: contact } = await input.supabase
    .from('contacts')
    .select(input.contactColumns)
    .eq('id', input.contactId)
    .maybeSingle();

  const { data: recentAnalyses } = await input.supabase
    .from('conversation_analyses')
    .select(input.analysisColumns)
    .eq('contact_id', input.contactId)
    .order('created_at', { ascending: false })
    .limit(3);

  return {
    contact: (contact ?? null) as ContactPromptFields | null,
    recentAnalyses: (recentAnalyses ?? []) as RecentAnalysisPromptFields[],
  };
}

/**
 * IA-065 — contexto OPERACIONAL real do contato: fila, canal/conexão e o
 * departamento/cargo do atendente responsável. Sem isto o modelo só INFERIA a
 * área da conversa e misturava assuntos de compras e vendas do mesmo contato.
 * Nome e e-mail do atendente não entram (dado pessoal desnecessário ao prompt);
 * `profiles.role` também não (o papel de permissão vive em `user_roles`).
 */
export interface OperationalPromptContext {
  queueName: string | null;
  channelType: string | null;
  connectionName: string | null;
  agentDepartment: string | null;
  agentJobTitle: string | null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Lê o contexto operacional com o client service_role de quem chama (o contato
 * já foi validado por `resolveVisibleContactId`). Consultas SEPARADAS, sem
 * embed PostgREST (ambíguo com as views `profiles_public` e
 * `whatsapp_connections_agent`). Qualquer falha devolve `null`: este contexto
 * é complementar e nunca pode derrubar a análise.
 */
export async function loadOperationalContext(
  supabase: SupabaseClient,
  contactId: string,
): Promise<OperationalPromptContext | null> {
  try {
    const { data: contact, error } = await supabase
      .from('contacts')
      .select('queue_id, channel_type, whatsapp_connection_id, assigned_to')
      .eq('id', contactId)
      .maybeSingle();
    if (error || !contact) return null;
    const row = contact as {
      queue_id?: string | null;
      channel_type?: string | null;
      whatsapp_connection_id?: string | null;
      assigned_to?: string | null;
    };

    const byId = async (table: string, columns: string, id: string | null | undefined) => {
      if (!id) return null;
      const { data, error: lookupError } = await supabase.from(table).select(columns).eq('id', id).maybeSingle();
      if (lookupError) return null;
      return (data ?? null) as Record<string, unknown> | null;
    };

    const [queue, connection, agent] = await Promise.all([
      byId('queues', 'name', row.queue_id),
      byId('whatsapp_connections', 'name', row.whatsapp_connection_id),
      byId('profiles', 'department, job_title', row.assigned_to),
    ]);

    return {
      queueName: textOrNull(queue?.name),
      channelType: textOrNull(row.channel_type),
      connectionName: textOrNull(connection?.name),
      agentDepartment: textOrNull(agent?.department),
      agentJobTitle: textOrNull(agent?.job_title),
    };
  } catch {
    return null;
  }
}

/** Linha do prompt com o contexto operacional; '' quando não há nenhum dado. */
export function formatOperationalContext(ctx: OperationalPromptContext | null): string {
  if (!ctx) return '';
  const parts: string[] = [];
  if (ctx.queueName) parts.push(`Fila: ${ctx.queueName}`);
  if (ctx.channelType || ctx.connectionName) {
    const channel = ctx.channelType ?? 'não informado';
    parts.push(`Canal: ${channel}${ctx.connectionName ? ` (conexão ${ctx.connectionName})` : ''}`);
  }
  if (ctx.agentJobTitle || ctx.agentDepartment) {
    const agentParts: string[] = [];
    if (ctx.agentJobTitle) agentParts.push(`cargo ${ctx.agentJobTitle}`);
    if (ctx.agentDepartment) agentParts.push(`departamento ${ctx.agentDepartment}`);
    parts.push(`Atendente: ${agentParts.join(', ')}`);
  }
  if (parts.length === 0) return '';
  return `\nContexto operacional (dado real do sistema, NÃO infira): ${parts.join('; ')}.`;
}

/** True quando o contexto operacional tem ao menos um campo preenchido. */
export function hasOperationalContext(ctx: OperationalPromptContext | null): ctx is OperationalPromptContext {
  return !!ctx && Object.values(ctx).some((v) => v !== null);
}

/**
 * Versão do contexto de IA do contato (IA-048): o instante da última projeção de
 * IA aplicada ao contato (`contacts.ai_projection_updated_at`), ou `null` quando
 * o contato nunca recebeu projeção. É o "relógio" contra o qual a revalidação
 * compara — a MESMA coluna que a trava de recência do banco usa.
 *
 * Lança quando a leitura falha (erro de rede/consulta): quem chama decide entre
 * tratar como "não medido" (não cancela) e propagar. Nunca devolve um instante
 * inventado.
 */
export async function loadContactProjectionVersion(
  supabase: SupabaseClient,
  contactId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('contacts')
    .select('ai_projection_updated_at')
    .eq('id', contactId)
    .maybeSingle();
  if (error) throw error;
  const value = (data as { ai_projection_updated_at?: string | null } | null)?.ai_projection_updated_at ?? null;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * Parâmetros da chamada roteada que ESTE pipeline entrega ao despacho central:
 * política do SERVIDOR em `system` (IA-037) e conversa do cliente em
 * `messages`, mais a ferramenta forçada (`tools` + `toolChoice`).
 *
 * O MODELO não existe aqui: quem o escolhe é o `generateWithRouting`, a partir do
 * provedor resolvido pela finalidade (IA-035). Nada de `model` fixo no corpo.
 */
export interface ConversationModelPayload {
  system: string;
  messages: Array<{ role: 'user'; content: string }>;
  tools: unknown[];
  toolChoice: unknown;
}

/**
 * Parâmetros da chamada ao modelo, idênticos nas duas capacidades: mesma forma
 * de mensagens (system + conversa) e mesma forma de ferramenta (function call
 * forçada). O que muda é exatamente o que chega por parâmetro: prompt,
 * nome/descrição da ferramenta e o esquema das propriedades.
 */
export function buildConversationModelBody(input: {
  systemPrompt: string;
  contactName?: string | null;
  conversationText: string;
  tool: ConversationToolDefinition;
}): ConversationModelPayload {
  const { tool } = input;
  return {
    system: input.systemPrompt,
    messages: [
      { role: 'user', content: `Conversa com ${input.contactName || 'Cliente'}:\n\n${input.conversationText}` },
    ],
    tools: [
      {
        type: "function",
        function: {
          name: tool.name,
          description: tool.description,
          parameters: {
            type: "object",
            properties: tool.schema.properties,
            required: tool.schema.required,
            additionalProperties: false,
          },
        },
      },
    ],
    toolChoice: { type: "function", function: { name: tool.name } },
  };
}

export interface ConversationModelRequest {
  /**
   * Finalidade do uso no roteamento central. NÃO tem default: as duas
   * capacidades declaram a sua (`'summary'` no resumo, `'analysis'` na análise)
   * e finalidade ausente é erro de programação tratado pelo pipeline — chutar
   * uma finalidade trocaria o provedor de quem chamou.
   */
  purpose: AiPurpose;
  functionName: string;
  userId: string | null;
  body: ConversationModelPayload;
  log: Logger;
  req: Request;
  /**
   * IA-051 — id do clique (IA-048) que originou a requisição. Opcional: quem
   * chama já o valida no próprio schema (uuid), e o registrador normaliza de
   * novo — um cliente que não mande nada continua funcionando sem correlação.
   */
  requestId?: string | null;
}

/**
 * Chama a IA pelo despacho central e devolve o JSON do modelo já extraído.
 *
 * Mesma sequência de antes, agora num só lugar: chamada roteada pela finalidade
 * (e auditada em `ai_usage_logs` pelo próprio despacho), erro de provedor
 * (429/402 devolvem `failure`; o resto estoura e vira 500 no chamador) e
 * extração do objeto — `tool_calls[0].function.arguments` e, se não houver tool
 * call, o `content` como texto JSON. Sem JSON parseável o resultado é
 * `rawOutput` não-objeto e quem chamou responde 502; nada é fabricado no lugar.
 */
export async function requestConversationModelJson(
  request: ConversationModelRequest,
): Promise<{ failure: Response | null; rawOutput: unknown }> {
  // Erro de PROGRAMAÇÃO, nunca de provedor: sem finalidade não existe roteamento
  // possível e escolher uma por conta própria mudaria a chamada paga de lugar.
  if (!request.purpose) {
    throw new TypeError(
      `${request.functionName}: 'purpose' é obrigatório em requestConversationModelJson (roteamento central).`,
    );
  }

  const { response, data } = await generateWithRouting({
    purpose: request.purpose,
    functionName: request.functionName,
    userId: request.userId,
    // IA-051 — a correlação atravessa o pipeline até o log de consumo.
    requestId: request.requestId ?? null,
    system: request.body.system,
    messages: request.body.messages,
    tools: request.body.tools,
    toolChoice: request.body.toolChoice,
  });

  if (!response.ok || !data) {
    if (response.status === 429) return { failure: errorResponse("Rate limit exceeded", 429, request.req), rawOutput: null };
    if (response.status === 402) return { failure: errorResponse("Payment required", 402, request.req), rawOutput: null };
    throw new Error(`AI gateway error: ${response.status}`);
  }

  const message = (data.choices as Array<{
    message?: { tool_calls?: Array<{ function?: { arguments?: string } }>; content?: string };
  }>)?.[0]?.message;
  const toolArguments = message?.tool_calls?.[0]?.function?.arguments;

  if (toolArguments) {
    try {
      return { failure: null, rawOutput: JSON.parse(toolArguments) };
    } catch {
      request.log.error("Failed to parse tool_call arguments");
      return { failure: null, rawOutput: parseJsonObject(toolArguments) };
    }
  }
  if (typeof message?.content === 'string') {
    return { failure: null, rawOutput: parseJsonObject(message.content) };
  }
  return { failure: null, rawOutput: null };
}

/**
 * Resposta 502 de "o modelo não devolveu JSON utilizável". A mensagem é da
 * capacidade (análise/resumo); o envelope e o status são comuns.
 */
export function noModelPayloadResponse(input: {
  capability: string;
  error: string;
  context: ConversationContextBudget;
  req: Request;
}): Response {
  return jsonResponse(buildAiEnvelope({
    capability: input.capability,
    status: 'error',
    error: input.error,
    context: input.context,
    evidence: { contractVersion: CONTEXT_CONTRACT_VERSION },
  }), 502, input.req);
}

/** Erros do contrato de saída em linhas curtas para o log (até 8, como antes). */
export function summarizeContractIssues(issues: ContractIssue[]): string[] {
  return issues.map((issue) => `${issue.path}: ${issue.message}`).slice(0, 8);
}

/** Contexto + evidência da rejeição do contrato de saída (mesma forma nas duas). */
export function contractRejectionEvidence(
  context: ConversationContextBudget,
  issues: ContractIssue[],
): { context: ConversationContextBudget; evidence: { contractVersion: typeof CONTEXT_CONTRACT_VERSION; errors: ContractIssue[] } } {
  return { context, evidence: { contractVersion: CONTEXT_CONTRACT_VERSION, errors: issues } };
}

/**
 * Envelope de falha ao GRAVAR a análise (IA-026/IA-027): mesma forma nas duas
 * capacidades. O status HTTP continua com quem chama, para o contrato de cada
 * função seguir legível no próprio arquivo.
 */
export function persistenceFailureEnvelope(input: {
  capability: string;
  error: string;
  context: ConversationContextBudget;
}) {
  return buildAiEnvelope({
    capability: input.capability,
    status: 'error',
    error: input.error,
    context: input.context,
    evidence: { contractVersion: CONTEXT_CONTRACT_VERSION },
  });
}

/** Contexto + evidência do envelope de execução bem-sucedida (IA-025). */
export function conversationRunEnvelope(
  context: ConversationContextBudget,
  valueIssues: Record<string, string>,
  vocabularyConversions: Array<{ field: string; from: unknown; to: string }>,
  projected: boolean,
  requestId?: string | null,
): {
  context: ConversationContextBudget;
  evidence: {
    contractVersion: typeof CONTEXT_CONTRACT_VERSION;
    valueIssues: Record<string, string>;
    vocabularyConversions: Array<{ field: string; from: unknown; to: string }>;
    projected: boolean;
  };
  requestId?: string;
} {
  return {
    context,
    evidence: { contractVersion: CONTEXT_CONTRACT_VERSION, valueIssues, vocabularyConversions, projected },
    // IA-048: ecoa o identificador da requisição SÓ quando o cliente mandou um.
    ...(typeof requestId === 'string' && requestId.length > 0 ? { requestId } : {}),
  };
}

/**
 * Registro canônico gravado por `persist_conversation_analysis`: o de-para
 * análise→coluna do banco existe uma única vez aqui. `computed` são os valores
 * calculados no handler (contrato numérico, coerção de contexto, prioridade
 * operacional) e chegam com o NOME DA COLUNA, para o mapeamento não se repetir
 * em cada capacidade.
 */
export function conversationAnalysisRecord(
  analysis: Record<string, unknown>,
  computed: Record<string, unknown>,
): Record<string, unknown> {
  return {
    department: analysis.department ?? null,
    relationship_type: analysis.relationshipType ?? null,
    summary: analysis.summary,
    sentiment: analysis.sentiment,
    key_points: analysis.keyPoints,
    next_steps: analysis.nextSteps,
    topics: analysis.topics,
    urgency: analysis.urgency,
    status: analysis.status,
    ...computed,
  };
}

/** Resposta de falha ao GRAVAR (IA-026/IA-027) no envelope comum. */
export function conversationPersistFailureResponse(input: {
  capability: string;
  message: string;
  context: ConversationContextBudget;
  req: Request;
}): Response {
  return jsonResponse(
    persistenceFailureEnvelope({ capability: input.capability, error: input.message, context: input.context }),
    502,
    input.req,
  );
}

/** Resposta da execução bem-sucedida: envelope comum + analysisId no topo. */
export function conversationRunResponse(input: {
  capability: string;
  status: 'ok' | 'partial';
  context: ConversationContextBudget;
  valueIssues: Record<string, string>;
  vocabularyConversions: Array<{ field: string; from: unknown; to: string }>;
  projected: boolean;
  analysisId: string | null;
  data: unknown;
  req: Request;
  /** IA-048: identificador da requisição, ecoado para o cliente descartar com segurança. */
  requestId?: string | null;
}): Response {
  return jsonResponse({
    ...buildAiEnvelope({
      capability: input.capability,
      status: input.status,
      ...conversationRunEnvelope(input.context, input.valueIssues, input.vocabularyConversions, input.projected, input.requestId),
      data: input.data,
    }),
    analysisId: input.analysisId,
  }, 200, input.req);
}

/**
 * Issues das notas normalizadas (IA-023), só para os campos que o modelo
 * MANDOU: campo ausente continua ausente e não gera issue.
 */
export function collectValueIssues(
  source: { sentimentScore?: number; customerSatisfaction?: number },
  normalized: { sentimentScore: NormalizedNumber; customerSatisfaction: NormalizedNumber },
): Record<string, string> {
  const issues: Record<string, string> = {};
  if (source.sentimentScore !== undefined && normalized.sentimentScore.issue) {
    issues.sentimentScore = normalized.sentimentScore.issue;
  }
  if (source.customerSatisfaction !== undefined && normalized.customerSatisfaction.issue) {
    issues.customerSatisfaction = normalized.customerSatisfaction.issue;
  }
  return issues;
}

/**
 * Tradução do vocabulário legado (IA-021/IA-022) de UM campo, aplicada sobre o
 * objeto cru do modelo antes do contrato de saída. Só registra conversão quando
 * o token era conhecido E difere do cru; valor desconhecido é deixado como está
 * para o contrato rejeitar (não existe adivinhação).
 */
export function applyVocabularyConversion(
  target: Record<string, unknown>,
  field: string,
  match: { value: string | null },
  conversions: Array<{ field: string; from: unknown; to: string }>,
): void {
  if (!match.value || match.value === target[field]) return;
  conversions.push({ field, from: target[field], to: match.value });
  target[field] = match.value;
}

// ─── Persistência com trava de versão (R2-INF-023) ───────────
// A comparação "a projeção avançou entre a leitura e o commit?" ficou ATÔMICA
// no banco: a RPC trava a linha do contato (`FOR UPDATE`) e só grava se a
// versão corrente for exatamente a que a revalidação mediu. Por isso os dois
// parâmetros novos são OBRIGATÓRIOS na assinatura — uma chamada sem eles nem
// existe (a sobrecarga antiga foi DROPada; proteção opcional seria o defeito
// de volta).

/** Argumentos da RPC `persist_conversation_analysis` (assinatura com trava). */
export type PersistConversationAnalysisArgs = {
  p_contact_id: string;
  p_analysis: Record<string, unknown>;
  /** Timestamp de TÉRMINO do trabalho (telemetria/recência), gerado no handler. */
  p_analyzed_at: string;
  /** IDENTIDADE do contexto: versão medida na revalidação. `null` = medido,
   *  o contato ainda não tinha projeção. */
  p_expected_projection_updated_at: string | null;
  /** `false` = versão não medida: a análise grava, a projeção NÃO é tentada. */
  p_should_project: boolean;
};

/**
 * Versão medida na revalidação → trava de versão da RPC.
 *
 * `undefined` ("não medido": a leitura imediatamente antes do efeito falhou)
 * desliga SÓ a projeção — a análise continua sendo gravada — e nunca finge uma
 * versão. `null` medido significa "o contato ainda não tem projeção" e é uma
 * versão esperada legítima: se outra análise projetar antes do commit, a RPC
 * devolve `superseded` igual.
 */
export function projectionGuardArgs(
  expectedVersion: string | null | undefined,
): Pick<PersistConversationAnalysisArgs, "p_expected_projection_updated_at" | "p_should_project"> {
  if (expectedVersion === undefined) {
    return { p_expected_projection_updated_at: null, p_should_project: false };
  }
  return { p_expected_projection_updated_at: expectedVersion, p_should_project: true };
}

/** Resultado da persistência, já traduzido para a decisão do handler. */
export type PersistConversationAnalysisOutcome =
  | { kind: "persisted"; analysisId: string | null; projected: boolean }
  | { kind: "superseded"; currentVersion: string | null }
  | { kind: "error"; error: { message?: string } };

/**
 * Chama a RPC `persist_conversation_analysis` e interpreta o resultado — o
 * caminho ÚNICO dos dois handlers (R2-INF-023/D9), para a decisão de
 * cancelamento não ser reimplementada em cada capacidade.
 *
 * `superseded` da RPC significa: a projeção avançou entre a leitura da
 * revalidação e o commit. NADA foi gravado (nem a linha de análise — IA-048) e
 * o handler deve responder o envelope `status:'cancelled'` canônico, nunca um
 * 200 'ok' com `projected:false`.
 *
 * A `rpc` chega como thunk para o literal `persist_conversation_analysis`
 * continuar legível no arquivo de cada capacidade; nos testes, um cliente falso
 * captura o payload — o que vai para o banco é sempre ESTE objeto.
 */
export async function persistConversationAnalysisGuarded(input: {
  rpc: (args: PersistConversationAnalysisArgs) => PromiseLike<{ data: unknown; error: unknown }>;
  args: PersistConversationAnalysisArgs;
}): Promise<PersistConversationAnalysisOutcome> {
  const { data, error } = await input.rpc(input.args);
  if (error) return { kind: "error", error: error as { message?: string } };
  const result = data as {
    analysis_id?: string | null;
    projected?: boolean;
    superseded?: boolean;
    current_version?: string | null;
  } | null;
  if (result?.superseded === true) {
    return { kind: "superseded", currentVersion: result.current_version ?? null };
  }
  return {
    kind: "persisted",
    analysisId: result?.analysis_id ?? null,
    projected: result?.projected === true,
  };
}
