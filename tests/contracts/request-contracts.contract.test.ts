import { describe, it, expect } from 'vitest';
import * as C from '../../supabase/functions/_shared/request-contracts.ts';
import { parseOrReject, withContractHeaders } from '../../supabase/functions/_shared/contract-kit.ts';
import type { z } from '../../supabase/functions/_shared/schemas.ts';

const UUID = '6b0f5c9e-0000-4000-8000-000000000001';

interface Caso {
  valido: unknown;
  /** [payload, campo que a recusa precisa apontar] */
  ausente: [unknown, string];
  tipo: [unknown, string];
  vazio: [unknown, string];
}

const statusMeta = (value: unknown, object: unknown = 'whatsapp_business_account') => ({
  object,
  entry: [{ id: '1', changes: [{ field: 'messages', value }] }],
});

const CASOS: Record<string, Caso> = {
  AiKbIngestSchema: {
    valido: { fileId: UUID }, ausente: [{}, 'fileId'], tipo: [{ fileId: 1 }, 'fileId'], vazio: [{ fileId: '' }, 'fileId'],
  },
  AssistantGatewaySchema: {
    valido: { query: 'agenda', contactId: UUID }, ausente: [{}, 'query'], tipo: [{ query: 5 }, 'query'], vazio: [{ query: '  ' }, 'query'],
  },
  AutomationSuggestReplySchema: {
    valido: { contact_id: UUID }, ausente: [{}, 'contact_id'], tipo: [{ contact_id: [] }, 'contact_id'], vazio: [{ contact_id: '' }, 'contact_id'],
  },
  ClienteRespondeuDestinoSchema: {
    valido: { sistema: 'gifts', url: 'https://g.local/x', segredo: 'x'.repeat(32) },
    ausente: [{ sistema: 'gifts', url: 'https://g.local/x' }, 'segredo'],
    tipo: [{ sistema: 'gifts', url: 1, segredo: 'x'.repeat(32) }, 'url'],
    vazio: [{ sistema: '', url: 'https://g.local/x', segredo: 'x'.repeat(32) }, 'sistema'],
  },
  CopilotLiveTickSchema: {
    valido: { conversation_id: 'c-1' }, ausente: [{}, 'conversation_id'], tipo: [{ conversation_id: {} }, 'conversation_id'], vazio: [{ conversation_id: '' }, 'conversation_id'],
  },
  CspReportSchema: {
    valido: { 'csp-report': { 'violated-directive': 'img-src' } },
    ausente: [{}, '(root)'], tipo: [{ 'csp-report': 'x' }, '(root)'], vazio: [[], '(root)'],
  },
  FetchLinkPreviewSchema: {
    valido: { url: 'https://a.com' }, ausente: [{}, 'url'], tipo: [{ url: 1 }, 'url'], vazio: [{ url: '' }, 'url'],
  },
  GetCallRecordingSchema: {
    valido: { callId: 'abc' }, ausente: [{}, 'callId'], tipo: [{ callId: 1 }, 'callId'], vazio: [{ callId: '' }, 'callId'],
  },
  MessageDeliverySchema: {
    valido: { messageId: UUID }, ausente: [{}, 'messageId'], tipo: [{ messageId: 1 }, 'messageId'], vazio: [{ messageId: '' }, 'messageId'],
  },
  MultiplixSendSchema: {
    valido: { dispatchId: 'd', action: null }, ausente: [{}, 'dispatchId'], tipo: [{ dispatchId: 'd', action: 'x' }, 'action'], vazio: [{ dispatchId: '' }, 'dispatchId'],
  },
  TalkxReportSchema: {
    valido: { campaignId: 'c' }, ausente: [{}, 'campaignId'], tipo: [{ campaignId: 1 }, 'campaignId'], vazio: [{ campaignId: '' }, 'campaignId'],
  },
  VoiceCopilotActionSchema: {
    valido: { action: 'x', params: {} }, ausente: [{ params: {} }, 'action'], tipo: [{ action: 'x', params: 'p' }, 'params'], vazio: [{ action: '' }, 'action'],
  },
  CrmEmailContactContextSchema: {
    valido: { accountId: UUID, threadId: UUID }, ausente: [{ accountId: UUID }, 'threadId'], tipo: [{ accountId: 1, threadId: UUID }, 'accountId'], vazio: [{ accountId: UUID, threadId: '' }, 'threadId'],
  },
  CrmLinkEmailContactCompanySchema: {
    valido: { accountId: UUID, threadId: UUID, externalContactId: '9' },
    ausente: [{ accountId: UUID, threadId: UUID }, 'externalContactId'],
    tipo: [{ accountId: UUID, threadId: UUID, externalContactId: 9 }, 'externalContactId'],
    vazio: [{ accountId: UUID, threadId: UUID, externalContactId: ' ' }, 'externalContactId'],
  },
  CrmContactBatchSchema: {
    valido: { contactIds: [UUID] }, ausente: [{}, 'contactIds'], tipo: [{ contactIds: ['x'] }, 'contactIds.0'], vazio: [{ contactIds: [] }, 'contactIds'],
  },
  CrmEnqueueSyncSchema: {
    valido: { contactId: UUID }, ausente: [{}, 'contactId'], tipo: [{ contactId: 1 }, 'contactId'], vazio: [{ contactId: '' }, 'contactId'],
  },
  WhatsAppWebhookV1Schema: {
    valido: statusMeta({ statuses: [{ id: 'w', status: 'read', timestamp: '1' }] }),
    ausente: [{ object: 'whatsapp_business_account' }, 'entry'],
    tipo: [statusMeta({ statuses: [{ id: 'w', status: 'outro', timestamp: '1' }] }), 'entry.0.changes.0.value.statuses.0.status'],
    vazio: [{}, 'object'],
  },
  WhatsAppWebhookV2Schema: {
    valido: statusMeta({ messages: [{ id: 'w', from: '55', timestamp: '1', type: 'text' }] }),
    ausente: [{ object: 'whatsapp_business_account' }, 'entry'],
    tipo: [statusMeta({}, 'page'), 'object'],
    vazio: [{ object: 'whatsapp_business_account', entry: [] }, 'entry'],
  },
  ExternalSendMessageV2Schema: {
    valido: { text: 'oi', recipients: [{ email: 'a@b.com' }] },
    ausente: [{ recipients: [{ email: 'a@b.com' }] }, 'text'],
    tipo: [{ action: 'nao_existe' }, 'action'],
    vazio: [{ text: 'oi', recipients: [] }, 'recipients'],
  },
};

const pedido = (versao?: string) =>
  new Request('https://x.test/f', { method: 'POST', headers: versao ? { 'x-contract-version': versao } : {} });

async function recusa(schema: z.ZodSchema<unknown>, payload: unknown): Promise<string[]> {
  const r = parseOrReject(pedido(), payload, schema);
  if (r.ok) throw new Error(`payload deveria ser recusado: ${JSON.stringify(payload)}`);
  expect(r.response.status).toBe(422);
  const body = await r.response.json();
  expect(Object.keys(body)).toEqual(['error']);
  expect(Object.keys(body.error).sort()).toEqual(['code', 'fields', 'message']);
  expect(body.error.code).toBe('VALIDATION_ERROR');
  expect(body.error.message).toBe('Payload inválido: um ou mais campos falharam na validação.');
  for (const f of body.error.fields) {
    expect(Object.keys(f).sort()).toEqual(['code', 'message', 'path']);
    for (const v of Object.values(f)) expect(typeof v).toBe('string');
  }
  return body.error.fields.map((f: { path: string }) => f.path);
}

describe('request-contracts: contrato de cada requisição', () => {
  const schemas = Object.fromEntries(Object.entries(C).filter(([n]) => n.endsWith('Schema'))) as Record<string, z.ZodSchema<unknown>>;

  it('nenhum schema exportado ficou sem caso', () => {
    expect(Object.keys(CASOS).sort()).toEqual(Object.keys(schemas).sort());
  });

  for (const [nome, caso] of Object.entries(CASOS)) {
    describe(nome, () => {
      it('aceita o payload válido', () => {
        const r = schemas[nome].safeParse(caso.valido);
        expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
      });
      for (const tipo of ['ausente', 'tipo', 'vazio'] as const) {
        it(`recusa ${tipo} apontando o campo`, async () => {
          expect(await recusa(schemas[nome], caso[tipo][0])).toContain(caso[tipo][1]);
        });
      }
      it('recusa corpo ausente ou que não é objeto', async () => {
        for (const corpo of [undefined, null, 'texto', 42]) {
          expect((await recusa(schemas[nome], corpo)).length).toBeGreaterThan(0);
        }
      });
    });
  }
});

describe('helpers', () => {
  it('rejectField devolve o mesmo envelope', async () => {
    const res = C.rejectField(pedido(), 'audio', 'obrigatório');
    expect(res.status).toBe(422);
    expect((await res.json()).error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Payload inválido: um ou mais campos falharam na validação.',
      fields: [{ path: 'audio', message: 'obrigatório', code: 'custom' }],
    });
  });

  it('readJsonBody nunca lança', async () => {
    const com = (body: string) => new Request('https://x.test', { method: 'POST', body });
    expect(await C.readJsonBody(com('{"a":1}'))).toEqual({ a: 1 });
    expect(await C.readJsonBody(com('{quebrado'))).toBeUndefined();
    expect(await C.readJsonBody(com(''))).toBeUndefined();
  });
});

describe('versionamento v1/v2', () => {
  const schemas = { v1: C.WhatsAppWebhookV1Schema, v2: C.WhatsAppWebhookV2Schema };

  it('whatsapp: tudo que a v2 aceita a v1 também aceita', () => {
    for (const payload of [CASOS.WhatsAppWebhookV1Schema.valido, CASOS.WhatsAppWebhookV2Schema.valido]) {
      expect(parseOrReject(pedido(), payload, schemas).ok).toBe(true);
      expect(parseOrReject(pedido('2'), payload, schemas).ok).toBe(true);
    }
  });

  it('whatsapp: lote vazio passa na v1 e é recusado só na v2', () => {
    const vazio = { object: 'whatsapp_business_account', entry: [] };
    expect(parseOrReject(pedido(), vazio, schemas).ok).toBe(true);
    expect(parseOrReject(pedido('2'), vazio, schemas).ok).toBe(false);
  });

  it('external-send-message v2 aceita cada ação que a v1 já atende', () => {
    for (const payload of [
      { action: 'send', audience: 'group', group_keys: ['vendas'], media: { url: 'https://a/x.png' } },
      { action: 'sync_collaborators', collaborators: [{ dp_colaborador_id: '1', email: 'a@b.com' }] },
      { action: 'upsert_group', group_key: 'vendas', display_name: 'Vendas', wa_jid: '1@g.us' },
      { action: 'list' },
      { action: 'upsert_project_key', project: 'promo_gifts' },
    ]) {
      const r = parseOrReject(pedido('2'), payload, { v1: C.ExternalSendMessageV2Schema, v2: C.ExternalSendMessageV2Schema });
      expect(r.ok, JSON.stringify(payload)).toBe(true);
    }
  });

  it('withContractHeaders carimba a versão sem mexer em status nem corpo', async () => {
    for (const versao of [undefined, '2']) {
      const res = withContractHeaders(pedido(versao), new Response('{"ok":true}', { status: 201 }));
      expect(res.status).toBe(201);
      expect(res.headers.get('x-contract-version')).toBe(versao ?? '1');
      expect(await res.json()).toEqual({ ok: true });
    }
  });
});
