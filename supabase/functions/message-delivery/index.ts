import { createClient } from 'npm:@supabase/supabase-js@2.87.1';
import {
  enforceRateLimit,
  errorResponse,
  getClientIP,
  handleCors,
  jsonResponse,
  requireAuth,
  requireEnv,
} from '../_shared/validation.ts';
import { parseOrReject } from '../_shared/contract-kit.ts';
import { MessageDeliverySchema, readJsonBody } from '../_shared/request-contracts.ts';
import { resolvePrivateBucketUrl } from '../_shared/evolution-api-proxy.ts';
import { pastaDeOutroContato } from '../_shared/endereco-anexo.ts';
import { evoFetch, extractMessageId } from '../_shared/evolution-send.ts';
import { AUTO_PAUSE_MINUTES, AUTO_PAUSE_REASON } from '../_shared/instance-pause-actions.ts';
import { isInstancePaused } from '../_shared/instance_pause.ts';
import { resolveInstanceToken, type InstanceTokenClient } from '../_shared/evolution-instance-token.ts';
import { providerErrorInfo } from '../_shared/messaging/errors.ts';
import {
  EFFECT_MESSAGE_SEND,
  enqueueEffectReconcile,
  type ReconcileClient,
} from '../_shared/effect-reconcile.ts';

const MAX_REQUEST_BYTES = 8 * 1024;
const WORKER_NAME = 'edge:message-delivery';

type Claim = {
  message_id: string;
  contact_id: string;
  agent_id: string;
  content: string;
  message_type: 'text' | 'image' | 'audio' | 'video' | 'document' | 'sticker' | 'location' | 'poll' | 'contact' | 'buttons' | 'list';
  media_url: string | null;
  caption: string | null;
  media_filename: string | null;
  media_mimetype: string | null;
  reply_external_id: string | null;
  whatsapp_instance_name: string;
  contact_phone: string;
  claim_token: string;
  /** Número desta tentativa (claim_outbound_message soma 1 a cada claim). */
  delivery_attempt_count?: number | null;
};

interface ServiceClient {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{
    data: unknown;
    error: { code?: string } | null;
  }>;
}

// ── Código de erro estável para o cliente (PD-80) ────────────────────────────
// O corpo de erro passa a carregar um `code` estável, se a falha é retentável
// (`retryable`) e se o resultado ficou AMBÍGUO (`ambiguous`: a mensagem PODE ter
// saído). O `error` é mensagem FIXA por código — nunca o corpo do provedor,
// telefone, token ou texto da mensagem.
export type DeliveryErrorCode =
  | 'invalid_number'
  | 'instance_unavailable'
  | 'provider_rejected'
  | 'provider_unavailable'
  | 'rate_limited'
  | 'in_progress'
  | 'receipt_unconfirmed'
  | 'media_invalid';

export interface DeliveryFailure {
  status: number;
  code: DeliveryErrorCode;
  /** Causa temporária: o OPERADOR pode tentar de novo (não é reenvio automático). */
  retryable: boolean;
  /** true SOMENTE quando o POST já saiu e a confirmação falhou: não reenvie cego. */
  ambiguous: boolean;
}

/** Mensagem fixa (pt-BR) por código — nunca inclui dado do provedor/pessoal. */
export const DELIVERY_ERROR_MESSAGES: Record<DeliveryErrorCode, string> = {
  invalid_number: 'Número inválido ou sem WhatsApp.',
  instance_unavailable: 'A conexão do WhatsApp está desconectada. Reconecte a instância e tente de novo.',
  provider_rejected: 'O provedor recusou o envio da mensagem.',
  provider_unavailable: 'O WhatsApp está indisponível no momento. Tente de novo em instantes.',
  rate_limited: 'Muitos envios em pouco tempo. Aguarde e tente de novo.',
  in_progress: 'O envio desta mensagem já está em andamento.',
  receipt_unconfirmed: 'A mensagem pode ter sido entregue, mas não foi possível confirmar. Confira a conversa antes de enviar de novo.',
  media_invalid: 'Não foi possível montar o envio: mídia ou conteúdo do pedido inválido.',
};

export function deliveryFailureBody(failure: DeliveryFailure): Record<string, unknown> {
  return {
    error: DELIVERY_ERROR_MESSAGES[failure.code],
    code: failure.code,
    retryable: failure.retryable,
    ambiguous: failure.ambiguous,
  };
}

/** Resposta de falha de ENTREGA (4xx/409/422/429/502) com o envelope estável. */
export function deliveryFailureResponse(failure: DeliveryFailure, req?: Request): Response {
  return jsonResponse(deliveryFailureBody(failure), failure.status, req);
}

/** Recusa definitiva do provedor para o PEDIDO (não há efeito a reconciliar). */
export const PROMPT_REJECTED_FAILURE: DeliveryFailure = {
  status: 422, code: 'provider_rejected', retryable: false, ambiguous: false,
};
/** Outro worker tem o lease: o envio está em andamento — não reenvie às cegas. */
export const IN_PROGRESS_FAILURE: DeliveryFailure = {
  status: 409, code: 'in_progress', retryable: false, ambiguous: false,
};
/** Claim vazio porque a conexão não está 'connected' (ou não há instância):
 *  causa temporária — o OPERADOR pode tentar de novo depois de reconectar. */
export const CONNECTION_DOWN_FAILURE: DeliveryFailure = {
  status: 409, code: 'instance_unavailable', retryable: true, ambiguous: false,
};
/** Claim vazio porque o telefone do contato não tem 8–15 dígitos: o pedido
 *  nunca será reivindicável sem corrigir o número. Não é retentável. */
export const INVALID_NUMBER_FAILURE: DeliveryFailure = {
  status: 422, code: 'invalid_number', retryable: false, ambiguous: false,
};
/** Linha terminal sem recibo (ex.: status 'failed' gravado por
 *  fail_outbound_message): a tentativa anterior encerrou de forma definitiva,
 *  não há lease nem recibo pendente — não está "em andamento" nem é ambíguo.
 *  Nova tentativa exige ação explícita do operador. */
export const TERMINAL_WITHOUT_RECEIPT_FAILURE: DeliveryFailure = {
  status: 422, code: 'provider_rejected', retryable: false, ambiguous: false,
};
/** Limite de envios do próprio Zapp (não é recusa do provedor). */
export const EDGE_RATE_LIMITED_FAILURE: DeliveryFailure = {
  status: 429, code: 'rate_limited', retryable: true, ambiguous: false,
};
/** POST saiu e o recibo não chegou (200 sem id, recibo não gravado, rede/timeout). */
export function unconfirmedReceiptFailure(): DeliveryFailure {
  return { status: 502, code: 'receipt_unconfirmed', retryable: false, ambiguous: true };
}
/** Falha ANTES do POST: a carga do pedido não pôde ser montada. Nada saiu. */
export function preDispatchFailure(): DeliveryFailure {
  return { status: 422, code: 'media_invalid', retryable: false, ambiguous: false };
}
/** Falha de INFRA antes do POST (ex.: assinar URL privada no storage ou ler o
 *  payload rico): nada saiu para o provedor, logo não é ambíguo e não há o
 *  que reconciliar; causa temporária — o OPERADOR pode tentar de novo. */
export function preDispatchInfraFailure(): DeliveryFailure {
  return { status: 503, code: 'provider_unavailable', retryable: true, ambiguous: false };
}
/** Marca os throws da fase pré-POST que são infra (storage/payload ilegível),
 *  não erro de conteúdo. Só carrega texto fixo — nunca dado do pedido. */
export class PreDispatchInfraError extends Error {}

/** Marcas textuais de instância/conexão fora do ar. O corpo do provedor NUNCA é
 *  devolvido; ele só decide o código estável (nada ambíguo: não houve entrega). */
const INSTANCE_DOWN_CUES: readonly string[] = [
  'connection closed', 'not connected', 'disconnected', 'instance closed',
  'instance not found', 'instance token ausente', 'desconectad', 'logged out', 'logout',
];

function providerBodyText(body: unknown): string {
  if (typeof body === 'string') return body.toLowerCase();
  if (body === null || body === undefined) return '';
  try { return JSON.stringify(body).toLowerCase(); } catch { return ''; }
}

/**
 * Traduz a recusa do provedor em código estável. O POST já saiu em TODOS os
 * ramos desta função; `ambiguous` só é true no 5xx (o provedor falhou e a
 * confirmação não veio). Nos 4xx/429 ele recusou de forma definitiva → sem
 * entrega, logo não ambíguo.
 */
export function classifyProviderFailure(status: number, body: unknown): DeliveryFailure {
  // 408 (Request Timeout) e 425 (Too Early): o provedor pode ter processado
  // a requisição antes de retornar — efeito INCERTO, reconciliar.
  if (status === 408 || status === 425) return unconfirmedReceiptFailure();

  // 5xx: falha do lado do provedor; o body não é confiável para disambiguar.
  if (status >= 500) {
    return { status: 502, code: 'provider_unavailable', retryable: false, ambiguous: true };
  }

  // Para 429 e 4xx: inspecionar body antes do early-return de 429 —
  // um 429 com cue de instância fora do ar é instance_unavailable, não rate_limited.
  const text = providerBodyText(body);
  if (INSTANCE_DOWN_CUES.some((cue) => text.includes(cue))) {
    return { status: 409, code: 'instance_unavailable', retryable: true, ambiguous: false };
  }
  const info = providerErrorInfo(status, body);
  if (info.code === 'invalid_number' || info.code === 'number_not_exists') {
    return { status: 422, code: 'invalid_number', retryable: false, ambiguous: false };
  }
  if (info.code === 'auth_failed') {
    return { status: 409, code: 'instance_unavailable', retryable: true, ambiguous: false };
  }

  if (status === 429) return EDGE_RATE_LIMITED_FAILURE;
  return PROMPT_REJECTED_FAILURE;
}

// ── Costura de dependências (injetável para teste; produção usa os defaults) ──
// O builder do PostgREST é tipado por fora; o client injetável segue o MESMO
// idioma do resto do repo (efeito-reconcile.ts usa o mesmo `any` controlado).
/* eslint-disable @typescript-eslint/no-explicit-any */
export type DeliveryDbClient = any;
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface MessageDeliveryDeps {
  requireAuth?: (req: Request) => Promise<{ userId: string } | Response>;
  enforceRateLimit?: (
    key: string,
    maxRequests: number,
    windowMs: number,
  ) => Promise<{ allowed: boolean }>;
  createClient?: (
    url: string,
    key: string,
    options: { auth?: { persistSession?: boolean }; global?: { headers?: Record<string, string> } },
  ) => DeliveryDbClient;
  requireEnv?: (name: string) => string;
  evoFetch?: typeof evoFetch;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

async function readBoundedBody(req: Request): Promise<unknown> {
  const declaredLength = Number(req.headers.get('content-length') || '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) return undefined;
  return await readJsonBody(req);
}

export function providerPayload(
  claim: Claim,
  mediaUrl: string | null,
  richPayload: Record<string, unknown> | null = null,
): { path: string; body: Record<string, unknown> } {
  const base = { number: claim.contact_phone };
  const quoted = claim.reply_external_id ? { quoted: { key: { id: claim.reply_external_id } } } : {};

  switch (claim.message_type) {
    case 'image':
    case 'video':
    case 'document':
      if (!mediaUrl) throw new Error('missing_media_url');
      return {
        path: `/message/sendMedia/${claim.whatsapp_instance_name}`,
        body: {
          ...base,
          mediatype: claim.message_type,
          media: mediaUrl,
          ...(claim.message_type === 'document'
            ? {
              fileName: claim.media_filename || claim.content,
              ...(claim.caption ? { caption: claim.caption } : {}),
            }
            : (claim.caption ? { caption: claim.caption } : {})),
          ...(claim.media_mimetype ? { mimetype: claim.media_mimetype } : {}),
          ...quoted,
        },
      };
    case 'audio':
      if (!mediaUrl) throw new Error('missing_media_url');
      return {
        path: `/message/sendWhatsAppAudio/${claim.whatsapp_instance_name}`,
        body: { ...base, audio: mediaUrl, ...quoted },
      };
    case 'sticker':
      if (!mediaUrl) throw new Error('missing_media_url');
      return {
        path: `/message/sendSticker/${claim.whatsapp_instance_name}`,
        body: { ...base, sticker: mediaUrl, ...quoted },
      };
    case 'text':
      return {
        path: `/message/sendText/${claim.whatsapp_instance_name}`,
        body: { ...base, text: claim.content, ...quoted },
      };
    case 'location': {
      let location: unknown;
      try { location = JSON.parse(claim.content); } catch { throw new Error('invalid_location_payload'); }
      const parsed = asRecord(location);
      if (!parsed) throw new Error('invalid_location_payload');
      const latitude = parsed?.latitude;
      const longitude = parsed?.longitude;
      if (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
          typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        throw new Error('invalid_location_payload');
      }
      return {
        path: `/message/sendLocation/${claim.whatsapp_instance_name}`,
        body: {
          ...base, latitude, longitude,
          ...(typeof parsed.name === 'string' ? { name: parsed.name.slice(0, 512) } : {}),
          ...(typeof parsed.address === 'string' ? { address: parsed.address.slice(0, 1024) } : {}),
          ...quoted,
        },
      };
    }
    case 'poll': {
      const name = richPayload?.name;
      const values = richPayload?.values;
      const selectableCount = richPayload?.selectableCount;
      if (typeof name !== 'string' || !Array.isArray(values) || values.length < 2 || values.length > 12 ||
          !values.every((value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 256) ||
          typeof selectableCount !== 'number' || !Number.isInteger(selectableCount) ||
          selectableCount < 1 || selectableCount > values.length) {
        throw new Error('invalid_poll_payload');
      }
      return {
        path: `/message/sendPoll/${claim.whatsapp_instance_name}`,
        body: { ...base, name, values, selectableCount, ...quoted },
      };
    }
    case 'contact': {
      const fullName = richPayload?.fullName;
      const phoneNumber = richPayload?.phoneNumber;
      if (typeof fullName !== 'string' || fullName.trim().length === 0 || fullName.length > 512 ||
          typeof phoneNumber !== 'string' || !/^\d{8,15}$/.test(phoneNumber.replace(/\D/g, ''))) {
        throw new Error('invalid_contact_card_payload');
      }
      const contact = {
        fullName,
        phoneNumber: phoneNumber.replace(/\D/g, ''),
        ...(typeof richPayload?.organization === 'string' ? { organization: richPayload.organization.slice(0, 512) } : {}),
        ...(typeof richPayload?.email === 'string' ? { email: richPayload.email.slice(0, 320) } : {}),
      };
      return {
        path: `/message/sendContact/${claim.whatsapp_instance_name}`,
        body: { ...base, contact: [contact], ...quoted },
      };
    }
    case 'buttons': {
      const body = richPayload?.body;
      const title = richPayload?.title;
      const footer = richPayload?.footer;
      const buttons = richPayload?.buttons;
      if (typeof body !== 'string' || body.trim().length < 1 || body.trim().length > 1024 ||
          (title !== undefined && (typeof title !== 'string' || title.length > 60)) ||
          (footer !== undefined && (typeof footer !== 'string' || footer.length > 60)) ||
          !Array.isArray(buttons) || buttons.length < 1 || buttons.length > 3 ||
          !buttons.every((button) => {
            const b = asRecord(button);
            if (!b) return false;
            if (typeof b.type !== 'string' || !['reply', 'url', 'call'].includes(b.type)) return false;
            if (typeof b.displayText !== 'string' || b.displayText.trim().length < 1 || b.displayText.trim().length > 20) return false;
            if (b.id !== undefined && (typeof b.id !== 'string' || b.id.length > 256)) return false;
            if (b.type === 'reply' && (typeof b.id !== 'string' || b.id.length < 1)) return false;
            if (b.type === 'url' && (typeof b.url !== 'string' || b.url.length > 2048 || !/^https?:\/\//.test(b.url))) return false;
            if (b.type === 'call' && (typeof b.phoneNumber !== 'string' || !/^\d{8,15}$/.test(b.phoneNumber.replace(/\D/g, '')))) return false;
            return true;
          })) {
        throw new Error('invalid_buttons_payload');
      }
      return {
        path: `/message/sendButtons/${claim.whatsapp_instance_name}`,
        body: {
          ...base,
          ...(typeof title === 'string' && title.length > 0 ? { title } : {}),
          description: body,
          footer: typeof footer === 'string' && footer.length > 0 ? footer : ' ',
          buttons: buttons.map((button) => {
            const b = button as Record<string, unknown>;
            return {
              type: b.type,
              displayText: b.displayText,
              ...(typeof b.id === 'string' ? { id: b.id } : {}),
              ...(typeof b.url === 'string' ? { url: b.url } : {}),
              ...(typeof b.phoneNumber === 'string' ? { phoneNumber: b.phoneNumber.replace(/\D/g, '') } : {}),
            };
          }),
          ...quoted,
        },
      };
    }
    case 'list': {
      const body = richPayload?.body;
      const title = richPayload?.title;
      const footer = richPayload?.footer;
      const buttonText = richPayload?.buttonText;
      const sections = richPayload?.sections;
      if (typeof body !== 'string' || body.trim().length < 1 || body.trim().length > 1024 ||
          (title !== undefined && (typeof title !== 'string' || title.length > 60)) ||
          (footer !== undefined && (typeof footer !== 'string' || footer.length > 60)) ||
          typeof buttonText !== 'string' || buttonText.trim().length < 1 || buttonText.trim().length > 20 ||
          !Array.isArray(sections) || sections.length < 1 || sections.length > 10 ||
          !sections.every((section) => {
            const s = asRecord(section);
            if (!s) return false;
            if (typeof s.title !== 'string' || s.title.trim().length < 1 || s.title.trim().length > 24) return false;
            if (!Array.isArray(s.rows) || s.rows.length < 1 || s.rows.length > 10) return false;
            return s.rows.every((row) => {
              const r = asRecord(row);
              if (!r) return false;
              if (typeof r.title !== 'string' || r.title.trim().length < 1 || r.title.trim().length > 24) return false;
              if (r.description !== undefined && (typeof r.description !== 'string' || r.description.length > 72)) return false;
              return typeof r.id === 'string' && r.id.length >= 1 && r.id.length <= 256;
            });
          })) {
        throw new Error('invalid_list_payload');
      }
      return {
        path: `/message/sendList/${claim.whatsapp_instance_name}`,
        body: {
          ...base,
          ...(typeof title === 'string' && title.length > 0 ? { title } : {}),
          description: body,
          footer: typeof footer === 'string' && footer.length > 0 ? footer : ' ',
          buttonText,
          sections: sections.map((section) => {
            const s = section as Record<string, unknown>;
            return {
              title: s.title,
              rows: (s.rows as Record<string, unknown>[]).map((row) => ({
                title: row.title,
                ...(typeof row.description === 'string' && row.description.length > 0 ? { description: row.description } : {}),
                rowId: row.id,
              })),
            };
          }),
          ...quoted,
        },
      };
    }
    default:
      throw new Error('unsupported_message_type');
  }
}

/**
 * E15 / TRA-002 (#18): entrega o outbound à Evolution com a credencial da
 * PRÓPRIA conexão do claim. O token sai de `get_instance_token` pelo
 * `whatsapp_instance_name` (Vault, E18/E19) — nunca da key global, que faria a
 * GO atender pela instância padrão. Sem token resolvido, `evoFetch` falha
 * fechado (400, antes de qualquer rede) em vez de emprestar a credencial da
 * padrão. `resolveInstanceToken` não lança: sem credencial segura devolve null.
 */
export async function deliverOutbound(
  service: InstanceTokenClient,
  evolutionUrl: string,
  evolutionKey: string,
  outbound: { path: string; body: Record<string, unknown> },
  instanceName: string,
  fetcher?: (url: string, options: RequestInit) => Promise<Response>,
  // Costura de teste do PD-80 (deps.evoFetch). O default é o evoFetch real, então
  // o caminho de produção e a resolução do token da instância não mudam.
  send: typeof evoFetch = evoFetch,
  // Fix #4: token pré-resolvido antes do mark_outbound_post_started — se passado,
  // pula a resolução interna (o token foi obtido antes do carimbo, portanto erros
  // de lookup não são tratados como pós-POST).
  preResolvedToken?: string,
): Promise<Response> {
  // eslint-disable-next-line local/no-secret-compare
  const instanceToken = preResolvedToken !== undefined
    ? preResolvedToken
    : await resolveInstanceToken(service, instanceName);
  return send(
    evolutionUrl,
    evolutionKey,
    outbound.path,
    outbound.body,
    fetcher,
    undefined,
    undefined,
    instanceToken ?? undefined,
  );
}

export type DeliveryAttemptOutcome = 'claimed' | 'sent' | 'failed_retryable' | 'failed_final';

/**
 * P1-1 (auditoria Conversas 2026-11-13): histórico por tentativa em
 * `message_attempts` (tabela e RPC `log_message_attempt` existiam desde
 * 20261011124430, mas nenhuma Edge gravava). Best-effort: nunca derruba o envio,
 * e só grava código estável + mensagem FIXA — nunca corpo do provedor, telefone
 * ou texto da mensagem.
 */
export async function recordDeliveryAttempt(
  service: ServiceClient,
  claim: Pick<Claim, 'message_id' | 'delivery_attempt_count'>,
  outcome: DeliveryAttemptOutcome,
  info: { code?: DeliveryErrorCode; providerStatus?: number; startedAt?: number } = {},
): Promise<void> {
  const attemptNo = Math.max(1, Math.trunc(Number(claim.delivery_attempt_count) || 1));
  try {
    const { error } = await service.rpc('log_message_attempt', {
      p_message_id: claim.message_id,
      p_attempt_no: attemptNo,
      p_outcome: outcome,
      p_error_code: info.code ?? null,
      p_error_message: info.code ? DELIVERY_ERROR_MESSAGES[info.code] : null,
      p_provider_status: info.providerStatus ?? null,
      p_provider_response: null,
      p_duration_ms: info.startedAt === undefined ? null : Math.max(0, Math.round(Date.now() - info.startedAt)),
    });
    if (error) console.error(JSON.stringify({ event: 'message_delivery_attempt_log_error', code: error.code }));
  } catch {
    console.error(JSON.stringify({ event: 'message_delivery_attempt_log_error', code: 'exception' }));
  }
}

async function failClaim(
  service: ServiceClient,
  claim: Claim,
): Promise<void> {
  const { error } = await service.rpc('fail_outbound_message', {
    p_message_id: claim.message_id,
    p_claim_token: claim.claim_token,
    // A response ambiguity can duplicate a WhatsApp message. Never retry it
    // automatically; an operator can make an explicit retry with a new action.
    p_retryable: false,
  });
  if (error) console.error(JSON.stringify({ event: 'message_delivery_fail_transition', code: error.code }));
}

/**
 * Claim vazio: descobre a CAUSA lendo contato + conexão (os mesmos critérios
 * da claim_outbound_message: conexão 'connected' com instance_id e telefone
 * de 8–15 dígitos) e devolve o código estável correspondente. Ordem:
 * conexão → número → lease vivo (sending) → linha terminal sem recibo.
 * Nunca loga nem devolve o telefone.
 */
async function classifyUnclaimedCause(
  service: DeliveryDbClient,
  existing: {
    status?: string | null; contact_id?: string | null;
    whatsapp_connection_id?: string | null;
    delivery_post_started_at?: string | null;
    delivery_claim_expires_at?: string | null;
  },
  now: number = Date.now(),
): Promise<DeliveryFailure> {
  // Mensagem sem contato (envio para GRUPO, `whatsapp_group_id`; 20261011155946):
  // o destino é o JID do grupo, não um telefone de `contacts`. Esta leitura de
  // causa só entende contato + conexão, então NÃO classifica às cegas (diria
  // "número inválido"/"conexão fora" para um grupo). Mantém o comportamento
  // anterior: 'sending' = em andamento (409); estado final sem recibo = terminal.
  // Também não seleciona `whatsapp_group_id`: a coluna só existe depois do apply
  // dessa migration, e a função não pode depender dela.
  // PD-79: POST já iniciado = resultado ambíguo, independente do estado da conexão.
  // Verificar ANTES de qualquer lookup de contato/conexão: uma conexão que cai
  // após o POST sair não torna o resultado "não ambíguo".
  // Exceção: lease AINDA VIVO = o envio que carimbou continua em voo (ex.: duplo
  // clique durante o POST) → "em andamento" (409), não "pode ter sido entregue".
  if (existing.delivery_post_started_at && existing.status === 'sending') {
    const leaseExpiresAt = existing.delivery_claim_expires_at
      ? Date.parse(existing.delivery_claim_expires_at) : Number.NaN;
    if (Number.isFinite(leaseExpiresAt) && leaseExpiresAt > now) return IN_PROGRESS_FAILURE;
    return unconfirmedReceiptFailure();
  }
  if (!existing.contact_id) {
    return existing.status === 'sending' ? IN_PROGRESS_FAILURE : TERMINAL_WITHOUT_RECEIPT_FAILURE;
  }
  let contact: { phone?: unknown; whatsapp_connection_id?: unknown } | null = null;
  let causeLookupFailed = false;
  if (existing.contact_id) {
    const { data, error } = await service.from('contacts')
      .select('phone, whatsapp_connection_id')
      .eq('id', existing.contact_id)
      .maybeSingle();
    if (error) {
      console.error(JSON.stringify({ event: 'message_delivery_cause_contact_error', code: error.code }));
      causeLookupFailed = true;
    } else {
      const row = (data ?? null) as { phone?: unknown; whatsapp_connection_id?: unknown } | null;
      contact = row;
    }
  }
  const connectionId = (existing.whatsapp_connection_id ??
    (typeof contact?.whatsapp_connection_id === 'string' ? contact.whatsapp_connection_id : null)) as string | null;
  let connection: { status?: unknown; instance_id?: unknown } | null = null;
  if (connectionId) {
    const { data, error } = await service.from('whatsapp_connections')
      .select('status, instance_id')
      .eq('id', connectionId)
      .maybeSingle();
    if (error) {
      console.error(JSON.stringify({ event: 'message_delivery_cause_connection_error', code: error.code }));
      causeLookupFailed = true;
    } else {
      const row = (data ?? null) as { status?: unknown; instance_id?: unknown } | null;
      connection = row;
    }
  }
  // Leitura de causa falhou (transitório): sem classificar às cegas — nada
  // saiu, não ambíguo, o OPERADOR pode tentar de novo. Sem reconciliação.
  if (causeLookupFailed) {
    return preDispatchInfraFailure();
  }
  if (!connection || connection.status !== 'connected' || !connection.instance_id) {
    return CONNECTION_DOWN_FAILURE;
  }
  const digits = typeof contact?.phone === 'string' ? contact.phone.replace(/\D/g, '') : '';
  if (!/^[0-9]{8,15}$/.test(digits)) {
    return INVALID_NUMBER_FAILURE;
  }
  if (existing.status === 'sending') {
    return IN_PROGRESS_FAILURE;
  }
  return TERMINAL_WITHOUT_RECEIPT_FAILURE;
}

/**
 * IA-047: enfileira a RECONCILIAÇÃO (somente-leitura, idempotente, SEM reenvio)
 * de uma entrega cujo resultado ficou incerto. A chave estável
 * `reconcile:message.send:<message_id>` colide no UNIQUE de `ai_jobs`, então
 * repetir devolve o MESMO job. Best-effort: a linha já está terminal/quarentena,
 * então uma falha aqui só é logada e a linha segue visível para ação humana.
 */
async function enqueueDeliveryReconciliation(
  service: ReconcileClient,
  claim: Claim,
  externalId: string | null,
): Promise<void> {
  try {
    await enqueueEffectReconcile({
      supabase: service,
      effect: EFFECT_MESSAGE_SEND,
      sourceTable: 'messages',
      sourceId: claim.message_id,
      externalId,
    });
  } catch (error) {
    console.error(JSON.stringify({
      event: 'message_delivery_reconcile_enqueue_error',
      code: error instanceof Error ? error.message : 'unknown',
    }));
  }
}

export async function handleMessageDeliveryRequest(
  req: Request,
  deps: MessageDeliveryDeps = {},
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;
  if (req.method !== 'POST') return errorResponse('Method not allowed', 405, req);

  const authFn = deps.requireAuth ?? requireAuth;
  const rateLimitFn = deps.enforceRateLimit ?? enforceRateLimit;
  const readEnv = deps.requireEnv ?? requireEnv;
  const fetchProvider = deps.evoFetch ?? evoFetch;
  const makeClient = deps.createClient
    ?? ((url: string, key: string, options: { auth?: { persistSession?: boolean }; global?: { headers?: Record<string, string> } }) =>
      createClient(url, key, options as never) as DeliveryDbClient);

  const auth = await authFn(req);
  if (auth instanceof Response) return auth;
  const rate = await rateLimitFn(`message-delivery:${auth.userId}:${getClientIP(req)}`, 60, 60_000);
  if (!rate.allowed) return deliveryFailureResponse(EDGE_RATE_LIMITED_FAILURE, req);

  const parsed = parseOrReject(req, await readBoundedBody(req), MessageDeliverySchema);
  if (parsed.ok === false) return parsed.response;
  const { messageId } = parsed.data;

  let supabaseUrl: string;
  let serviceRoleKey: string;
  let anonKey: string;
  let evolutionUrl: string;
  let evolutionKey: string;
  try {
    supabaseUrl = readEnv('SUPABASE_URL');
    serviceRoleKey = readEnv('SUPABASE_SERVICE_ROLE_KEY');
    anonKey = readEnv('SUPABASE_ANON_KEY');
    evolutionUrl = readEnv('EVOLUTION_API_URL').replace(/\/+$/, '');
    evolutionKey = readEnv('EVOLUTION_API_KEY');
  } catch {
    return errorResponse('Message delivery is not configured', 503, req);
  }

  const service = makeClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
  const caller = makeClient(supabaseUrl, anonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: req.headers.get('authorization') || req.headers.get('Authorization') || '' } },
  });
  const { data: profile, error: profileError } = await service
    .from('profiles')
    .select('id, is_active')
    .eq('user_id', auth.userId)
    .maybeSingle();
  if (profileError || !profile?.id || profile.is_active !== true) {
    return errorResponse('Forbidden', 403, req);
  }

  const { data: claimedRows, error: claimError } = await service.rpc('claim_outbound_message', {
    p_message_id: messageId,
    p_agent_id: profile.id,
    p_worker: WORKER_NAME,
    p_lease_seconds: 90,
  });
  if (claimError) {
    console.error(JSON.stringify({ event: 'message_delivery_claim_error', code: claimError.code }));
    return errorResponse('Unable to claim message delivery', 502, req);
  }

  const claim = (claimedRows?.[0] ?? null) as Claim | null;
  if (!claim) {
    const { data: existing, error: existingError } = await service
      .from('messages')
      .select('agent_id, sender, status, external_id, contact_id, whatsapp_connection_id, delivery_claim_expires_at, delivery_post_started_at')
      .eq('id', messageId)
      .maybeSingle();
    if (existingError || !existing || existing.agent_id !== profile.id || existing.sender !== 'agent') {
      return errorResponse('Message not found', 404, req);
    }
    if (existing.external_id && ['sent', 'delivered', 'read'].includes(existing.status || '')) {
      return jsonResponse({ messageId, status: existing.status, externalId: existing.external_id, idempotent: true }, 200, req);
    }
    // Claim vazio: a causa decide o código — conexão fora do ar, número
    // inválido, lease vivo em outro worker ou linha terminal sem recibo.
    // PD-79: "POST iniciado + lease vencido" vira receipt_unconfirmed (ambíguo);
    // a linha fica em 'sending' até o operador resolvê-la explicitamente
    // (resolve_unconfirmed_message). Não reenviamos.
    return deliveryFailureResponse(await classifyUnclaimedCause(service, existing), req);
  }

  const attemptStartedAt = Date.now();
  await recordDeliveryAttempt(service, claim, 'claimed');

  // IA-047: rastreia se o POST ao provedor já saiu. Se saiu e o resultado ficou
  // ambíguo, enfileira a RECONCILIAÇÃO (somente-leitura, sem reenvio).
  let providerPostAttempted = false;
  let externalId: string | null = null;
  try {
    if (claim.media_url) {
      // Formato exato e pasta do contato, como na gravação (20261227061000). Fora disso é conteúdo, não infra.
      const pasta = pastaDeOutroContato(claim.media_url, claim.contact_id);
      if (pasta) {
        const { data: atende, error: visibilidadeError } = await caller.rpc('is_contact_visible_to_user', {
          _contact_id: pasta, _user_id: auth.userId,
        });
        if (visibilidadeError) throw new PreDispatchInfraError('media_scope_read_failed');
        if (atende !== true) throw new Error('media_url_out_of_contact_scope');
      }
    }
    let mediaUrl: string | null = null;
    try {
      mediaUrl = claim.media_url
        ? await resolvePrivateBucketUrl(caller, claim.media_url, undefined, supabaseUrl)
        : null;
    } catch {
      // Assinar a URL privada falhou (storage): infra, não conteúdo.
      throw new PreDispatchInfraError('media_resolve_failed');
    }
    let richPayload: Record<string, unknown> | null = null;
    if (claim.message_type === 'poll' || claim.message_type === 'contact'
        || claim.message_type === 'buttons' || claim.message_type === 'list') {
      const { data: messageMetadata, error: metadataError } = await service
        .from('messages')
        .select('media_meta')
        .eq('id', claim.message_id)
        .maybeSingle();
      // Leitura do payload rico falhou: infra (nada saiu para o provedor).
      if (metadataError) throw new PreDispatchInfraError('rich_payload_read_failed');
      const meta = asRecord(messageMetadata?.media_meta);
      richPayload = asRecord(meta?.outbound_delivery_payload);
      // Linha legível mas sem payload: conteúdo, não infra.
      if (!richPayload) throw new Error('missing_rich_delivery_payload');
    }
    const outbound = providerPayload(claim, mediaUrl, richPayload);
    // C121: instância pausada não envia. A checagem vem ANTES do carimbo durável e do
    // POST: nada foi ao provedor (sem efeito incerto, sem reconciliação), então encerra
    // como falha visível. Leitura da RPC é fail-open (ver _shared/instance_pause.ts): a
    // pausa é proteção operacional, não pré-requisito de entrega.
    if (await isInstancePaused(service, claim.whatsapp_instance_name,
      (code) => console.error(JSON.stringify({ event: 'message_delivery_pause_check_error', code })))) {
      await failClaim(service, claim);
      console.error(JSON.stringify({ event: 'message_delivery_instance_paused' }));
      return errorResponse('Instance is paused; resend after it is resumed', 409, req);
    }
    // Fix #4: resolver o token da instância ANTES do carimbo — se o lookup falhar,
    // nada foi enviado ainda (erro pré-dispatch sem ambiguidade).
    const instanceToken = await resolveInstanceToken(service, claim.whatsapp_instance_name) ?? undefined;
    // PD-79: carimbo durável antes do POST — fencing contra reenvio após lease vencido.
    // Falha aqui = infra pré-dispatch: nada saiu, sem ambiguidade.
    let markError: { code?: string } | null;
    try {
      ({ error: markError } = await service.rpc('mark_outbound_post_started', {
        p_message_id: claim.message_id,
        p_claim_token: claim.claim_token,
      }));
    } catch {
      // Exceção (rede/cliente) no carimbo também é infra pré-dispatch: nada saiu.
      throw new PreDispatchInfraError('mark_outbound_post_started_failed');
    }
    if (markError) {
      // Pré-DDL: a Edge é publicada automaticamente no push da main, mas a migration
      // 20261111160000 só roda pelo db-migrate (manual, com aprovação). Enquanto a RPC
      // não existe no schema cache, o PostgREST devolve PGRST202 e o envio segue o
      // fluxo anterior ao PD-79 — sem carimbo — em vez de derrubar todo envio.
      // SÓ PGRST202: um 42883 viria de DENTRO de uma função existente (defeito real)
      // e continua sendo infra pré-dispatch como qualquer outro erro: nada saiu.
      if (markError.code === 'PGRST202') {
        console.error(JSON.stringify({
          event: 'message_delivery_post_stamp_unavailable',
          level: 'alert',
          code: markError.code,
          detail: 'fencing PD-79 desligado: mark_outbound_post_started ausente no schema cache',
        }));
      } else {
        throw new PreDispatchInfraError('mark_outbound_post_started_failed');
      }
    }
    providerPostAttempted = true;
    const providerResponse = await deliverOutbound(
      service, evolutionUrl, evolutionKey, outbound, claim.whatsapp_instance_name,
      undefined, fetchProvider, instanceToken,
    );
    const raw = await providerResponse.text();
    let providerData: unknown = null;
    try { providerData = raw ? JSON.parse(raw) : null; } catch { /* provider response is invalid */ }

    if (!providerResponse.ok) {
      const failure = classifyProviderFailure(providerResponse.status, providerData ?? raw);
      // C121/IP1: 429 aqui tambem pausa a instancia por 30 min. Este e o caminho
      // real de entrega da inbox (deliverOutbound chama o adaptador direto, sem
      // passar pelo proxy da evolution-api), entao sem isto a protecao nao valia no
      // fluxo principal de atendimento. Falha ao registrar nao altera a resposta.
      if (providerResponse.status === 429 && claim.whatsapp_instance_name) {
        const { error: autoPauseError } = await service.rpc('auto_pause_instance', {
          p_instance: claim.whatsapp_instance_name,
          p_minutes: AUTO_PAUSE_MINUTES,
          p_reason: AUTO_PAUSE_REASON,
        });
        if (autoPauseError) {
          console.warn(JSON.stringify({ event: 'auto_pause_instance_failed', code: autoPauseError.code }));
        }
      }
      if (failure.ambiguous) {
        // POST efeito incerto (408/425/5xx): o provedor pode ter processado — reconciliar.
        await enqueueDeliveryReconciliation(service, claim, null);
      } else {
        // Rejeição definitiva (4xx): o provedor não processou o envio — marcar failed.
        await failClaim(service, claim);
      }
      await recordDeliveryAttempt(service, claim, failure.ambiguous ? 'failed_retryable' : 'failed_final', {
        code: failure.code, providerStatus: providerResponse.status, startedAt: attemptStartedAt,
      });
      console.error(JSON.stringify({ event: 'message_delivery_provider_error', status: providerResponse.status, code: failure.code }));
      return deliveryFailureResponse(failure, req);
    }

    externalId = extractMessageId(providerData) ?? null;
    if (!externalId || externalId.length > 512) {
      // C110: sem chamar failClaim — POST saiu, resultado ambíguo.
      // 200 sem id: ambíguo (pode ter enviado). Efeito INCERTO.
      await enqueueDeliveryReconciliation(service, claim, null);
      await recordDeliveryAttempt(service, claim, 'failed_retryable', {
        code: 'receipt_unconfirmed', providerStatus: providerResponse.status, startedAt: attemptStartedAt,
      });
      console.error(JSON.stringify({ event: 'message_delivery_missing_provider_id' }));
      return deliveryFailureResponse(unconfirmedReceiptFailure(), req);
    }

    const { data: completed, error: completeError } = await service.rpc('complete_outbound_message', {
      p_message_id: claim.message_id,
      p_claim_token: claim.claim_token,
      p_external_id: externalId,
      p_delivery_status: 'sent',
    });
    if (completeError || !completed?.id) {
      // C110: não chamar failClaim — POST iniciado, externalId existe.
      // IA-047: temos o id do provedor — o varredor confirma por ele, SOMENTE-LEITURA.
      await enqueueDeliveryReconciliation(service, claim, externalId);
      await recordDeliveryAttempt(service, claim, 'failed_retryable', {
        code: 'receipt_unconfirmed', providerStatus: providerResponse.status, startedAt: attemptStartedAt,
      });
      console.error(JSON.stringify({ event: 'message_delivery_complete_error', code: completeError?.code }));
      return deliveryFailureResponse(unconfirmedReceiptFailure(), req);
    }

    // O SLA de 1ª resposta é registrado pelo trigger trg_messages_sla_first_response,
    // disparado dentro de complete_outbound_message() quando a mensagem vira 'sent'
    // (20260903225000 + 20261006211248). A RPC mark_first_response aqui era
    // redundante e falhava sempre com 42501: ela exige auth.uid() e este caminho roda
    // com service_role. Nada a fazer depois do recibo.
    await recordDeliveryAttempt(service, claim, 'sent', {
      providerStatus: providerResponse.status, startedAt: attemptStartedAt,
    });
    return jsonResponse({ messageId: completed.id, status: completed.status, externalId, idempotent: false }, 200, req);
  } catch (error) {
    // C110: só chama failClaim antes do POST — se o POST foi iniciado, a mensagem
    // fica no estado atual (delivery_post_started_at setado) para reconciliação.
    if (!providerPostAttempted) await failClaim(service, claim);
    // IA-047: exceção depois do POST (rede/timeout/corpo): efeito INCERTO.
    // Enfileira a reconciliação com o id se já o tínhamos; nunca reenvia.
    // Antes do POST há dois casos: infra (storage/payload ilegível — nada
    // saiu, não ambíguo, sem reconciliar, OPERADOR pode tentar de novo) e
    // conteúdo (payload/mídia inválidos — nada saiu → não ambíguo).
    const failure = providerPostAttempted
      ? unconfirmedReceiptFailure()
      : error instanceof PreDispatchInfraError ? preDispatchInfraFailure() : preDispatchFailure();
    if (providerPostAttempted) {
      await enqueueDeliveryReconciliation(service, claim, externalId);
    }
    await recordDeliveryAttempt(service, claim, providerPostAttempted ? 'failed_retryable' : 'failed_final', {
      code: failure.code, startedAt: attemptStartedAt,
    });
    console.error(JSON.stringify({ event: 'message_delivery_exception', code: error instanceof Error ? error.message : 'unknown' }));
    return deliveryFailureResponse(failure, req);
  }
}

if (import.meta.main) Deno.serve((req) => handleMessageDeliveryRequest(req));
