/**
 * Schemas de requisição das Edge Functions que validavam o corpo à mão e
 * respondiam 400 em formatos diferentes. A resposta de recusa é sempre o
 * envelope 422 canônico (ver docs/contracts.md).
 *
 * Todo `*Schema` exportado daqui precisa de caso em
 * tests/contracts/request-contracts.contract.test.ts — o teste cobra.
 */
import { z, validationErrorResponse } from './schemas.ts';

/** Recusa UM campo que o schema não expressa (FormData, query string, regra por ação). */
export function rejectField(req: Request, path: string, message: string, code = 'custom'): Response {
  return validationErrorResponse([{ path, message, code }], req);
}

/** Corpo JSON ou `undefined`: JSON malformado vira recusa de validação, nunca 500. */
export async function readJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

const texto = (max: number) => z.string().trim().min(1).max(max);

export const AiKbIngestSchema = z.object({
  fileId: z.string().uuid('fileId invalido'),
});

export const AssistantGatewaySchema = z.object({
  query: z.string({ required_error: "Informe o pedido em 'query'." }).trim().min(1, "Informe o pedido em 'query'."),
}).passthrough();

export const AutomationSuggestReplySchema = z.object({
  contact_id: z.string().uuid('contact_id ausente ou inválido.'),
});

export const ClienteRespondeuDestinoSchema = z.object({
  sistema: z.string().trim().regex(
    /^[a-z][a-z0-9_-]{1,40}$/,
    'sistema deve casar ^[a-z][a-z0-9_-]{1,40}$ (minimo 2 caracteres).',
  ),
  url: z.string().trim().regex(/^https:\/\//, 'url deve comecar com https://.'),
  segredo: z.string().min(32, 'segredo deve ter ao menos 32 caracteres.'),
});

export const CopilotLiveTickSchema = z.object({
  conversation_id: z.string().min(1, 'conversation_id is required'),
}).passthrough();

/** Formato legado `{ "csp-report": {...} }` ou Reporting API (`[{ type, body }]`). */
export const CspReportSchema = z.union([
  z.object({ 'csp-report': z.record(z.unknown()) }).passthrough(),
  z.array(z.unknown()).min(1),
]);

export const FetchLinkPreviewSchema = z.object({
  url: z.string().min(1, 'Missing "url" string in body'),
}).passthrough();

export const GetCallRecordingSchema = z.object({
  callId: z.string({ invalid_type_error: 'callId obrigatorio' }).min(1, 'callId obrigatorio'),
}).passthrough();

export const MessageDeliverySchema = z.object({
  messageId: z.string().uuid('messageId must be a UUID'),
}).passthrough();

export const MultiplixSendSchema = z.object({
  dispatchId: z.string().min(1, 'dispatchId required'),
  action: z.enum(['start', 'pause', 'cancel']).nullish(),
}).passthrough();

export const TalkxReportSchema = z.object({
  campaignId: z.string().min(1, 'missing_campaignId'),
}).passthrough();

export const VoiceCopilotActionSchema = z.object({
  action: z.string().min(1),
  params: z.record(z.unknown()).nullish(),
}).passthrough();

// ─── crm-integration (payload por ação) ───────────────────────────────────────
const crmExternalId = z.string().trim().min(1).max(200);

export const CrmEmailContactContextSchema = z.object({
  accountId: z.string().uuid(),
  threadId: z.string().uuid(),
  contactId: z.string().uuid().optional(),
  selectedExternalContactId: crmExternalId.optional(),
}).passthrough();

export const CrmLinkEmailContactCompanySchema = z.object({
  accountId: z.string().uuid(),
  threadId: z.string().uuid(),
  externalContactId: crmExternalId,
}).passthrough();

export const CrmContactBatchSchema = z.object({
  contactIds: z.array(z.string().uuid()).min(1).max(100),
}).passthrough();

export const CrmEnqueueSyncSchema = z.object({
  contactId: z.string().uuid('Contact id is invalid'),
}).passthrough();

// ─── whatsapp-webhook (Meta) ──────────────────────────────────────────────────
const WhatsAppStatusItem = z.object({
  id: z.string().max(500),
  status: z.enum(['sent', 'delivered', 'read', 'failed']),
  timestamp: z.string(),
  recipient_id: z.string().optional(),
  errors: z.array(z.object({ code: z.number(), title: z.string() })).optional(),
});

/** v1 = o que a Meta manda hoje. */
export const WhatsAppWebhookV1Schema = z.object({
  object: z.string(),
  entry: z.array(z.object({
    id: z.string(),
    changes: z.array(z.object({
      value: z.object({
        messaging_product: z.string().optional(),
        metadata: z.object({
          display_phone_number: z.string(),
          phone_number_id: z.string(),
        }).optional(),
        statuses: z.array(WhatsAppStatusItem).optional(),
        // `profile.name` NÃO é obrigatório no payload da Meta: sem ele o
        // schema derrubava o lote inteiro para "Invalid payload format"
        // (200 + warning) e a mensagem nunca era persistida. Sem nome, o
        // push_name vira null e o RPC cai no telefone.
        contacts: z.array(z.object({
          profile: z.object({ name: z.string().optional() }).optional(),
        })).optional(),
        messages: z.array(z.object({
          id: z.string(),
          from: z.string(),
          timestamp: z.string(),
          type: z.string(),
          text: z.object({ body: z.string() }).optional(),
        })).optional(),
      }),
      field: z.string(),
    })),
  })),
});

/** v2 = v1 sem lote vazio e com o objeto da Meta conferido. */
export const WhatsAppWebhookV2Schema = WhatsAppWebhookV1Schema.superRefine((payload, ctx) => {
  if (payload.object !== 'whatsapp_business_account') {
    ctx.addIssue({ code: 'custom', path: ['object'], message: "object deve ser 'whatsapp_business_account'" });
  }
  if (payload.entry.length === 0) {
    ctx.addIssue({ code: 'custom', path: ['entry'], message: 'entry não pode ser vazio' });
  }
});

// ─── external-send-message ────────────────────────────────────────────────────
// Só a v2 valida por schema: a v1 é consumida por sistemas fora deste repo que
// leem `{ error: 'texto' }` com 400, e segue byte a byte como estava.
const projetoDeclarado = { project: texto(40).optional() };

const ExternalSendAction = z.object({
  action: z.literal('send'),
  ...projetoDeclarado,
  audience: z.enum(['collaborator', 'group']).optional(),
  text: texto(4096).optional(),
  media: z.object({ url: texto(2048) }).passthrough().optional(),
  recipients: z.array(z.union([
    z.object({ collaborator_id: texto(80) }).passthrough(),
    z.object({ dp_colaborador_id: texto(80) }).passthrough(),
    z.object({ email: texto(254) }).passthrough(),
  ])).max(50).optional(),
  group_keys: z.array(texto(80)).max(50).optional(),
  request_id: texto(120).optional(),
}).passthrough();

const ExternalActionUnion = z.discriminatedUnion('action', [
  ExternalSendAction,
  z.object({
    action: z.literal('sync_collaborators'),
    collaborators: z.array(z.object({
      dp_colaborador_id: texto(80),
      email: texto(254),
    }).passthrough()).min(1).max(200),
  }).passthrough(),
  z.object({
    action: z.literal('upsert_group'),
    ...projetoDeclarado,
    group_key: texto(80),
    display_name: texto(160),
    wa_jid: texto(120).refine((jid) => jid.endsWith('@g.us'), 'wa_jid deve terminar em @g.us'),
  }).passthrough(),
  z.object({ action: z.literal('list'), ...projetoDeclarado }).passthrough(),
  z.object({ action: z.literal('upsert_project_key'), project: texto(40) }).passthrough(),
]);

export const ExternalSendMessageV2Schema = z.preprocess(
  // `action` ausente significa `send`, igual à v1.
  (raw) => raw && typeof raw === 'object' && !Array.isArray(raw) && !('action' in raw) ? { ...raw, action: 'send' } : raw,
  ExternalActionUnion.superRefine((payload, ctx) => {
    if (payload.action !== 'send') return;
    if (payload.text === undefined && payload.media === undefined) {
      ctx.addIssue({ code: 'custom', path: ['text'], message: 'text ou media.url obrigatorio' });
    }
    const alvo = payload.audience === 'group' ? 'group_keys' : 'recipients';
    if (!payload[alvo]?.length) {
      ctx.addIssue({ code: 'custom', path: [alvo], message: `${alvo} obrigatorio` });
    }
  }),
);
