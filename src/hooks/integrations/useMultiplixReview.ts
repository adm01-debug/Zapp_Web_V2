/**
 * F79 — REVISÃO da tela do Multiplix: prévia, validação e aptidão REAIS.
 *
 * A região 03 do `MultiplixView` mostrava só uma prévia local (`{{empresa}}`
 * trocado no navegador) e nenhuma palavra sobre quem recebe. As três ações que
 * respondem isso já existiam na edge `multiplix-dispatch` desde o Bloco E
 * (F48 `preview`, F48 `validate`, F49 `eligibility.summary`) e nenhuma era
 * chamada pelo front — este módulo é o único ponto que as consome.
 *
 * Regra herdada do F48: a prévia sai da MESMA função do worker (`personalize`
 * do kernel) com os MESMOS insumos por destinatário, então `preview` é o que
 * sai, não uma aproximação. Nada aqui inventa valor: campo sem dado aparece
 * como ausente no `validate`.
 */
import { invokeMultiplixDispatch } from './useMultiplixDispatches';

/** Um bloco já resolvido para o destinatário (contrato `ResolvedBlock`). */
export interface MultiplixPreviewBlock {
  block_id: string;
  block_order: number | null;
  block_type: 'text' | 'voice_ai' | 'audio_recorded' | 'file' | string;
  personalization_mode: string | null;
  content_version: number | null;
  /** Texto final do bloco (ou o roteiro final, no bloco de voz). */
  text: string;
  asset: { asset_id?: string | null; url?: string | null } | null;
}

export interface MultiplixPreview {
  dispatchId: string;
  recipientId: string;
  recipient: { id: string; companyName: string | null; destinoE164: string | null };
  timezone: string;
  blocks: MultiplixPreviewBlock[];
  /** Blocos de texto concatenados — "o que sai" numa string. */
  text: string;
}

export interface MultiplixValidateIssue {
  code: string;
  blockId: string;
  placeholder: string | null;
  message: string;
}

export interface MultiplixValidate {
  ok: boolean;
  dispatchId: string;
  sampleRecipientId: string | null;
  errors: MultiplixValidateIssue[];
  warnings: MultiplixValidateIssue[];
  summary: {
    substituicaoAprovada: number;
    exclusao: number;
    unknownPlaceholder: number;
    sameAudioPlaceholder: number;
    missingField: number;
  };
}

/** Baldes do F49. Somam `total` por invariante do servidor. */
export interface MultiplixEligibilityRow {
  recipientId: string;
  companyId: string | null;
  companyName: string | null;
  destinoE164: string | null;
  bucket: 'eligible' | 'no_destination' | 'suppressed' | 'out_of_scope' | 'company_without_person' | string;
  classification: string;
  eligibilityReason: string | null;
  inclusionReason: string;
}

export interface MultiplixEligibilitySummary {
  total: number;
  eligible: number;
  noDestination: number;
  suppressed: number;
  outOfScope: number;
  companyWithoutPerson: number;
  /** Frase legível da consulta ("clientes ativos em SP e RJ"). */
  queryPhrase: string;
  transient: { mediaPending: number; connectionUnavailable: number; requiresTemplate: number };
  rows: MultiplixEligibilityRow[];
}

/** Desembrulha o `{ data }` da edge — mesma forma em todas as ações. */
function unwrapData(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== 'object') return null;
  const envelope = body as Record<string, unknown>;
  const inner = 'data' in envelope ? envelope.data : body;
  return inner && typeof inner === 'object' && !Array.isArray(inner)
    ? (inner as Record<string, unknown>)
    : null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

const BLOCK_TYPES = new Set(['text', 'voice_ai', 'audio_recorded', 'file']);

function readPreview(body: unknown): MultiplixPreview {
  const data = unwrapData(body);
  if (!data || !str(data.dispatch_id) || !str(data.recipient_id)) {
    throw new Error('multiplix-dispatch: resposta do preview em formato inesperado');
  }
  const recipient = asRecord(data.recipient) ?? {};
  const blocks = Array.isArray(data.blocks) ? data.blocks : [];
  return {
    dispatchId: str(data.dispatch_id) as string,
    recipientId: str(data.recipient_id) as string,
    recipient: {
      id: str(recipient.id) ?? str(data.recipient_id) as string,
      companyName: str(recipient.company_name),
      destinoE164: str(recipient.destino_e164),
    },
    timezone: str(data.timezone) ?? 'America/Sao_Paulo',
    blocks: blocks.map((raw): MultiplixPreviewBlock => {
      const block = asRecord(raw) ?? {};
      const type = str(block.block_type);
      return {
        block_id: str(block.block_id) ?? '',
        block_order: typeof block.block_order === 'number' ? block.block_order : null,
        block_type: type && BLOCK_TYPES.has(type) ? type : 'text',
        personalization_mode: str(block.personalization_mode),
        content_version: typeof block.content_version === 'number' ? block.content_version : null,
        text: typeof block.text === 'string' ? block.text : '',
        asset: asRecord(block.asset),
      };
    }),
    text: typeof data.text === 'string' ? data.text : '',
  };
}

function readIssues(value: unknown): MultiplixValidateIssue[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): MultiplixValidateIssue[] => {
    const issue = asRecord(raw);
    if (!issue) return [];
    return [{
      code: str(issue.code) ?? 'multiplix_validate_invalid',
      blockId: str(issue.block_id) ?? '',
      placeholder: str(issue.placeholder),
      message: str(issue.message) ?? 'Aviso de revisão',
    }];
  });
}

function readValidate(body: unknown): MultiplixValidate {
  const data = unwrapData(body);
  if (!data || !str(data.dispatch_id)) {
    throw new Error('multiplix-dispatch: resposta do validate em formato inesperado');
  }
  const summary = asRecord(data.summary) ?? {};
  return {
    ok: data.ok === true,
    dispatchId: str(data.dispatch_id) as string,
    sampleRecipientId: str(data.sample_recipient_id),
    errors: readIssues(data.errors),
    warnings: readIssues(data.warnings),
    summary: {
      substituicaoAprovada: num(summary.substituicao_aprovada),
      exclusao: num(summary.exclusao),
      unknownPlaceholder: num(summary.unknown_placeholder),
      sameAudioPlaceholder: num(summary.same_audio_placeholder),
      missingField: num(summary.missing_field),
    },
  };
}

function readSummary(body: unknown): MultiplixEligibilitySummary {
  const data = unwrapData(body);
  if (!data || typeof data.total !== 'number') {
    throw new Error('multiplix-dispatch: resposta do eligibility.summary em formato inesperado');
  }
  const transient = asRecord(data.transient) ?? {};
  const rows = Array.isArray(data.rows) ? data.rows : [];
  return {
    total: num(data.total),
    eligible: num(data.eligible),
    noDestination: num(data.no_destination),
    suppressed: num(data.suppressed),
    outOfScope: num(data.out_of_scope),
    companyWithoutPerson: num(data.company_without_person),
    queryPhrase: str(data.query_phrase) ?? '',
    transient: {
      mediaPending: num(transient.media_pending),
      connectionUnavailable: num(transient.connection_unavailable),
      requiresTemplate: num(transient.requires_template),
    },
    rows: rows.flatMap((raw): MultiplixEligibilityRow[] => {
      const row = asRecord(raw);
      const recipientId = row ? str(row.recipient_id) : null;
      if (!row || !recipientId) return [];
      return [{
        recipientId,
        companyId: str(row.company_id),
        companyName: str(row.company_name),
        destinoE164: str(row.destino_e164),
        bucket: str(row.bucket) ?? 'out_of_scope',
        classification: str(row.class) ?? 'eligible',
        eligibilityReason: str(row.eligibility_reason),
        inclusionReason: str(row.inclusion_reason) ?? '',
      }];
    }),
  };
}

/** `preview`: texto e ativo reais de UM destinatário. */
export async function fetchMultiplixPreview(
  dispatchId: string,
  recipientId: string,
): Promise<MultiplixPreview> {
  return readPreview(await invokeMultiplixDispatch('preview', {
    dispatch_id: dispatchId,
    recipient_id: recipientId,
  }));
}

/** `validate`: placeholders, campos ausentes e avisos do rascunho. */
export async function fetchMultiplixValidate(
  dispatchId: string,
  recipientId?: string | null,
): Promise<MultiplixValidate> {
  return readValidate(await invokeMultiplixDispatch('validate', {
    dispatch_id: dispatchId,
    ...(recipientId ? { recipient_id: recipientId } : {}),
  }));
}

/** `eligibility.summary`: quem recebe, quem não e por quê (baldes do F49). */
export async function fetchMultiplixEligibilitySummary(
  dispatchId: string,
): Promise<MultiplixEligibilitySummary> {
  return readSummary(await invokeMultiplixDispatch('eligibility.summary', { dispatch_id: dispatchId }));
}

/**
 * Atualiza o ESPELHO do rascunho (`name`/`message_template`/conexão).
 * O envio lê `multiplix_blocks`; o espelho existe para a lista e para quem lê a
 * coluna não ver o texto da criação para sempre.
 */
export async function updateMultiplixDraft(
  dispatchId: string,
  patch: { name?: string; messageTemplate?: string; whatsappConnectionId?: string | null },
): Promise<void> {
  const payload: Record<string, unknown> = { dispatch_id: dispatchId };
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.messageTemplate !== undefined) payload.message_template = patch.messageTemplate;
  if (patch.whatsappConnectionId !== undefined) payload.whatsapp_connection_id = patch.whatsappConnectionId;
  await invokeMultiplixDispatch('draft.update', payload);
}

/**
 * Garante o bloco de texto do rascunho com o texto atual.
 *
 * `blockId` presente = atualiza aquele bloco (mesmo id devolvido pela prévia);
 * ausente = cria o primeiro bloco (`block_type: 'text'`). Sem isto o operador
 * editaria a tela e o disparo sairia com o texto antigo — o envio materializa de
 * `multiplix_blocks`, nunca do campo de texto da tabela.
 */
export async function upsertMultiplixTextBlock(input: {
  dispatchId: string;
  text: string;
  blockId?: string | null;
}): Promise<string> {
  const body = await invokeMultiplixDispatch('blocks.upsert', {
    dispatch_id: input.dispatchId,
    content: { text: input.text },
    ...(input.blockId ? { block_id: input.blockId } : { block_type: 'text' }),
  });
  const block = unwrapData(body);
  const id = block ? str(block.id) : null;
  const resolved = id ?? input.blockId ?? null;
  if (!resolved) throw new Error('blocks.upsert não devolveu o identificador do bloco');
  return resolved;
}
