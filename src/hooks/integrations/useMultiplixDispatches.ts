import { useRef } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
// F44: a criacao do disparo passa a viver na MESMA edge de dominio das leituras
// (`multiplix-dispatch`/`draft.create`, a acao que absorve o F08) — antes ela ia
// pela edge irma `multiplix-audience`, deixando dois caminhos de criacao.
// O erro de teto de destinatarios (F17) continua sendo a MESMA classe que o
// `MultiplixComposerDialog` captura por `instanceof`; por isso ela e importada
// (e nao duplicada aqui), para o `instanceof` do composer seguir valendo.
// `createMultiplixDraft` NAO entra: a criacao usa `invokeMultiplixDispatch`
// (abaixo, F44) — o import morto do cartao original foi removido no rebase.
import { MultiplixOverLimitError, type MultiplixResolvedRecipient, type MultiplixSearchFilters } from './useMultiplixAudience';
import { EDGE_ERROR_NETWORK, EDGE_ERROR_UNKNOWN, parseEdgeError } from '@/lib/invokeEdge';
import {
  MULTIPLIX_OUTSIDE_WINDOW, MultiplixSendError, multiplixActionErrorText,
} from './multiplixActionErrors';

export interface MultiplixDispatch {
  id: string;
  name: string;
  message_template: string;
  status: 'draft' | 'scheduled' | 'sending' | 'paused' | 'completed' | 'completed_with_failures' | 'failed' | 'cancelled';
  /**
   * F51: a versao do disparo. E ela que a tela manda no `confirm` (a versao
   * REVISADA) — a confirmacao e idempotente por `(dispatch_id, dispatch_version)`.
   * Ja vem no `dispatch.list` (DISPATCH_LIST_COLUMNS), nao precisa de leitura nova.
   */
  dispatch_version: number;
  total_recipients: number;
  sent_count: number;
  failed_count: number;
  delivered_count: number;
  outcome_unknown_count: number;
  started_at: string | null;
  paused_at: string | null;
  pause_reason: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface MultiplixRecipientRow {
  id: string;
  company_name_snapshot: string | null;
  destino_e164: string | null;
  status: string;
  sent_at: string | null;
  error_message: string | null;
  personalized_message: string | null;
  /** Tentativas de envio ja gastas neste destinatario (`recipients.list`). */
  attempt_count: number | null;
  /** Id da mensagem no provedor, quando o envio foi aceito (`recipients.list`). */
  external_id: string | null;
}

// ---------------------------------------------------------------------------
// Leitura via edge `multiplix-dispatch`.
//
// O front NAO le mais `multiplix_dispatches`/`multiplix_recipients` direto pelo
// PostgREST: a lista, o disparo do monitor, os destinatarios e a contagem de
// `skipped` passam pela edge (JWT obrigatorio), que aplica o escopo do usuario
// no servidor.
// ---------------------------------------------------------------------------

/** Forma normalizada de uma lista devolvida pela edge. `total` e `null` quando
 * a acao nao devolve a contagem exata (o chamador decide o fallback). */
export interface MultiplixListPayload<T> {
  rows: T[];
  total: number | null;
}

/** Lista de destinatarios entregue ao monitor, com a continuacao preservada. */
export interface MultiplixRecipientList {
  rows: MultiplixRecipientRow[];
  /** Contagem exata no servidor (`meta.total`) ou `null` quando nao veio. */
  total: number | null;
  /** true quando o teto de paginas foi atingido e ainda havia mais linhas atras. */
  truncated: boolean;
}

/**
 * Erro nomeado devolvido pela edge `multiplix-dispatch`.
 *
 * Contrato de resposta da edge (supabase/functions/multiplix-dispatch/index.ts):
 * sucesso -> `{ data: ... }` (jsonResponse); falha de negocio ->
 * `{ error: <codigo|mensagem> }` (errorResponse / DispatchError). Sem ler o
 * corpo de `error.context` o usuario so veria "Edge Function returned a
 * non-2xx status code".
 */
export class MultiplixDispatchEdgeError extends Error {
  readonly code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = 'MultiplixDispatchEdgeError';
    this.code = code;
  }
}

async function toMultiplixDispatchError(error: unknown): Promise<Error> {
  // A leitura do corpo de `error.context` e a extracao de codigo/mensagem sao
  // centralizadas em `parseEdgeError` (@/lib/invokeEdge) — era o mesmo parser
  // copiado em 4 arquivos. Aqui fica so a traducao para os erros de dominio.
  const parsed = await parseEdgeError(error, 'Falha ao chamar multiplix-dispatch');
  const raw = (parsed.raw && typeof parsed.raw === 'object' ? parsed.raw : {}) as {
    count?: number; limit?: number; message?: string;
  };
  // F17: `draft.create` responde o teto de destinatarios como erro NOMEADO com
  // o numero real (`{error, count, limit}`). Traduzir para o erro que o
  // composer ja captura mantem a confirmacao explicita funcionando — sem este
  // ramo, o usuario veria so "Disparo acima do teto..." sem o valor real nem o
  // botao de confirmar.
  if (parsed.code === 'multiplix_over_recipient_limit') {
    return new MultiplixOverLimitError(raw.count ?? 0, raw.limit ?? null, raw.message);
  }
  if (parsed.code !== EDGE_ERROR_UNKNOWN && parsed.code !== EDGE_ERROR_NETWORK) {
    return new MultiplixDispatchEdgeError(parsed.code, parsed.message);
  }
  return new Error(parsed.message);
}

/**
 * Invoca a edge `multiplix-dispatch` (roteador por `action`) com o JWT da
 * sessao e devolve o `data` da resposta.
 *
 * NAO use `invokeEdge` de `@/lib/supabaseHelpers`: ele nao envia o header
 * `Authorization` e esta edge exige `requireAuth` (voltaria 401). Mesmo padrao
 * ja usado em `useMultiplixAudience` e `invokeMultiplixSend`.
 */
export async function invokeMultiplixDispatch(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<unknown> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Not authenticated');
  const response = await supabase.functions.invoke('multiplix-dispatch', {
    body: { action, payload },
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (response.error) throw await toMultiplixDispatchError(response.error);
  // Devolve o corpo INTEIRO (`{ data, meta }`): o `meta.total` e a continuacao
  // da lista — quem desembrulha e o `readMultiplixList`, que sabe ler o total
  // do `data` ou do `meta`, em vez de jogar fora a contagem no caminho.
  return response.data;
}

/**
 * Normaliza o `data` das acoes de lista. A edge devolve as linhas dentro de
 * `data` — como lista direta (`{ data: [...] }`), num envelope com a contagem
 * exata (`{ data: { rows|items|recipients|dispatches: [...], total } }`) ou no
 * envelope de transporte `{ data: rows, meta: { limit, offset, total } }`.
 * Nao inventamos campo: so lemos `total` quando ele e de fato um numero.
 */
export function readMultiplixList<T>(data: unknown): MultiplixListPayload<T> {
  if (Array.isArray(data)) return { rows: data as T[], total: null };
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    // Envelope da edge: `{ data: rows|envelope, meta: { ..., total } }`. O total
    // do `data` tem prioridade; o `meta.total` cobre a resposta real do
    // `recipients.list`/`dispatch.list` (count exato via PostgREST).
    if ('data' in obj) {
      const inner = readMultiplixList<T>(obj.data);
      if (inner.total !== null) return inner;
      const meta = obj.meta;
      const metaTotal = meta && typeof meta === 'object'
        && typeof (meta as Record<string, unknown>).total === 'number'
        ? (meta as Record<string, unknown>).total as number
        : null;
      return { rows: inner.rows, total: metaTotal };
    }
    const key = (['rows', 'items', 'recipients', 'dispatches'] as const)
      .find((k) => Array.isArray(obj[k]));
    if (key) {
      const total = typeof obj.total === 'number' ? obj.total : null;
      return { rows: obj[key] as T[], total };
    }
  }
  throw new MultiplixDispatchEdgeError(
    'multiplix_list_shape',
    'multiplix-dispatch: resposta de lista em formato inesperado',
  );
}

/** Pagina da lista de disparos (mesmo limite que a tela ja usava: 50). */
const DISPATCH_LIST_LIMIT = 50;
/** Pagina de destinatarios que a tela pede (era o `limit(500)`). */
const RECIPIENT_LIST_LIMIT = 500;
/** Teto de linhas do fallback da contagem exata de `skipped`. */
const RECIPIENT_COUNT_PAGE_LIMIT = 1000;
/**
 * Teto de paginas do monitor: 20 x 500 = 10 000 destinatarios por consulta.
 * Sem teto, um servidor que ignore o `offset` e nao devolva `total` deixaria o
 * laco eterno; ao atingir o teto a lista e marcada como amostra (nunca truncada
 * em silencio).
 */
const RECIPIENT_MAX_PAGES = 20;

/**
 * Uma pagina do historico de disparos (`dispatch.list`).
 *
 * O `offset` e o numero de linhas JA carregadas: a lista usa o MESMO limite em
 * toda pagina, entao a continuacao pede a fatia seguinte — o historico nao e
 * carregado inteiro para depois esconder o resto. Junto das linhas vem o
 * `total` EXATO do servidor (`meta.total`, `count: 'exact'` no handler), que e
 * o que permite rotular o caso parcial em vez de vender a pagina como lista
 * completa.
 */
export async function fetchMultiplixDispatchesPage(offset = 0): Promise<MultiplixListPayload<MultiplixDispatch>> {
  const data = await invokeMultiplixDispatch('dispatch.list', {
    limit: DISPATCH_LIST_LIMIT,
    offset,
  });
  return readMultiplixList<MultiplixDispatch>(data);
}

export function useMultiplixDispatchesList() {
  return useQuery({
    queryKey: ['multiplix-dispatches-list'],
    queryFn: () => fetchMultiplixDispatchesPage(0),
    refetchInterval: 10_000,
  });
}

export function useMultiplixDispatch(dispatchId: string | null) {
  return useQuery({
    queryKey: ['multiplix-dispatch', dispatchId],
    queryFn: async () => {
      // O id viaja no payload: a edge aplica o recorte (`dispatch_id`) no MESMO
      // WHERE do escopo de dono e devolve o disparo mesmo que ele NAO esteja
      // entre os `DISPATCH_LIST_LIMIT` mais recentes. Sem o filtro a resposta
      // era so a primeira pagina de recentes e o monitor abria "Disparo nao
      // encontrado" para qualquer disparo mais antigo.
      const data = await invokeMultiplixDispatch('dispatch.list', {
        limit: DISPATCH_LIST_LIMIT,
        offset: 0,
        dispatch_id: dispatchId,
      });
      const found = readMultiplixList<MultiplixDispatch>(data).rows.find((d) => d.id === dispatchId);
      if (!found) {
        throw new MultiplixDispatchEdgeError('multiplix_dispatch_not_found', 'Disparo nao encontrado');
      }
      return found;
    },
    enabled: !!dispatchId,
    refetchInterval: 5_000,
  });
}

/**
 * Destinatarios de um disparo, paginando PELO TOTAL do servidor.
 *
 * R2-MOD-022: pedir so `limit=500/offset=0` e devolver unicamente as linhas
 * descartava a continuacao — um disparo com 501+ destinatarios nunca mostrava
 * do 501 em diante, e o operador nao tinha como saber que havia mais. Aqui a
 * pagina 1 sai (offset 0) e, enquanto ela vier CHEIA e o total conhecido nao
 * tiver sido alcancado, a pagina seguinte e pedida; o teto de `RECIPIENT_MAX_PAGES`
 * corta um servidor desobediente e marca `truncated` (a tela rotula a amostra).
 */
export function useMultiplixRecipients(dispatchId: string | null, statusFilter = 'all') {
  return useQuery({
    queryKey: ['multiplix-recipients', dispatchId, statusFilter],
    queryFn: async (): Promise<MultiplixRecipientList> => {
      const rows: MultiplixRecipientRow[] = [];
      let total: number | null = null;
      let truncated = false;
      for (let page = 0; ; page++) {
        const payload: Record<string, unknown> = {
          dispatch_id: dispatchId,
          limit: RECIPIENT_LIST_LIMIT,
          offset: page * RECIPIENT_LIST_LIMIT,
        };
        if (statusFilter !== 'all') payload.status = statusFilter;
        const data = await invokeMultiplixDispatch('recipients.list', payload);
        const parsed = readMultiplixList<MultiplixRecipientRow>(data);
        if (parsed.total !== null) total = parsed.total;
        rows.push(...parsed.rows);
        // Ultima pagina (incompleta) ou total do servidor ja alcancado: para.
        if (parsed.rows.length < RECIPIENT_LIST_LIMIT) break;
        if (total !== null && rows.length >= total) break;
        // Sem total e pagina sempre cheia: so o teto segura o laco.
        if (page + 1 >= RECIPIENT_MAX_PAGES) {
          truncated = true;
          break;
        }
      }
      return { rows, total, truncated };
    },
    enabled: !!dispatchId,
    refetchInterval: 5_000,
  });
}

/**
 * Contagem exata de destinatarios por status, via `recipients.list`.
 *
 * O monitor usa o total de `skipped` (empresa sem WhatsApp) para fechar o
 * progresso — `total_recipients`/`sent_count`/... nao contam `skipped`. O
 * contrato da acao devolve `total` (a contagem no servidor) junto das linhas.
 * Se o servidor responder SEM `total`, so aceitamos `rows.length` quando a
 * pagina NAO veio cheia (prova de que nao ha mais linhas atras do limite); uma
 * pagina cheia sem total significaria subcontagem silenciosa, entao falhamos
 * alto em vez de mostrar um numero errado.
 */
export async function fetchMultiplixRecipientsTotal(dispatchId: string, status: string): Promise<number> {
  const data = await invokeMultiplixDispatch('recipients.list', {
    dispatch_id: dispatchId,
    status,
    limit: RECIPIENT_COUNT_PAGE_LIMIT,
    offset: 0,
  });
  const { rows, total } = readMultiplixList<MultiplixRecipientRow>(data);
  if (total !== null) return total;
  if (rows.length < RECIPIENT_COUNT_PAGE_LIMIT) return rows.length;
  throw new MultiplixDispatchEdgeError(
    'multiplix_recipients_list_sem_total',
    'recipients.list nao devolveu total e a pagina veio cheia: contagem exata indisponivel',
  );
}

/**
 * Estimativa do disparo devolvida pela acao `estimate` da edge
 * `multiplix-dispatch`: os numeros sao do SERVIDOR (o front so mostra).
 */
export interface MultiplixEstimate {
  /** Mensagens a enviar: destinatarios aptos x blocos. */
  messages: number;
  /** Versoes DISTINTAS dos roteiros finais (ja renderizados). */
  script_versions: number;
  /** Consumo de voz: caracteres a sintetizar e renderizacoes de TTS. */
  voice: { characters: number; renderings: number };
  /** Destinatarios aptos (o primeiro fator de `messages`). */
  eligible_recipients: number;
  /** Blocos que compoem a mensagem (o segundo fator de `messages`). */
  blocks: number;
}

function estimateNumber(source: Record<string, unknown>, field: string, where: string): number {
  const value = source[field];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new MultiplixDispatchEdgeError(
      'multiplix_estimate_shape',
      `estimate: ${where} sem ${field}`,
    );
  }
  return value;
}

/**
 * Desembrulha a estimativa do envelope da edge (`{ data: <EstimateResult> }`).
 *
 * Campo ausente ou nao numerico vira erro nomeado de proposito: na tela, ZERO
 * significa "nada a enviar" — se a resposta vier incompleta, mostrar zero
 * esconderia uma estimativa que nunca chegou.
 */
export function readMultiplixEstimate(data: unknown): MultiplixEstimate {
  const payload = data && typeof data === 'object' && 'data' in (data as Record<string, unknown>)
    ? (data as Record<string, unknown>).data
    : data;
  if (!payload || typeof payload !== 'object') {
    throw new MultiplixDispatchEdgeError('multiplix_estimate_shape', 'estimate: resposta em formato inesperado');
  }
  const obj = payload as Record<string, unknown>;
  const voice = obj.voice;
  if (!voice || typeof voice !== 'object') {
    throw new MultiplixDispatchEdgeError('multiplix_estimate_shape', 'estimate: resposta sem voice');
  }
  return {
    messages: estimateNumber(obj, 'messages', 'estimate'),
    script_versions: estimateNumber(obj, 'script_versions', 'estimate'),
    voice: {
      characters: estimateNumber(voice as Record<string, unknown>, 'characters', 'estimate.voice'),
      renderings: estimateNumber(voice as Record<string, unknown>, 'renderings', 'estimate.voice'),
    },
    eligible_recipients: estimateNumber(obj, 'eligible_recipients', 'estimate'),
    blocks: estimateNumber(obj, 'blocks', 'estimate'),
  };
}

/**
 * F50: mensagens (aptos x blocos), versoes de roteiro e consumo de voz do
 * disparo. O `dispatch_id` viaja no MESMO payload do recorte de dono que
 * `dispatch.list` usa, entao a estimativa de um disparo fora do escopo do
 * usuario nao volta numero nenhum. Releitura periodica porque os aptos e os
 * blocos mudam com o disparo em andamento (o numero na tela nao pode envelhecer).
 */
export function useMultiplixEstimate(dispatchId: string | null) {
  return useQuery({
    queryKey: ['multiplix-estimate', dispatchId],
    queryFn: async () => readMultiplixEstimate(
      await invokeMultiplixDispatch('estimate', { dispatch_id: dispatchId }),
    ),
    enabled: !!dispatchId,
    refetchInterval: 10_000,
  });
}

export interface CreateMultiplixDispatchInput {
  name: string;
  messageTemplate: string;
  /** F08: o publico e por referencia — a edge re-resolve no Singu com o escopo do JWT. */
  companyIds: string[];
  contactIds?: string[];
  scheduledAt?: string | null;
  startNow: boolean;
  /** F17: confirmacao explicita quando o total passa do teto de destinatarios. */
  confirmOverLimit?: boolean;
  /**
   * F60: conexao de envio escolhida no compositor. Ausente/`null` = automatica
   * (o worker escolhe a primeira conectada, comportamento anterior).
   */
  whatsappConnectionId?: string | null;
}

/**
 * Chama o worker `multiplix-send` (`start` = retomar pausado com fila; `pause`;
 * `cancel`). Falha sai como `MultiplixSendError` com o CODIGO do corpo
 * (`safeDbErrorCode` do banco ou texto fixo da edge) — a tela traduz por
 * `multiplixActionErrorText`, nunca mostra o codigo cru.
 *
 * ATENCAO (`start`): a resposta so chega depois de um LOTE inteiro (minutos).
 * Quem retoma nao espera esta promessa: ver `confirmResumeByStatus`.
 */
export async function invokeMultiplixSend(dispatchId: string, action: 'start' | 'pause' | 'cancel') {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new MultiplixSendError('Not authenticated');
  const response = await supabase.functions.invoke('multiplix-send', {
    body: { dispatchId, action },
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (response.error) {
    const parsed = await parseEdgeError(response.error, 'Falha ao chamar multiplix-send');
    throw new MultiplixSendError(parsed.code, parsed.message, parsed.status);
  }
  // 'start' fora da janela de envio responde 200 com {ok:false, reason,
  // next_window} em vez de status de erro (nao ha transicao pra reverter),
  // entao invoke() nao rejeita sozinho -- sem isso, "Retomar" fecha o dialog
  // como sucesso mas o disparo continua pausado.
  const body = response.data as { ok?: boolean; reason?: string } | null;
  if (body?.ok === false) {
    throw new MultiplixSendError(MULTIPLIX_OUTSIDE_WINDOW, body.reason ?? 'Disparo recusado pelo motor de envio');
  }
  return response.data;
}

export interface CreateMultiplixDispatchResult {
  id: string;
  recipientCount: number;
  created: boolean;
  /**
   * So quando `startNow`: o que aconteceu com o INICIO (o `confirm`). O disparo
   * existe nos dois casos — falhar o inicio deixa o rascunho salvo, nao e erro
   * da criacao.
   */
  start?: { confirmed: true; status: MultiplixDispatch['status'] | null } | { confirmed: false; message: string };
}

/**
 * Linha devolvida por `draft.create` (a RPC `multiplix_create_draft` retorna uma
 * tabela; a edge achata para um objeto dentro do envelope `{ data }`).
 */
interface DraftCreateRow {
  dispatch_id?: string | null;
  recipient_count?: number;
  created?: boolean;
}

/**
 * Identidade do pedido de criacao: os campos que definem QUAL disparo este
 * pedido cria. `startNow`/`confirmOverLimit` ficam de fora de proposito — eles
 * dizem o que fazer DEPOIS de criar, nao qual disparo e.
 */
function dispatchRequestIdentity(input: CreateMultiplixDispatchInput): string {
  return JSON.stringify([
    input.name,
    input.messageTemplate,
    input.scheduledAt ?? null,
    input.companyIds,
    input.contactIds ?? [],
    // F60: trocar so a conexao e OUTRO disparo — sem isto a RPC idempotente
    // devolveria o rascunho anterior, com a conexao antiga.
    input.whatsappConnectionId ?? null,
  ]);
}

/**
 * Confirma o rascunho recem-criado (versao lida do servidor: um reenvio
 * idempotente pode devolver um rascunho ja existente). Nunca lanca: o rascunho
 * ja esta salvo, entao a falha do inicio volta como texto para a tela.
 *
 * F79: exportada porque a tela tambem confirma um rascunho que ja estava salvo
 * (`Salvar e iniciar agora` depois de editar pelo painel 03) — a regra de
 * `draft.get` + `confirm` com a versao revisada e uma so.
 */
export async function confirmCreatedDraft(dispatchId: string): Promise<NonNullable<CreateMultiplixDispatchResult['start']>> {
  try {
    const got = (await invokeMultiplixDispatch('draft.get', { dispatch_id: dispatchId })) as
      { data?: { dispatch_version?: unknown } | null } | null;
    const version = Number(got?.data?.dispatch_version);
    if (!Number.isInteger(version) || version < 1) {
      throw new MultiplixDispatchEdgeError('multiplix_draft_shape', 'draft.get sem dispatch_version');
    }
    const confirmed = readMultiplixConfirm(await invokeMultiplixDispatch('confirm', {
      dispatch_id: dispatchId,
      dispatch_version: version,
    }));
    return { confirmed: true, status: confirmed.status };
  } catch (startError) {
    console.error('multiplix confirm (Iniciar agora) falhou:', startError);
    return {
      confirmed: false,
      message: multiplixActionErrorText(startError, 'Não foi possível iniciar o disparo agora. Tente de novo pelo monitor.'),
    };
  }
}

export function useCreateMultiplixDispatch() {
  // A chave de idempotencia tem de sobreviver ao duplo clique E a uma falha de
  // resposta: a RPC `multiplix_create_draft` e idempotente por
  // client_request_id, nao por conteudo — duas chaves geram dois disparos.
  //
  // Antes, o `onSettled` zerava a chave tambem no ERRO. Se o servidor criava o
  // disparo e a resposta se perdia (rede/timeout/5xx depois do commit), o
  // reenvio do mesmo pedido gerava chave nova e criava um SEGUNDO disparo. Agora
  // a chave so e liberada no SUCESSO; enquanto a tentativa nao confirmar, o
  // reenvio do MESMO pedido reusa a chave e a RPC devolve o disparo ja criado
  // (created=false). Se o pedido muda (nome/mensagem/publico/agendamento), e
  // outro disparo e a chave e trocada — senao a RPC devolveria o antigo,
  // silenciosamente, como se o novo tivesse sido criado.
  const attemptRef = useRef<{ key: string; identity: string } | null>(null);
  return useMutation({
    mutationFn: async (input: CreateMultiplixDispatchInput): Promise<CreateMultiplixDispatchResult> => {
      const identity = dispatchRequestIdentity(input);
      if (!attemptRef.current || attemptRef.current.identity !== identity) {
        attemptRef.current = { key: crypto.randomUUID(), identity };
      }
      const clientRequestId = attemptRef.current.key;
      // F44 (absorve F08): a criacao vive na edge de DOMINIO das leituras
      // `multiplix-dispatch`, acao `draft.create`. Ela resolve o `profiles.id` do
      // dono a partir do JWT (o `created_by` guarda profiles.id, nao o auth.uid),
      // re-resolve o publico no Singu com o escopo do JWT e chama a RPC
      // transacional multiplix_create_draft (dispatch + destinatarios numa
      // transacao, idempotente por client_request_id). O navegador so manda a
      // REFERENCIA (company_ids/contact_ids): nunca destinatarios nem o destino.
      //
      // A resposta da edge chega no envelope `{ data: {...} }` (o mesmo envelope
      // das acoes de lista), entao o corpo e desembrulhado aqui.
      const body = await invokeMultiplixDispatch('draft.create', {
        name: input.name,
        message_template: input.messageTemplate,
        company_ids: input.companyIds,
        contact_ids: input.contactIds ?? [],
        client_request_id: clientRequestId,
        scheduled_at: input.scheduledAt ?? null,
        confirm_over_limit: input.confirmOverLimit ?? false,
        // F60: so vai quando o operador escolheu uma conexao; "Automatica" nao
        // manda a chave (a edge grava NULL e o worker escolhe, como antes).
        ...(input.whatsappConnectionId ? { whatsapp_connection_id: input.whatsappConnectionId } : {}),
      });

      const envelope = (body ?? null) as { data?: DraftCreateRow | DraftCreateRow[] | null } | null;
      const created = envelope?.data ?? null;
      const draft = (Array.isArray(created) ? created[0] : created) as DraftCreateRow | null;
      if (!draft?.dispatch_id) throw new Error('Disparo criado sem identificador');
      const dispatchId = draft.dispatch_id;

      if (input.startNow) {
        // Regra do dono (regras.md §8): iniciar e irreversivel e passa pelo
        // `confirm` (F51) — revalida (F49), congela publico/bloco e gera a fila
        // numa transacao. O caminho antigo (`multiplix-send/start` no rascunho)
        // materializava a fila no worker sem nada disso e o banco agora o recusa
        // (`multiplix_dispatch_confirm_required`, migration 20261114130000). O
        // confirm e UMA RPC (rapida): da para esperar; o envio em si e o cron
        // que leva ao worker.
        return {
          id: dispatchId,
          recipientCount: draft.recipient_count ?? 0,
          created: draft.created !== false,
          start: await confirmCreatedDraft(dispatchId),
        };
      }

      return {
        id: dispatchId,
        recipientCount: draft.recipient_count ?? 0,
        created: draft.created !== false,
      };
    },
    // Libera a chave so no SUCESSO: duas chamadas simultaneas (duplo clique)
    // compartilham a chave e viram UM disparo, e um reenvio depois de uma falha
    // de resposta reaproveita a MESMA chave (a RPC devolve o disparo ja criado
    // em vez de criar outro). Um disparo novo, ou um pedido com outro conteudo,
    // recebe chave nova.
    onSuccess: () => { attemptRef.current = null; },
  });
}

// ---------------------------------------------------------------------------
// F51 — `confirm`: a transacao que da existencia a fila do disparo.
// ---------------------------------------------------------------------------

export interface ConfirmMultiplixDispatchInput {
  dispatchId: string;
  /**
   * `dispatch_version` do disparo REVISADO (o que a tela carregou do
   * `dispatch.list`). E ela que identifica a confirmacao: a RPC grava
   * `dispatch_version + 1` e as linhas de `multiplix_delivery_items` nascem com
   * essa versao no `idempotency_key` (UNIQUE).
   */
  dispatchVersion: number;
}

/** O que o `confirm` congelou e materializou (resposta da edge). */
export interface MultiplixConfirmResult {
  dispatch_id: string;
  /** Versao NOVA (a revisada + 1) — a mesma que os itens carregam. */
  dispatch_version: number;
  status: MultiplixDispatch['status'] | null;
  scheduled_at: string | null;
  recipient_count: number | null;
  block_count: number | null;
  /** Linhas de `multiplix_delivery_items` criadas NESTA chamada (0 no clique repetido). */
  items_created: number;
  items_total: number;
  /** Destinatarios x blocos — "N contatos" != "N mensagens" (F50/F78). */
  message_count: number;
  /** false = a versao revisada JA estava confirmada (clique repetido): sucesso, nao erro. */
  created: boolean;
}

/** Desembrulha o `{ data }` do confirm (mesmo envelope das listas). */
function readMultiplixConfirm(data: unknown): MultiplixConfirmResult {
  const envelope = data && typeof data === 'object' ? data as Record<string, unknown> : null;
  const inner = envelope && 'data' in envelope ? envelope.data : data;
  if (inner && typeof inner === 'object' && 'dispatch_id' in (inner as Record<string, unknown>)) {
    return inner as MultiplixConfirmResult;
  }
  throw new MultiplixDispatchEdgeError(
    'multiplix_confirm_shape',
    'multiplix-dispatch: resposta do confirm em formato inesperado',
  );
}

/**
 * F51 — confirma o disparo pela edge `multiplix-dispatch`: revalida a
 * elegibilidade (F49), congela publico e blocos, avanca `dispatch_version` e
 * gera `multiplix_delivery_items` NA MESMA transacao (RPC
 * `multiplix_confirm_dispatch`). Nada disso pode ser feito no navegador: uma
 * falha no meio deixaria o disparo com metade da fila.
 *
 * Por que isto existe no front (MX01): o worker `multiplix-send` processa
 * `multiplix_delivery_items` e SO elas. Um disparo que vai para `sending` sem
 * passar pelo `confirm` (o caminho antigo: `multiplix-send/start` direto) fica
 * com destinatarios pendentes e fila vazia — nao envia nada e nao conclui.
 *
 * Idempotente por `(dispatch_id, dispatch_version)`: os cliques repetidos mandam
 * a MESMA versao revisada e a RPC devolve `created: false` em vez de materializar
 * de novo — 5 cliques = 1 execucao, sem erro na tela.
 */
export function useConfirmMultiplixDispatch() {
  return useMutation({
    mutationFn: async ({ dispatchId, dispatchVersion }: ConfirmMultiplixDispatchInput): Promise<MultiplixConfirmResult> => {
      const data = await invokeMultiplixDispatch('confirm', {
        dispatch_id: dispatchId,
        dispatch_version: dispatchVersion,
      });
      return readMultiplixConfirm(data);
    },
  });
}

export function useMultiplixDispatchAction() {
  return useMutation({
    mutationFn: ({ dispatchId, action }: { dispatchId: string; action: 'start' | 'pause' | 'cancel' }) =>
      invokeMultiplixSend(dispatchId, action),
  });
}

// ---------------------------------------------------------------------------
// F46/F47/F75 — PUBLICO do disparo: selecionar, salvar e aplicar.
//
// O front manda so a INTENCAO (selecao manual, publicos aplicados, filtros,
// exclusoes, "contato principal por empresa" e "selecionar todos os N") e a edge
// `multiplix-dispatch` (TL-041A) monta o conjunto no SERVIDOR:
//
//     (manual u publicos) INTERSECAO filtros - exclusoes
//
// Nada e resolvido no navegador: publico salvo viaja por REFERENCIA
// (`audience_id`) e "todos os N" por `select_all`, nunca como lista pronta. O
// retorno entrega as contagens e os avisos que a tela mostra (`eligible_count`,
// `dropped_out_of_filter`, `excluded_removed`, `signals`).
// ---------------------------------------------------------------------------

/**
 * Filtros do publico — o MESMO conjunto de campos (`roles`/`ramo`/`uf`/`search`)
 * das duas edges do Multiplix, por isso o tipo vem de `useMultiplixAudience` em
 * vez de uma copia paralela que poderia divergir.
 */
export type MultiplixAudienceFilters = MultiplixSearchFilters;

/** Conjunto de ids (`company_id`/`contact_id` do Singu) do contrato da edge. */
export interface MultiplixAudienceIdSet {
  companyIds?: string[];
  contactIds?: string[];
}

/**
 * Um publico que entra na selecao: a REFERENCIA (`audienceId`) de um publico
 * salvo, ids ja informados pelo operador, ou filtros que o SERVIDOR materializa.
 * Nos tres casos a expansao e server-side.
 */
export interface MultiplixAudiencePublic extends MultiplixAudienceIdSet {
  filters?: MultiplixAudienceFilters;
  audienceId?: string;
}

/** Intencao de selecao (payload de `audience.select`). */
export interface MultiplixAudienceSelectInput {
  manual?: MultiplixAudienceIdSet;
  publics?: MultiplixAudiencePublic[];
  filters?: MultiplixAudienceFilters;
  exclude?: MultiplixAudienceIdSet;
  /** F46: no maximo 1 destinatario por empresa. */
  primaryPerCompany?: boolean;
  /** F47: "selecionar todos os N" — exige `filters` (a edge recusa sem eles). */
  selectAll?: boolean;
}

/** Destinatario resolvido pela ponte Singu (mesma forma da edge irma). */
export type MultiplixAudienceRecipient = MultiplixResolvedRecipient;

/** Aviso do servidor (ex.: primazia do contato por empresa nao determinavel). */
export interface MultiplixAudienceSignal {
  code: string;
  company_id: string;
  candidates: number;
  detail: string;
}

/**
 * Retorno de `audience.select`/`audience.apply`.
 *
 * As contagens sao as do SERVIDOR e nunca recalculadas aqui sobre a lista
 * devolvida (que pode vir filtrada): `null` quando a resposta nao trouxe o
 * numero, para a tela nao exibir "0 excluidos" sobre um dado ausente.
 */
export interface MultiplixAudienceSelectionResult<T = MultiplixAudienceRecipient> {
  recipients: T[];
  total: number | null;
  /** Destinatarios elegiveis depois dos filtros e das exclusoes. */
  eligible_count: number | null;
  /** N do servidor ANTES de resolver (pode ser maior que `recipients.length`). */
  count: number | null;
  policy_limit: number | null;
  primary_per_company: boolean;
  select_all: boolean;
  signals: MultiplixAudienceSignal[];
  /** Quantos candidatos o filtro descartou depois do resolve. */
  dropped_out_of_filter: number | null;
  /** Quantos destinatarios as exclusoes removeram. */
  excluded_removed: number | null;
  /** Presente so no `audience.apply`: o publico salvo que foi aplicado. */
  audience_id?: string;
}

/** Payload de `audience.save` (a edge recusa chave fora deste contrato). */
export interface MultiplixAudienceSaveInput {
  name: string;
  kind: 'rule' | 'static_list';
  /** So em `rule`: os filtros da regra. */
  definition?: MultiplixAudienceFilters;
  /** So em `static_list`: os membros do publico. */
  members?: MultiplixAudienceIdSet;
}

export interface MultiplixAudienceSaveResult {
  id: string;
  name: string;
  kind: 'rule' | 'static_list';
  /** Membros gravados; `null` quando a resposta nao informou. */
  member_count: number | null;
}

/** Payload de `audience.apply` — o publico salvo entra por REFERENCIA. */
export interface MultiplixAudienceApplyInput {
  audienceId: string;
  manual?: MultiplixAudienceIdSet;
  filters?: MultiplixAudienceFilters;
  exclude?: MultiplixAudienceIdSet;
  primaryPerCompany?: boolean;
  selectAll?: boolean;
}

function toAudienceIdSet(set: MultiplixAudienceIdSet): Record<string, unknown> {
  return { company_ids: set.companyIds ?? [], contact_ids: set.contactIds ?? [] };
}

/**
 * Payload de `audience.select`: manda so o que o operador informou (a edge
 * aplica os defaults) e NAO expande nada — publico salvo sai como `audience_id`,
 * "todos os N" como `select_all`.
 */
export function buildMultiplixAudienceSelectPayload(
  input: MultiplixAudienceSelectInput = {},
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (input.manual) payload.manual = toAudienceIdSet(input.manual);
  if (input.publics?.length) {
    payload.publics = input.publics.map((pub) => ({
      ...toAudienceIdSet(pub),
      ...(pub.filters ? { filters: pub.filters } : {}),
      ...(pub.audienceId ? { audience_id: pub.audienceId } : {}),
    }));
  }
  if (input.filters) payload.filters = input.filters;
  if (input.exclude) payload.exclude = toAudienceIdSet(input.exclude);
  if (input.primaryPerCompany !== undefined) payload.primary_per_company = input.primaryPerCompany;
  if (input.selectAll !== undefined) payload.select_all = input.selectAll;
  return payload;
}

/** Payload de `audience.apply` — mesmo contrato da edge, com a referencia dentro. */
export function buildMultiplixAudienceApplyPayload(
  input: MultiplixAudienceApplyInput,
): Record<string, unknown> {
  const payload: Record<string, unknown> = { audience_id: input.audienceId };
  if (input.manual) payload.manual = toAudienceIdSet(input.manual);
  if (input.filters) payload.filters = input.filters;
  if (input.exclude) payload.exclude = toAudienceIdSet(input.exclude);
  if (input.primaryPerCompany !== undefined) payload.primary_per_company = input.primaryPerCompany;
  if (input.selectAll !== undefined) payload.select_all = input.selectAll;
  return payload;
}

/**
 * Payload de `audience.save`. `definition` e so de `rule` e `members` e so de
 * `static_list`: a edge recusa os dois juntos, entao o hook nao manda campo
 * exclusivo do outro modo.
 */
export function buildMultiplixAudienceSavePayload(
  input: MultiplixAudienceSaveInput,
): Record<string, unknown> {
  const payload: Record<string, unknown> = { name: input.name, kind: input.kind };
  if (input.definition) payload.definition = input.definition;
  if (input.members) payload.members = toAudienceIdSet(input.members);
  return payload;
}

/**
 * Desembrulha o `{ data: ... }` da edge e exige um objeto. Forma inesperada
 * falha NOMEADO (`multiplix_audience_shape`) em vez de virar tela vazia.
 */
function readMultiplixAudienceData(data: unknown): Record<string, unknown> {
  const envelope = data as Record<string, unknown> | null;
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    throw new MultiplixDispatchEdgeError(
      'multiplix_audience_shape',
      'multiplix-dispatch: resposta de publico em formato inesperado',
    );
  }
  const inner = envelope.data;
  return (inner && typeof inner === 'object' && !Array.isArray(inner))
    ? inner as Record<string, unknown>
    : envelope;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Normaliza `audience.select`/`audience.apply`. A lista de destinatarios e
 * obrigatoria; as contagens sao lidas so quando sao numero de fato.
 */
export function readMultiplixAudienceSelection<T = MultiplixAudienceRecipient>(
  data: unknown,
): MultiplixAudienceSelectionResult<T> {
  const payload = readMultiplixAudienceData(data);
  if (!Array.isArray(payload.recipients)) {
    throw new MultiplixDispatchEdgeError(
      'multiplix_audience_shape',
      'multiplix-dispatch: resposta de publico sem a lista de destinatarios',
    );
  }
  return {
    recipients: payload.recipients as T[],
    total: numberOrNull(payload.total),
    eligible_count: numberOrNull(payload.eligible_count),
    count: numberOrNull(payload.count),
    policy_limit: numberOrNull(payload.policy_limit),
    primary_per_company: payload.primary_per_company === true,
    select_all: payload.select_all === true,
    signals: Array.isArray(payload.signals) ? payload.signals as MultiplixAudienceSignal[] : [],
    dropped_out_of_filter: numberOrNull(payload.dropped_out_of_filter),
    excluded_removed: numberOrNull(payload.excluded_removed),
    ...(typeof payload.audience_id === 'string' ? { audience_id: payload.audience_id } : {}),
  };
}

/**
 * Normaliza `audience.save`. O id e obrigatorio (a tela o usa para aplicar o
 * publico depois) e o `kind` tem de ser um dos dois do contrato — qualquer outra
 * coisa falha nomeado em vez de mostrar um publico de tipo errado.
 */
export function readMultiplixAudienceSaved(data: unknown): MultiplixAudienceSaveResult {
  const payload = readMultiplixAudienceData(data);
  const kind = payload.kind === 'static_list' || payload.kind === 'rule' ? payload.kind : null;
  if (typeof payload.id !== 'string' || payload.id === '' || kind === null) {
    throw new MultiplixDispatchEdgeError(
      'multiplix_audience_shape',
      'multiplix-dispatch: audience.save nao devolveu o publico salvo (id/kind)',
    );
  }
  return {
    id: payload.id,
    name: typeof payload.name === 'string' ? payload.name : '',
    kind,
    member_count: numberOrNull(payload.member_count),
  };
}

/** F46/F47: monta o publico no servidor e devolve elegiveis + contagens + avisos. */
export async function selectMultiplixAudience(
  input: MultiplixAudienceSelectInput = {},
): Promise<MultiplixAudienceSelectionResult> {
  const data = await invokeMultiplixDispatch('audience.select', buildMultiplixAudienceSelectPayload(input));
  return readMultiplixAudienceSelection(data);
}

/** F75: grava o publico (`rule` ou `static_list`) no servidor. */
export async function saveMultiplixAudience(
  input: MultiplixAudienceSaveInput,
): Promise<MultiplixAudienceSaveResult> {
  const data = await invokeMultiplixDispatch('audience.save', buildMultiplixAudienceSavePayload(input));
  return readMultiplixAudienceSaved(data);
}

/** F75: aplica um publico salvo por referencia (`audience_id`). */
export async function applyMultiplixAudience(
  input: MultiplixAudienceApplyInput,
): Promise<MultiplixAudienceSelectionResult> {
  const data = await invokeMultiplixDispatch('audience.apply', buildMultiplixAudienceApplyPayload(input));
  return readMultiplixAudienceSelection(data);
}

export function useMultiplixAudienceSelect() {
  return useMutation({
    mutationFn: (input: MultiplixAudienceSelectInput) => selectMultiplixAudience(input),
  });
}

export function useMultiplixAudienceSave() {
  return useMutation({
    mutationFn: (input: MultiplixAudienceSaveInput) => saveMultiplixAudience(input),
  });
}

export function useMultiplixAudienceApply() {
  return useMutation({
    mutationFn: (input: MultiplixAudienceApplyInput) => applyMultiplixAudience(input),
  });
}
