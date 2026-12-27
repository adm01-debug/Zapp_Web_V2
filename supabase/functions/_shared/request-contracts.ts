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

/** Como `readJsonBody`, para corpo opcional: vazio vale `{}`, malformado segue recusado. */
export async function readOptionalJsonBody(req: Request): Promise<unknown> {
  const raw = await req.text();
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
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

export const RecoverCorruptedAudiosSchema = z.object({
  batch_size: z.number().int().min(1).max(1000).optional(),
  offset: z.number().int().min(0).optional(),
  dry_run: z.boolean().optional(),
}).passthrough();

export const RecoverMessageMediaSchema = z.object({
  message_id: z.string().uuid('message_id inválido'),
}).passthrough();

const importArchivedMediaBase = {
  message_id: z.string().uuid('message_id inválido'),
  source: z.string().regex(/^[a-z0-9_-]{1,30}$/, 'source inválido'),
};
const importArchivedMediaFile = {
  ...importArchivedMediaBase,
  source_id: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/, 'source_id inválido'),
  sha256: z.string().regex(/^[0-9a-f]{64}$/, 'sha256 inválido'),
  bytes: z.number().int().positive().max(100 * 1024 * 1024),
  file_name: texto(255),
  mimetype: z.string().trim().max(150).nullish(),
};

export const ImportArchivedMediaSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('prepare'), ...importArchivedMediaFile }).strict(),
  z.object({ action: z.literal('confirm'), ...importArchivedMediaFile }).strict(),
  z.object({
    action: z.literal('record'), ...importArchivedMediaBase, result: z.enum(['nao_encontrado', 'em_duvida', 'erro']),
  }).strict(),
]);

const recoveryInstant = z.string().datetime({ offset: true, message: 'data inválida' });
const recoverySourceId = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/, 'source_id inválido');
const recoveryPhone = z.string().regex(/^\d{8,15}$/, 'phone inválido');
const recoveryKind = z.enum(['text', 'image', 'audio', 'video', 'document']);
const recoveryCount = z.number().int().min(0).max(1_000_000);

/** Rodada de recuperação de mensagem: abrir, comparar conversa por conversa, gravar o que falta, fechar. `alert` é a rodada que nem abriu. */
export const ImportRecoveredMessagesSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('start'),
    source: z.string().regex(/^[a-z0-9_-]{1,30}$/, 'source inválido'),
    source_phone: recoveryPhone,
    from: recoveryInstant,
    to: recoveryInstant,
    max_messages: z.number().int().min(1).max(300),
  }).strict(),
  z.object({
    action: z.literal('check'),
    run_id: z.string().uuid('run_id inválido'),
    phone: recoveryPhone,
    items: z.array(z.object({
      source_id: recoverySourceId,
      created_at: recoveryInstant,
      message_type: recoveryKind,
      // O texto não sai da cópia para comparar: só a assinatura.
      text_hash: z.string().regex(/^[0-9a-f]{64}$/, 'text_hash inválido'),
      has_file: z.boolean().optional(),
    }).strict()).min(1).max(3_000),
  }).strict(),
  z.object({
    action: z.literal('message'),
    run_id: z.string().uuid('run_id inválido'),
    source_id: recoverySourceId,
    phone: recoveryPhone,
    name: z.string().trim().max(200).nullish(),
    content: texto(20_000),
    message_type: recoveryKind,
    created_at: recoveryInstant,
    paired_ids: z.array(z.string().uuid()).max(3_000).optional(),
  }).strict(),
  z.object({
    action: z.literal('finish'),
    run_id: z.string().uuid('run_id inválido'),
    total: recoveryCount,
    present: recoveryCount,
    missing: recoveryCount,
    not_checked: recoveryCount,
    recovered: recoveryCount,
    already: recoveryCount,
    pending: recoveryCount,
    problem: z.string().trim().min(1).max(200).optional(),
  }).strict(),
  z.object({ action: z.literal('alert'), problem: z.string().trim().min(1).max(200) }).strict(),
]).superRefine((r, ctx) => {
  // A conta tem de fechar: relatório que não soma esconde mensagem que ninguém conferiu.
  if (r.action !== 'finish') return;
  if (r.total !== r.present + r.missing + r.not_checked) {
    ctx.addIssue({ code: 'custom', path: ['total'], message: 'conferidas, faltando e não conferidas não somam o total' });
  }
  if (r.missing !== r.recovered + r.already + r.pending) {
    ctx.addIssue({ code: 'custom', path: ['missing'], message: 'recuperadas, já existentes e pendentes não somam o que faltava' });
  }
});

export const VoiceAgentTranscriptSchema = z.object({
  transcript: texto(2000),
}).passthrough();

export const WebhookDiagnosticSchema = z.object({
  action: z.string().min(1).nullish(),
  instanceName: z.string().nullish(),
}).passthrough().superRefine((body, ctx) => {
  if (body.action === 'selftest' && !body.instanceName?.trim()) {
    ctx.addIssue({ code: 'custom', path: ['instanceName'], message: 'instanceName é obrigatório para o autoteste.' });
  }
});

export const WebhookReplaySchema = z.object({
  limit: z.number().nullish(),
  endpoint: texto(200).nullish(),
}).passthrough();

// ─── instâncias da Evolution ──────────────────────────────────────────────────
// Minúsculas, números e "_", 3 a 40 caracteres. O nome entra no PATH do provedor:
// sem isso, "/" ou ".." injetaria segmento de caminho na URL.
const INSTANCE_NAME_RE = /^[a-z0-9_]{3,40}$/;

/** Nome vazio ou ausente = verificar todas as conexões. */
export const ConnectionHealthCheckSchema = z.object({
  instanceName: z.string().trim()
    .refine((nome) => nome === '' || INSTANCE_NAME_RE.test(nome), 'Nome de instância inválido.')
    .nullish(),
}).passthrough();

const EVOLUTION_SYNC_ACTIONS = [
  'sync-contacts', 'sync-messages', 'sync-all-messages', 'setup-webhook', 'cleanup-mock', 'full-sync',
] as const;

export const EvolutionSyncSchema = z.object({
  action: z.enum(EVOLUTION_SYNC_ACTIONS).nullish(),
  instanceName: z.string().nullish(),
  contactPhone: z.string().optional(),
  webhookUrl: z.string().optional(),
}).passthrough().superRefine((body, ctx) => {
  if (body.action === 'sync-messages' && !body.contactPhone) {
    ctx.addIssue({ code: 'custom', path: ['contactPhone'], message: 'contactPhone é obrigatório para sync-messages' });
  }
  // `cleanup-mock` não opera em instância nenhuma.
  if (body.action !== 'cleanup-mock' && !INSTANCE_NAME_RE.test(body.instanceName ?? '')) {
    ctx.addIssue({
      code: 'custom',
      path: ['instanceName'],
      message: 'Nome de instância inválido — use letras minúsculas, números e "_" (3 a 40 caracteres).',
    });
  }
});

// ─── external-db-proxy ────────────────────────────────────────────────────────
const identificador = (message: string) =>
  z.string({ required_error: message, invalid_type_error: message }).regex(/^[a-z_][a-z0-9_]*$/i, message);

export const ExternalDbReadSchema = z.object({
  action: z.undefined({ invalid_type_error: 'Action is not allowed' }),
  table: z.enum(['evolution_contacts', 'evolution_messages', 'media_quarantine']),
  // Z018: `select` com `(` permitiria injeção de função PostgREST.
  select: z.string().refine((v) => !v.includes('('), 'Invalid select parameter').optional(),
  countMode: z.enum(['exact', 'planned', 'estimated']).optional(),
  filters: z.array(z.object({
    column: identificador('Invalid filter'),
    operator: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in']),
    value: z.unknown(),
  })).optional(),
  order: z.object({
    column: identificador('Invalid order parameter'),
    ascending: z.boolean().nullish(),
  }).optional(),
}).passthrough();

export const ExternalDbUpdateSchema = z.object({
  action: z.literal('update'),
  table: z.literal('media_quarantine'),
  data: z.object({
    decision: z.enum(['allowed', 'deleted', 'whitelisted']),
    reviewed_at: z.unknown(),
  }).strict(),
  match: z.object({ id: z.string().min(1) }).strict(),
}).passthrough();

// ─── usuários ─────────────────────────────────────────────────────────────────
const PAPEIS = ['admin', 'supervisor', 'agent'] as const;

export const InviteUserSchema = z.object({
  email: z.string().email('Email inválido').max(255),
  role: z.enum(PAPEIS).optional().default('agent'),
}).strict();

export const CreateUserSchema = z.object({
  email: z.string().email('Email inválido').max(255),
  // R2-AUTH-016c: a política de senha do app (ResetPassword.tsx /
  // useAuthForm.ts) é min 8 + maiúscula + minúscula + número + especial.
  // Antes o servidor só exigia 8 caracteres, então a tela aprovava e a Edge
  // criava conta com senha fora da política. Mesmas mensagens pt-BR do app,
  // na mesma ordem das regras.
  password: z
    .string()
    .min(8, 'Mínimo 8 caracteres')
    .max(128)
    .regex(/[A-Z]/, 'Deve conter letra maiúscula')
    .regex(/[a-z]/, 'Deve conter letra minúscula')
    .regex(/[0-9]/, 'Deve conter número')
    .regex(/[^A-Za-z0-9]/, 'Deve conter caractere especial'),
  name: z.string().min(1, 'Nome é obrigatório').max(255),
  nickname: z.string().max(100).optional(),
  signature: z.string().max(500).optional(),
  job_title: z.string().max(255).optional(),
  avatar_url: z.string().url('URL inválida').max(500).optional(),
  role: z.enum(PAPEIS).optional().default('agent'),
  gmail_email: z.string().email('Email Gmail inválido').max(255).optional(),
  google_services: z.array(z.enum(['google_sheets', 'google_docs', 'google_calendar', 'google_drive'])).optional().default([]),
  dropbox_email: z.string().email('Email Dropbox inválido').max(255).optional(),
});

// ─── talkx-send (payload por ação) ────────────────────────────────────────────
export const TalkxSendSchema = z.object({
  action: z.enum(['test', 'retry', 'start', 'pause', 'cancel', 'continue'], {
    errorMap: () => ({ message: 'Invalid campaign action' }),
  }).nullish(),
  campaignId: z.string().nullish(),
  recipientId: z.string().nullish(),
  templateContent: z.string().nullish(),
  phone: z.string().nullish(),
  connectionId: z.string().nullish(),
  mediaUrl: z.string().nullish(),
  mediaType: z.string().nullish(),
  idempotencyKey: z.string().nullish(),
  reason: z.string().nullish(),
}).passthrough().superRefine((body, ctx) => {
  const exigir = (campo: string, message: string) => {
    if (!body[campo]) ctx.addIssue({ code: 'custom', path: [campo], message });
  };
  if (body.action === 'test') {
    exigir('templateContent', 'templateContent obrigatorio');
    exigir('phone', 'phone obrigatorio');
    exigir('connectionId', 'connectionId obrigatorio');
    return;
  }
  if (body.action === 'retry') return exigir('recipientId', 'recipientId required');
  exigir('campaignId', 'campaignId required');
  if ((body.action === 'pause' || body.action === 'cancel') && (body.reason?.length ?? 0) > 500) {
    ctx.addIssue({ code: 'custom', path: ['reason'], message: 'reason_too_long' });
  }
});

// ─── talkx-link (conversão enviada por sistema externo) ───────────────────────
/** `source` é conferido na edge, contra o espelho do CHECK do banco. */
export const TalkxConversionV2Schema = z.object({
  action: z.literal('convert'),
  recipient_id: z.string().uuid(),
  external_ref: z.string().trim().min(1),
  value: z.number().finite().min(0).nullish(),
  currency: z.string().nullish(),
  link_id: z.string().uuid().nullish(),
  occurred_at: z.string().nullish(),
}).passthrough();

// ─── gmail-webhook (Pub/Sub) ──────────────────────────────────────────────────
export const GmailPubSubSchema = z.object({
  message: z.object({
    data: z.string().min(1),
    messageId: z.string().optional(),
    publishTime: z.string().optional(),
  }),
  subscription: z.string().optional(),
});

/** Conteúdo de `message.data`, já decodificado. */
export const GmailNotificationSchema = z.object({
  emailAddress: z.string().min(1),
  historyId: z.union([z.string().min(1), z.number()]),
}).passthrough();

// ─── integration-messages (só a v2 valida por schema) ─────────────────────────
const destinoWhatsApp = z.string().trim().refine((valor) => {
  if (/^\d{10,25}@g\.us$/.test(valor)) return true;
  const digitos = valor.replace(/\D/g, '').length;
  return !valor.includes('@') && digitos >= 10 && digitos <= 15;
}, 'number deve ser telefone (10 a 15 dígitos) ou JID de grupo (@g.us)');

const envioIntegracao = {
  number: destinoWhatsApp,
  instance: z.string().nullish(),
  client_message_id: z.string().nullish(),
  expires_at: z.string()
    .refine((data) => !Number.isNaN(Date.parse(data)), 'expires_at deve ser uma data ISO 8601')
    .nullish(),
};

export const IntegrationSendTextV2Schema = z.object({
  ...envioIntegracao,
  text: texto(4096),
}).passthrough();

export const IntegrationSendMediaV2Schema = z.object({
  ...envioIntegracao,
  media: z.string().min(1),
  mimetype: z.string().startsWith('image/', 'mimetype deve começar com image/'),
  caption: z.string().nullish(),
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
