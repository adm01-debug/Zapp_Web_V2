import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { classifyProviderFailure, deliverOutbound, handleMessageDeliveryRequest, providerPayload } from './index.ts';
import { resetInstanceTokenCache } from '../_shared/evolution-instance-token.ts';

function assertStatus(actual: number, expected: number) {
  if (actual !== expected) throw new Error(`expected HTTP ${expected}, got ${actual}`);
}

Deno.test('message delivery rejects methods other than POST before reading secrets', async () => {
  const response = await handleMessageDeliveryRequest(new Request('https://edge.invalid', { method: 'GET' }));
  assertStatus(response.status, 405);
});

Deno.test('message delivery rejects unauthenticated callers before reading the body', async () => {
  const response = await handleMessageDeliveryRequest(new Request('https://edge.invalid', {
    method: 'POST', body: 'not-json',
  }));
  assertStatus(response.status, 401);
});

Deno.test('message delivery builds an Evolution poll only from a valid persisted payload', () => {
  const result = providerPayload({
    message_id: 'm', contact_id: 'c', agent_id: 'a', content: '📊 *Enquete:* Preferência',
    message_type: 'poll', media_url: null, caption: null, media_filename: null, media_mimetype: null,
    reply_external_id: null, whatsapp_instance_name: 'main', contact_phone: '5511999999999', claim_token: 't',
  }, null, { name: 'Preferência', values: ['A', 'B'], selectableCount: 1 });
  if (result.path !== '/message/sendPoll/main') throw new Error('wrong poll route');
  if (result.body.number !== '5511999999999') throw new Error('wrong recipient');
});

Deno.test('message delivery rejects a malformed persisted contact payload', () => {
  let rejected = false;
  try {
    providerPayload({
      message_id: 'm', contact_id: 'c', agent_id: 'a', content: '📇 Cartão de contato',
      message_type: 'contact', media_url: null, caption: null, media_filename: null, media_mimetype: null,
      reply_external_id: null, whatsapp_instance_name: 'main', contact_phone: '5511999999999', claim_token: 't',
    }, null, { fullName: '', phoneNumber: 'not-a-phone' });
  } catch { rejected = true; }
  if (!rejected) throw new Error('malformed contact payload was accepted');
});

Deno.test('message delivery builds an Evolution buttons body only from a valid persisted payload', () => {
  const result = providerPayload({
    message_id: 'm', contact_id: 'c', agent_id: 'a', content: '🔘 *Botões:* Escolha',
    message_type: 'buttons', media_url: null, caption: null, media_filename: null, media_mimetype: null,
    reply_external_id: null, whatsapp_instance_name: 'main', contact_phone: '5511999999999', claim_token: 't',
  }, null, {
    title: 'Menu',
    body: 'Escolha uma opção',
    buttons: [
      { type: 'reply', displayText: 'Atendimento', id: 'btn_1' },
      { type: 'url', displayText: 'Ver oferta', url: 'https://loja.example/oferta' },
    ],
  });
  if (result.path !== '/message/sendButtons/main') throw new Error('wrong buttons route');
  if (result.body.number !== '5511999999999') throw new Error('wrong recipient');
  if (result.body.title !== 'Menu') throw new Error('title not forwarded');
  if (result.body.description !== 'Escolha uma opção') throw new Error('body must map to description');
  if (result.body.footer !== ' ') throw new Error('missing footer must become a single space (GO rejects empty)');
  const buttons = result.body.buttons as Record<string, unknown>[];
  if (buttons.length !== 2) throw new Error('buttons not forwarded');
  if (buttons[0].type !== 'reply' || buttons[0].displayText !== 'Atendimento' || buttons[0].id !== 'btn_1') {
    throw new Error('reply button fields not preserved');
  }
  if (buttons[1].type !== 'url' || buttons[1].url !== 'https://loja.example/oferta') {
    throw new Error('CTA URL button fields not preserved');
  }
});

Deno.test('message delivery builds an Evolution list body only from a valid persisted payload', () => {
  const result = providerPayload({
    message_id: 'm', contact_id: 'c', agent_id: 'a', content: '📋 *Lista:* Escolha',
    message_type: 'list', media_url: null, caption: null, media_filename: null, media_mimetype: null,
    reply_external_id: null, whatsapp_instance_name: 'main', contact_phone: '5511999999999', claim_token: 't',
  }, null, {
    body: 'Selecione uma categoria',
    footer: 'Promo Brindes',
    buttonText: 'Ver opções',
    sections: [
      { title: 'Produtos', rows: [{ id: 'row_1', title: 'Smartphones', description: 'Linha completa' }] },
    ],
  });
  if (result.path !== '/message/sendList/main') throw new Error('wrong list route');
  if (result.body.description !== 'Selecione uma categoria') throw new Error('body must map to description');
  if (result.body.footer !== 'Promo Brindes') throw new Error('footer not forwarded');
  if (result.body.buttonText !== 'Ver opções') throw new Error('buttonText not forwarded');
  const sections = result.body.sections as { rows: Record<string, unknown>[] }[];
  if (sections.length !== 1 || sections[0].rows.length !== 1) throw new Error('sections not forwarded');
  const row = sections[0].rows[0];
  if (row.title !== 'Smartphones' || row.description !== 'Linha completa' || row.rowId !== 'row_1') {
    throw new Error('list row must keep title/description and map id to rowId');
  }
});

Deno.test('message delivery rejects malformed persisted interactive payloads', () => {
  const claim = {
    message_id: 'm', contact_id: 'c', agent_id: 'a', content: 'x',
    media_url: null, caption: null, media_filename: null, media_mimetype: null,
    reply_external_id: null, whatsapp_instance_name: 'main', contact_phone: '5511999999999', claim_token: 't',
  };
  const cases: { type: 'buttons' | 'list'; payload: Record<string, unknown>; expected: string }[] = [
    { type: 'buttons', expected: 'invalid_buttons_payload', payload: { body: '', buttons: [{ type: 'reply', displayText: 'Ok' }] } },
    { type: 'buttons', expected: 'invalid_buttons_payload', payload: { body: 'b', buttons: [
      { type: 'reply', displayText: '1' }, { type: 'reply', displayText: '2' },
      { type: 'reply', displayText: '3' }, { type: 'reply', displayText: '4' },
    ] } },
    { type: 'buttons', expected: 'invalid_buttons_payload', payload: { body: 'b', buttons: [{ type: 'url', displayText: 'Abrir', url: 'javascript:alert(1)' }] } },
    { type: 'buttons', expected: 'invalid_buttons_payload', payload: { body: 'b', buttons: [{ type: 'reply' }] } },
    // Evolution só conhece reply/url/call: 'phone' não é tipo aceito.
    { type: 'buttons', expected: 'invalid_buttons_payload', payload: { body: 'b', buttons: [{ type: 'phone', displayText: 'Ligar', phoneNumber: '5511999990001' }] } },
    { type: 'buttons', expected: 'invalid_buttons_payload', payload: { body: 'b', buttons: [{ type: 'call', displayText: 'Ligar' }] } },
    { type: 'buttons', expected: 'invalid_buttons_payload', payload: { body: 'b', buttons: [{ type: 'call', displayText: 'Ligar', phoneNumber: '123' }] } },
    { type: 'buttons', expected: 'invalid_buttons_payload', payload: { body: 'b', buttons: [{ type: 'reply', displayText: 'Ok' }] } },
    { type: 'list', expected: 'invalid_list_payload', payload: { body: 'b', buttonText: 'Ver', sections: [] } },
    { type: 'list', expected: 'invalid_list_payload', payload: { body: 'b', buttonText: 'Ver', sections: [{ title: 'S', rows: [{ title: 'T' }] }] } },
  ];
  for (const { type, payload, expected } of cases) {
    let rejected = '';
    try {
      providerPayload({ ...claim, message_type: type }, null, payload);
    } catch (error) {
      rejected = error instanceof Error ? error.message : 'unknown';
    }
    if (rejected !== expected) {
      throw new Error(`payload ${JSON.stringify(payload)} should fail with ${expected}, got ${rejected || 'accepted'}`);
    }
  }
});

Deno.test('media delivery never turns timeline placeholders into captions and preserves quoted replies', () => {
  const result = providerPayload({
    message_id: 'm', contact_id: 'c', agent_id: 'a', content: '[Imagem]',
    message_type: 'image', media_url: 'https://storage.invalid/image', caption: null,
    media_filename: null, media_mimetype: null, reply_external_id: 'wa-message-id',
    whatsapp_instance_name: 'main', contact_phone: '5511999999999', claim_token: 't',
  }, 'https://signed.invalid/image');
  if ('caption' in result.body) throw new Error('internal media placeholder became a provider caption');
  const quoted = result.body.quoted as { key?: { id?: string } } | undefined;
  if (quoted?.key?.id !== 'wa-message-id') throw new Error('quoted reply metadata was not preserved');
});

// R2-SLA-001 — o SLA de 1ª resposta é gravado pelo trigger
// trg_messages_sla_first_response dentro de complete_outbound_message() quando a
// mensagem vira 'sent'. A RPC mark_first_response chamada daqui era redundante e
// falhava sempre com 42501 (exige auth.uid(); este caminho roda com service_role).
// Guarda de regressão: a chamada não pode voltar. O registro pelo trigger é
// provado em scripts/db-audit/sla-first-response-delivery-contract.test.mjs.
Deno.test('message delivery does not call the redundant mark_first_response RPC', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  if (/\.rpc\(\s*['"]mark_first_response['"]/.test(src)) {
    throw new Error('a RPC mark_first_response não pode ser chamada: o trigger já registra o SLA');
  }
});

// ── PD-80: código estável no corpo de erro + retryable/ambiguous ─────────────
// O handler não tinha costura de dependências; ela foi adicionada (parâmetro
// opcional `deps`) para exercitar os RAMOS DE VERDADE do handler sem banco nem
// rede. Nada disso muda o caminho de produção (os defaults são os reais).

const MESSAGE_ID = '11111111-1111-4111-8111-111111111111';
const CONTACT_PHONE = '5511999999999';

type Row = Record<string, unknown>;
type RpcResult = { data: unknown; error: { code?: string; message?: string } | null };
interface Chain {
  select: (columns?: string) => Chain;
  eq: (column?: string, value?: unknown) => Chain;
  in: (column?: string, values?: readonly unknown[]) => Chain;
  update: (patch?: Row) => Chain;
  maybeSingle: () => Promise<RpcResult>;
  single: () => Promise<RpcResult>;
}

interface FakeClient {
  from: (table: string) => Chain;
  rpc: (fn: string, args?: Row) => Promise<RpcResult>;
  rpcCalls: { fn: string; args?: Row }[];
}

function makeClient(cfg: {
  claim?: RpcResult;
  complete?: RpcResult;
  messages?: RpcResult[];
  /** RPCs que falham devolvendo `error` (o handler loga e segue). */
  rpcErrors?: Record<string, { code?: string; message?: string }>;
  /** RPCs que LANÇAM (o handler absorve em try/catch). */
  rpcThrows?: string[];
  /** Linhas de `contacts` e `whatsapp_connections` (classificação do claim vazio). */
  contacts?: RpcResult[];
  connections?: RpcResult[];
  /** C121: resposta de `is_instance_paused` (default: não pausada). */
  instancePaused?: boolean;
  /** Resposta de `is_contact_visible_to_user` (default: não atende). */
  contatoVisivel?: boolean;
}): FakeClient {
  const rpcCalls: { fn: string; args?: Row }[] = [];
  const messagesQueue: RpcResult[] = [...(cfg.messages ?? [])];
  const contactsQueue: RpcResult[] = [...(cfg.contacts ?? [])];
  const connectionsQueue: RpcResult[] = [...(cfg.connections ?? [])];
  return {
    rpcCalls,
    from(table: string): Chain {
      let result: RpcResult = { data: null, error: null };
      if (table === 'profiles') result = { data: { id: 'profile-1', is_active: true }, error: null };
      if (table === 'messages') result = messagesQueue.shift() ?? { data: null, error: null };
      if (table === 'contacts') result = contactsQueue.shift() ?? { data: null, error: null };
      if (table === 'whatsapp_connections') result = connectionsQueue.shift() ?? { data: null, error: null };
      const chain: Chain = {
        select: () => chain,
        eq: () => chain,
        in: () => chain,
        update: () => chain,
        maybeSingle: async () => result,
        single: async () => result,
      };
      return chain;
    },
    async rpc(fn: string, args?: Row): Promise<RpcResult> {
      rpcCalls.push({ fn, args });
      if (cfg.rpcThrows?.includes(fn)) throw new Error(`rpc ${fn} exploded`);
      if (cfg.rpcErrors?.[fn]) return { data: null, error: cfg.rpcErrors[fn] };
      if (fn === 'claim_outbound_message') return cfg.claim ?? { data: [], error: null };
      if (fn === 'complete_outbound_message') return cfg.complete ?? { data: { id: 'msg-1', status: 'sent' }, error: null };
      if (fn === 'enqueue_ai_job') return { data: 'job-1', error: null };
      if (fn === 'is_instance_paused') return { data: cfg.instancePaused === true, error: null };
      if (fn === 'is_contact_visible_to_user') return { data: cfg.contatoVisivel === true, error: null };
      return { data: null, error: null };
    },
  };
}

const CLAIM: Row = {
  message_id: MESSAGE_ID, contact_id: 'contact-1', agent_id: 'profile-1',
  content: 'olá', message_type: 'text', media_url: null, caption: null,
  media_filename: null, media_mimetype: null, reply_external_id: null,
  whatsapp_instance_name: 'main', contact_phone: CONTACT_PHONE, claim_token: 'token-1',
};

function postRequest(body: Row = { messageId: MESSAGE_ID }): Request {
  return new Request('https://edge.invalid', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makeDeps(client: FakeClient, provider: () => Promise<Response>) {
  return {
    requireAuth: async () => ({ userId: 'user-1' }),
    enforceRateLimit: async () => ({ allowed: true }),
    createClient: () => client,
    requireEnv: (name: string) => (name === 'EVOLUTION_API_URL' ? 'https://evolution.invalid' : 'x'),
    evoFetch: provider,
  };
}

function assertEqual(actual: unknown, expected: unknown, label = 'value') {
  if (actual !== expected) throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function jsonOf(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });
}
function rpcCalled(client: FakeClient, fn: string): boolean {
  return client.rpcCalls.some((call) => call.fn === fn);
}

/** Args da PRIMEIRA chamada de `fn` (ou undefined se nunca foi chamada). */
function rpcArgs(client: FakeClient, fn: string): Row | undefined {
  return client.rpcCalls.find((call) => call.fn === fn)?.args;
}

/**
 * Afirma o contrato do `failClaim` (motivo do desfecho): a mensagem certa, o
 * mesmo token do claim e `p_retryable=false` — resposta ambígua NUNCA é
 * reenviada automaticamente (um reenvio cego duplicaria a mensagem do cliente).
 */
function assertFailClaim(client: FakeClient, expectedClaimToken = 'token-1'): void {
  const args = rpcArgs(client, 'fail_outbound_message');
  if (!args) throw new Error('fail_outbound_message não foi chamado');
  assertEqual(args.p_message_id, MESSAGE_ID, 'fail p_message_id');
  assertEqual(args.p_claim_token, expectedClaimToken, 'fail p_claim_token');
  assertEqual(args.p_retryable, false, 'fail p_retryable');
}

/**
 * Afirma o MOTIVO do enfileiramento da reconciliação: chave idempotente estável
 * (`reconcile:message.send:<id>`, UNIQUE de ai_jobs) e o payload que o varredor
 * lê. `external_id=null` = a confirmação nunca chegou; com id = confirma o
 * recibo já conhecido. SEMPRE somente-leitura: o kind `effect.reconcile`.
 */
function assertReconcileEnqueued(client: FakeClient, expectedExternalId: string | null): void {
  const args = rpcArgs(client, 'enqueue_ai_job');
  if (!args) throw new Error('enqueue_ai_job não foi chamado');
  assertEqual(args.p_kind, 'effect.reconcile', 'reconcile p_kind');
  assertEqual(args.p_idempotency_key, `reconcile:message.send:${MESSAGE_ID}`, 'reconcile idempotency_key');
  const payload = args.p_payload as Row;
  if (!payload) throw new Error('enqueue_ai_job sem p_payload');
  assertEqual(payload.effect, 'message.send', 'reconcile payload.effect');
  assertEqual(payload.source_table, 'messages', 'reconcile payload.source_table');
  assertEqual(payload.source_id, MESSAGE_ID, 'reconcile payload.source_id');
  assertEqual(payload.external_id, expectedExternalId, 'reconcile payload.external_id');
}

// ── C121: pausa de instância ─────────────────────────────────────────────────
// Instância pausada não envia. A checagem roda ANTES do carimbo durável
// (mark_outbound_post_started) e do POST: nada saiu, então não há efeito
// incerto e nada a reconciliar — o claim encerra como falha visível.
Deno.test('C121: instância pausada não posta ao provedor e encerra em 409', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null }, instancePaused: true });
  let posts = 0;
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => {
    posts++;
    return jsonOf(200, { key: { id: 'nao-deveria-enviar' } });
  }));
  assertStatus(response.status, 409);
  assertEqual(posts, 0, 'nenhum POST ao provedor com a instância pausada');
  assertEqual(rpcArgs(client, 'is_instance_paused')?.p_instance, 'main', 'instância consultada');
  assertFailClaim(client);
  assertEqual(rpcCalled(client, 'mark_outbound_post_started'), false, 'não carimba o POST');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'nada a reconciliar: o POST não saiu');
});

// Fail-open: a pausa é proteção operacional, não pré-requisito de entrega — a
// RPC indisponível NÃO pode derrubar o envio (ver _shared/instance_pause.ts).
Deno.test('C121: erro na leitura da pausa não bloqueia o envio (fail-open)', async () => {
  const client = makeClient({
    claim: { data: [CLAIM], error: null },
    rpcErrors: { is_instance_paused: { code: '42501' } },
  });
  let posts = 0;
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => {
    posts++;
    return jsonOf(200, { key: { id: 'wa-message-id' } });
  }));
  assertEqual(posts, 1, 'o envio segue quando a leitura da pausa falha');
  assertStatus(response.status, 200);
});

// Guarda de ordem no FONTE: o teste de comportamento acima prova o caminho
// pausado, e este impede que uma refatoração mova a checagem para depois do
// carimbo/POST (aí a pausa chegaria tarde, com a mensagem já no provedor).
Deno.test('C121: a checagem de pausa roda antes do carimbo e do POST ao provedor', async () => {
  const src = await Deno.readTextFile(new URL('./index.ts', import.meta.url));
  const pausa = src.indexOf('await isInstancePaused(');
  const carimbo = src.indexOf("mark_outbound_post_started'", pausa);
  const envio = src.indexOf('providerPostAttempted = true;', pausa);
  if (pausa < 0 || carimbo < 0 || envio < 0 || pausa > carimbo || pausa > envio) {
    throw new Error('isInstancePaused precisa vir antes de carimbar e de postar ao provedor');
  }
});

Deno.test('PD-80: recusa de número pelo provedor vira code=invalid_number, não ambíguo; POST iniciado chama failClaim', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(400, { message: 'Number is not registered on WhatsApp' })));
  assertStatus(response.status, 422);
  const body = await response.json() as Row;
  assertEqual(body.code, 'invalid_number', 'code');
  assertEqual(body.retryable, false, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertFailClaim(client);
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job não chamado');
});

Deno.test('PD-80: instância desconectada vira code=instance_unavailable (409); POST iniciado chama failClaim', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(400, { message: 'Connection Closed' })));
  assertStatus(response.status, 409);
  const body = await response.json() as Row;
  assertEqual(body.code, 'instance_unavailable', 'code');
  assertEqual(body.retryable, true, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertFailClaim(client);
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job não chamado');
});

Deno.test('PD-80: 401 do provedor vira code=instance_unavailable; POST iniciado chama failClaim', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(401, { message: 'Unauthorized' })));
  assertStatus(response.status, 409);
  const body = await response.json() as Row;
  assertEqual(body.code, 'instance_unavailable', 'code');
  assertEqual(body.retryable, true, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertFailClaim(client);
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job não chamado');
});

// C121/IP1: este e o caminho REAL de entrega da inbox — deliverOutbound chama o
// adaptador direto, sem passar pelo proxy da evolution-api. Sem a auto-pausa aqui, o
// limite do provedor nao freava o fluxo principal de atendimento (achado do Codex na #3144).
Deno.test('C121/IP1: 429 do provedor na entrega pausa a instância por 30 min', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(429, { message: 'Too Many Requests' })));
  const pausa = rpcArgs(client, 'auto_pause_instance');
  if (!pausa) throw new Error('auto_pause_instance não foi chamado');
  assertEqual(pausa.p_instance, 'main', 'auto_pause p_instance');
  assertEqual(pausa.p_minutes, 30, 'auto_pause p_minutes');
});

// Só o limite de envio pausa: rejeição definitiva por conteúdo não pode tirar a
// instância do ar.
Deno.test('C121/IP1: rejeição 400 do provedor NÃO pausa a instância', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(400, { message: 'Bad Request' })));
  assertEqual(rpcCalled(client, 'auto_pause_instance'), false, 'auto_pause_instance não deve ser chamado');
});

Deno.test('PD-80: 429 do provedor vira code=rate_limited; POST iniciado chama failClaim', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(429, { message: 'Too Many Requests' })));
  assertStatus(response.status, 429);
  const body = await response.json() as Row;
  assertEqual(body.code, 'rate_limited', 'code');
  assertEqual(body.retryable, true, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertFailClaim(client);
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job não chamado');
});

Deno.test('PD-80: recusa 4xx genérica do provedor chama failClaim quando POST foi iniciado', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(400, { message: 'recipient blocked you' })));
  assertStatus(response.status, 422);
  const body = await response.json() as Row;
  assertEqual(body.code, 'provider_rejected', 'code');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertFailClaim(client);
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job não chamado');
});

Deno.test('PD-80: 5xx do provedor vira code=provider_unavailable, ambíguo e reconcilia; sem dado pessoal no corpo', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(500, { message: `internal error paying ${CONTACT_PHONE}` })));
  assertStatus(response.status, 502);
  const body = await response.json() as Row;
  assertEqual(body.code, 'provider_unavailable', 'code');
  assertEqual(body.retryable, false, 'retryable');
  assertEqual(body.ambiguous, true, 'ambiguous');
  assertEqual(rpcCalled(client, 'fail_outbound_message'), false, 'fail_outbound_message não chamado');
  assertReconcileEnqueued(client, null);
  const serialized = JSON.stringify(body);
  if (serialized.includes(CONTACT_PHONE)) throw new Error('resposta vazou telefone do provedor');
  if (serialized.includes('internal error paying')) throw new Error('resposta vazou texto do provedor');
});

Deno.test('PD-80: 200 sem id do provedor vira code=receipt_unconfirmed e reconcilia', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(200, { status: 'PENDING' })));
  assertStatus(response.status, 502);
  const body = await response.json() as Row;
  assertEqual(body.code, 'receipt_unconfirmed', 'code');
  assertEqual(body.ambiguous, true, 'ambiguous');
  assertEqual(rpcCalled(client, 'fail_outbound_message'), false, 'fail_outbound_message não chamado');
  assertReconcileEnqueued(client, null);
});

Deno.test('PD-80: falha ao gravar o recibo (pós-POST) vira code=receipt_unconfirmed e reconcilia', async () => {
  const client = makeClient({
    claim: { data: [CLAIM], error: null },
    complete: { data: null, error: { code: 'XX000', message: 'rpc down' } },
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(200, { key: { id: 'wamid.provider-1' } })));
  assertStatus(response.status, 502);
  const body = await response.json() as Row;
  assertEqual(body.code, 'receipt_unconfirmed', 'code');
  assertEqual(body.ambiguous, true, 'ambiguous');
  assertEqual(rpcCalled(client, 'fail_outbound_message'), false, 'fail_outbound_message não chamado');
  assertReconcileEnqueued(client, 'wamid.provider-1');
});

Deno.test('PD-80: falha ANTES do POST (carga inválida) vira code=media_invalid, não ambíguo e NÃO chama o provedor', async () => {
  const invalidClaim = { ...CLAIM, message_type: 'location', content: 'nao-e-json' };
  const client = makeClient({ claim: { data: [invalidClaim], error: null } });
  let providerCalled = false;
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => {
    providerCalled = true;
    return jsonOf(200, {});
  }));
  assertStatus(response.status, 422);
  const body = await response.json() as Row;
  assertEqual(body.code, 'media_invalid', 'code');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertEqual(providerCalled, false, 'provedor chamado antes do POST');
  assertFailClaim(client);
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

Deno.test('PD-80: exceção de rede DEPOIS do POST vira code=receipt_unconfirmed e reconcilia', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => {
    throw new Error('socket timeout');
  }));
  assertStatus(response.status, 502);
  const body = await response.json() as Row;
  assertEqual(body.code, 'receipt_unconfirmed', 'code');
  assertEqual(body.ambiguous, true, 'ambiguous');
  assertEqual(rpcCalled(client, 'fail_outbound_message'), false, 'fail_outbound_message não chamado');
  assertReconcileEnqueued(client, null);
});

Deno.test('PD-80: limite de envios do próprio Zapp vira code=rate_limited (429)', async () => {
  const client = makeClient({});
  const deps = makeDeps(client, async () => jsonOf(200, {}));
  const response = await handleMessageDeliveryRequest(postRequest(), {
    ...deps,
    enforceRateLimit: async () => ({ allowed: false }),
  });
  assertStatus(response.status, 429);
  const body = await response.json() as Row;
  assertEqual(body.code, 'rate_limited', 'code');
  assertEqual(body.retryable, true, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
});

Deno.test('PD-80: envio em andamento devolve code=in_progress (409) sem reenviar', async () => {
  const client = makeClient({
    claim: { data: [], error: null },
    messages: [{ data: { agent_id: 'profile-1', sender: 'agent', status: 'sending', external_id: null, contact_id: 'contact-1', whatsapp_connection_id: 'conn-1' }, error: null }],
    contacts: [{ data: { phone: CONTACT_PHONE, whatsapp_connection_id: 'conn-1' }, error: null }],
    connections: [{ data: { status: 'connected', instance_id: 'inst-1' }, error: null }],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 409);
  const body = await response.json() as Row;
  assertEqual(body.code, 'in_progress', 'code');
  assertEqual(body.retryable, false, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

Deno.test('PD-80: entrega já confirmada continua idempotente (200) — comportamento preservado', async () => {
  const client = makeClient({
    claim: { data: [], error: null },
    messages: [{ data: { agent_id: 'profile-1', sender: 'agent', status: 'sent', external_id: 'wamid.previous' }, error: null }],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 200);
  const body = await response.json() as Row;
  assertEqual(body.idempotent, true, 'idempotent');
  assertEqual(body.externalId, 'wamid.previous', 'externalId');
  assertEqual(body.code, undefined, 'code');
});

Deno.test('PD-80: caminho feliz devolve 200 sem code e preserva contrato antigo', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(200, { key: { id: 'wamid.provider-2' } })));
  assertStatus(response.status, 200);
  const body = await response.json() as Row;
  assertEqual(body.idempotent, false, 'idempotent');
  assertEqual(body.externalId, 'wamid.provider-2', 'externalId');
  assertEqual(body.code, undefined, 'code');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

Deno.test('PD-80: classifyProviderFailure é a fonte única do código por ramo', () => {
  assertEqual(classifyProviderFailure(429, {}).code, 'rate_limited', '429');
  assertEqual(classifyProviderFailure(500, {}).code, 'provider_unavailable', '500');
  assertEqual(classifyProviderFailure(400, { message: 'no such user' }).code, 'invalid_number', '400 numero');
  assertEqual(classifyProviderFailure(503, { message: 'Connection Closed' }).code, 'provider_unavailable', '503 instancia');
  assertEqual(classifyProviderFailure(400, { message: 'recipient blocked you' }).code, 'provider_rejected', '400 recusa');
  assertEqual(classifyProviderFailure(500, {}).ambiguous, true, '500 ambiguo');
  assertEqual(classifyProviderFailure(422, { message: 'no such user' }).ambiguous, false, '422 nao ambiguo');
  // C110: 408 e 425 são timeout/ambíguo — não provider_rejected
  assertEqual(classifyProviderFailure(408, {}).code, 'receipt_unconfirmed', '408 timeout ambiguo');
  assertEqual(classifyProviderFailure(425, {}).code, 'receipt_unconfirmed', '425 too early ambiguo');
  assertEqual(classifyProviderFailure(408, {}).ambiguous, true, '408 ambiguo');
});

Deno.test('PD-80: claim vazio de mensagem de OUTRO agente devolve 404 (linha EXISTE e é negada, não é 409)', async () => {
  const client = makeClient({
    claim: { data: [], error: null },
    messages: [{ data: { agent_id: 'profile-2', sender: 'agent', status: 'sending', external_id: null }, error: null }],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 404);
  const body = await response.json() as Row;
  assertEqual(body.error, 'Message not found', 'error');
  // A linha existe e está 'sending': se a guarda de dono caísse, isto seria o
  // 409 de in_progress — logo, 404 sem `code` prova que a ACL barrou, não que faltou a linha.
  assertEqual(body.code, undefined, 'code (404 puro, distinto do 409 in_progress)');
  assertEqual(rpcCalled(client, 'fail_outbound_message'), false, 'fail_outbound_message');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

Deno.test('PD-80: claim vazio de mensagem de ENTRADA (sender≠agent) devolve 404', async () => {
  const client = makeClient({
    claim: { data: [], error: null },
    messages: [{ data: { agent_id: 'profile-1', sender: 'contact', status: 'received', external_id: null }, error: null }],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 404);
  const body = await response.json() as Row;
  assertEqual(body.error, 'Message not found', 'error');
  assertEqual(body.code, undefined, 'code');
});

Deno.test('PD-80: claim vazio de mensagem inexistente devolve 404 sem inventar envio', async () => {
  const client = makeClient({
    claim: { data: [], error: null },
    messages: [{ data: null, error: null }],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 404);
  const body = await response.json() as Row;
  assertEqual(body.error, 'Message not found', 'error');
  assertEqual(rpcCalled(client, 'fail_outbound_message'), false, 'fail_outbound_message');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

// R2-SLA-001 (main): a chamada a mark_first_response foi REMOVIDA do handler (o
// trigger trg_messages_sla_first_response grava o SLA dentro de
// complete_outbound_message). Estes testes do PD-80 afirmavam o contrário
// (métrica best-effort chamada depois do recibo) e foram reescritos para o
// contrato vigente: o envio confirmado devolve 200 sem tocar na RPC legada,
// mesmo que ela fosse configurada para falhar ou lançar.
Deno.test('PD-80: envio confirmado devolve 200 e NÃO chama a RPC legada mark_first_response (ela falharia/lançaria)', async () => {
  const client = makeClient({
    claim: { data: [CLAIM], error: null },
    rpcErrors: { mark_first_response: { code: 'XX000', message: 'metric down' } },
    rpcThrows: ['mark_first_response'],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(200, { key: { id: 'wamid.provider-3' } })));
  assertStatus(response.status, 200);
  const body = await response.json() as Row;
  assertEqual(body.idempotent, false, 'idempotent');
  assertEqual(body.externalId, 'wamid.provider-3', 'externalId');
  assertEqual(body.code, undefined, 'code');
  assertEqual(rpcCalled(client, 'mark_first_response'), false, 'mark_first_response');
  assertEqual(rpcCalled(client, 'fail_outbound_message'), false, 'fail_outbound_message');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

function emptyClaimClient(row: Row, contact: Row | null, connection: Row | null): FakeClient {
  return makeClient({
    claim: { data: [], error: null },
    messages: [{ data: row, error: null }],
    contacts: [{ data: contact, error: null }],
    connections: [{ data: connection, error: null }],
  });
}

const SENDING_ROW: Row = {
  agent_id: 'profile-1', sender: 'agent', status: 'sending', external_id: null,
  contact_id: 'contact-1', whatsapp_connection_id: 'conn-1',
};
const CONNECTED_ROW: Row = { status: 'connected', instance_id: 'inst-1' };
const VALID_CONTACT_ROW: Row = { phone: CONTACT_PHONE, whatsapp_connection_id: 'conn-1' };

Deno.test('PD-80 [refazer1]: claim vazio com conexão fora do ar vira code=instance_unavailable (409), retryable e sem telefone no corpo', async () => {
  const client = emptyClaimClient(SENDING_ROW, VALID_CONTACT_ROW, { status: 'disconnected', instance_id: 'inst-1' });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 409);
  const body = await response.json() as Row;
  assertEqual(body.code, 'instance_unavailable', 'code');
  assertEqual(body.retryable, true, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
  const serialized = JSON.stringify(body);
  if (serialized.includes(CONTACT_PHONE)) throw new Error('resposta vazou telefone');
});

Deno.test('PD-80 [refazer1]: claim vazio com conexão sem instance_id vira code=instance_unavailable (409)', async () => {
  const client = emptyClaimClient(SENDING_ROW, VALID_CONTACT_ROW, { status: 'connected', instance_id: null });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 409);
  const body = await response.json() as Row;
  assertEqual(body.code, 'instance_unavailable', 'code');
  assertEqual(body.retryable, true, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
});

Deno.test('PD-80 [refazer1]: claim vazio com telefone fora de 8–15 dígitos vira code=invalid_number (422), sem retry e sem telefone no corpo', async () => {
  const client = emptyClaimClient(SENDING_ROW, { phone: '12ab', whatsapp_connection_id: 'conn-1' }, CONNECTED_ROW);
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 422);
  const body = await response.json() as Row;
  assertEqual(body.code, 'invalid_number', 'code');
  assertEqual(body.retryable, false, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
  const serialized = JSON.stringify(body);
  if (serialized.includes('12ab')) throw new Error('resposta vazou telefone');
});

Deno.test('PD-80 [refazer1]: claim vazio com status final sem recibo (failed) vira code=provider_rejected (422), não in_progress', async () => {
  const failedRow: Row = { ...SENDING_ROW, status: 'failed' };
  const client = emptyClaimClient(failedRow, VALID_CONTACT_ROW, CONNECTED_ROW);
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 422);
  const body = await response.json() as Row;
  assertEqual(body.code, 'provider_rejected', 'code');
  assertEqual(body.retryable, false, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

Deno.test('PD-80 [refazer1]: falha de INFRA ao assinar URL privada (storage) vira code=provider_unavailable (503), retryable, sem reconciliar e sem chamar o provedor', async () => {
  const mediaClaim = {
    ...CLAIM,
    message_type: 'image',
    media_url: 'https://supabase.invalid/storage/v1/object/sign/whatsapp-media/msg-1.jpg',
  };
  const client = makeClient({ claim: { data: [mediaClaim], error: null } });
  (client as unknown as Row).storage = {
    from: () => ({ createSignedUrl: async () => ({ data: null, error: { message: 'storage down' } }) }),
  };
  let providerCalled = false;
  const deps = makeDeps(client, async () => {
    providerCalled = true;
    return jsonOf(200, {});
  });
  const response = await handleMessageDeliveryRequest(postRequest(), {
    ...deps,
    requireEnv: (name: string) => (name === 'EVOLUTION_API_URL' ? 'https://evolution.invalid' : 'https://supabase.invalid'),
  });
  assertStatus(response.status, 503);
  const body = await response.json() as Row;
  assertEqual(body.code, 'provider_unavailable', 'code');
  assertEqual(body.retryable, true, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertEqual(providerCalled, false, 'provedor chamado antes do POST');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

Deno.test('PD-80 [refazer1]: falha de INFRA ao ler o payload rico vira code=provider_unavailable (503), retryable e sem reconciliar', async () => {
  const pollClaim = { ...CLAIM, message_type: 'poll', content: '{}' };
  const client = makeClient({
    claim: { data: [pollClaim], error: null },
    messages: [{ data: null, error: { code: 'XX000', message: 'db down' } }],
  });
  let providerCalled = false;
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => {
    providerCalled = true;
    return jsonOf(200, {});
  }));
  assertStatus(response.status, 503);
  const body = await response.json() as Row;
  assertEqual(body.code, 'provider_unavailable', 'code');
  assertEqual(body.retryable, true, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertEqual(providerCalled, false, 'provedor chamado antes do POST');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

Deno.test('PD-80 [refazer1]: linha legível sem payload rico continua erro de CONTEÚDO (422 media_invalid), não infra', async () => {
  const pollClaim = { ...CLAIM, message_type: 'poll', content: '{}' };
  const client = makeClient({
    claim: { data: [pollClaim], error: null },
    messages: [{ data: { media_meta: {} }, error: null }],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 422);
  const body = await response.json() as Row;
  assertEqual(body.code, 'media_invalid', 'code');
  assertEqual(body.retryable, false, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

Deno.test('PD-80 [refazer1]: erro ao ler contato/conexão na causa do claim vazio degrada para infra (503 provider_unavailable), retryable', async () => {
  const contactError = makeClient({
    claim: { data: [], error: null },
    messages: [{ data: SENDING_ROW, error: null }],
    contacts: [{ data: null, error: { code: 'XX000', message: 'db down' } }],
    connections: [{ data: CONNECTED_ROW, error: null }],
  });
  const connectionError = makeClient({
    claim: { data: [], error: null },
    messages: [{ data: SENDING_ROW, error: null }],
    contacts: [{ data: VALID_CONTACT_ROW, error: null }],
    connections: [{ data: null, error: { code: 'XX000', message: 'db down' } }],
  });
  for (const client of [contactError, connectionError]) {
    const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
    assertStatus(response.status, 503);
    const body = await response.json() as Row;
    assertEqual(body.code, 'provider_unavailable', 'code');
    assertEqual(body.retryable, true, 'retryable');
    assertEqual(body.ambiguous, false, 'ambiguous');
    assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
  }
});

Deno.test('PD-80 [refazer1]: contato ausente (linha não achada) com conexão ok vira code=invalid_number (422)', async () => {
  const client = makeClient({
    claim: { data: [], error: null },
    messages: [{ data: SENDING_ROW, error: null }],
    contacts: [{ data: null, error: null }],
    connections: [{ data: CONNECTED_ROW, error: null }],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 422);
  const body = await response.json() as Row;
  assertEqual(body.code, 'invalid_number', 'code');
  assertEqual(body.retryable, false, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
});

Deno.test('PD-80 [merge main/grupos]: claim vazio de mensagem de GRUPO (sem contact_id) não é classificada como número inválido nem conexão fora — 409 in_progress, sem ler contacts/whatsapp_connections', async () => {
  const groupRow: Row = {
    agent_id: 'profile-1', sender: 'agent', status: 'sending', external_id: null,
    contact_id: null, whatsapp_connection_id: null,
  };
  // contacts/connections com dados que, se lidos, produziriam OUTRO código.
  const client = emptyClaimClient(groupRow, null, { status: 'disconnected', instance_id: null });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(200, {})));
  assertStatus(response.status, 409);
  const body = await response.json() as Row;
  assertEqual(body.code, 'in_progress', 'code');
  assertEqual(body.retryable, false, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'enqueue_ai_job');
});

Deno.test('PD-80 [merge main/E15]: o handler continua entregando com o token da PRÓPRIA instância do claim (get_instance_token), nunca com a key global', async () => {
  resetInstanceTokenCache();
  const client = makeClient({ claim: { data: [{ ...CLAIM, whatsapp_instance_name: 'inst-token-test' }], error: null } });
  const baseRpc = client.rpc.bind(client);
  client.rpc = async (fn: string, args?: Row) => {
    if (fn === 'get_instance_token') {
      client.rpcCalls.push({ fn, args });
      return { data: 'token-da-instancia', error: null };
    }
    return baseRpc(fn, args);
  };
  let seenToken: unknown = 'nao-chamado';
  let seenPath = '';
  const deps = makeDeps(client, async () => jsonOf(200, { key: { id: 'wamid.provider-5' } }));
  const response = await handleMessageDeliveryRequest(postRequest(), {
    ...deps,
    evoFetch: ((_url: string, _key: string, path: string, _body: unknown, _fetcher?: unknown,
      _method?: string, _signal?: unknown, instanceToken?: string) => {
      seenToken = instanceToken;
      seenPath = path;
      return Promise.resolve(jsonOf(200, { key: { id: 'wamid.provider-5' } }));
    }) as never,
  });
  assertStatus(response.status, 200);
  assertEqual(seenToken, 'token-da-instancia', 'instanceToken repassado ao provedor');
  assertEqual(rpcArgs(client, 'get_instance_token')?.p_instance_id, 'inst-token-test', 'get_instance_token p_instance_id');
  if (!seenPath) throw new Error('evoFetch não foi chamado');
  resetInstanceTokenCache();
});

Deno.test('PD-79 [pré-DDL]: RPC mark_outbound_post_started ainda inexistente (PGRST202) não derruba o envio — entrega sem carimbo', async () => {
  resetInstanceTokenCache();
  const client = makeClient({
    claim: { data: [CLAIM], error: null },
    rpcErrors: { mark_outbound_post_started: { code: 'PGRST202', message: 'Could not find the function' } },
  });
  let provedorChamado = false;
  const deps = makeDeps(client, async () => {
    provedorChamado = true;
    return jsonOf(200, { key: { id: 'wamid.pre-ddl' } });
  });
  const response = await handleMessageDeliveryRequest(postRequest(), deps);
  assertStatus(response.status, 200);
  if (!provedorChamado) throw new Error('provedor deveria ter sido chamado sem o carimbo');
  if (!rpcCalled(client, 'complete_outbound_message')) throw new Error('envio deveria ser concluído');
  resetInstanceTokenCache();
});

Deno.test('PD-79: outro erro do carimbo (ex.: lease vencido) continua bloqueando antes do POST', async () => {
  resetInstanceTokenCache();
  const client = makeClient({
    claim: { data: [CLAIM], error: null },
    rpcErrors: { mark_outbound_post_started: { code: 'P0001', message: 'stale_claim' } },
  });
  let provedorChamado = false;
  const deps = makeDeps(client, async () => {
    provedorChamado = true;
    return jsonOf(200, { key: { id: 'wamid.nao-deveria' } });
  });
  await handleMessageDeliveryRequest(postRequest(), deps);
  if (provedorChamado) throw new Error('provedor NÃO pode ser chamado quando o carimbo falha por outro motivo');
  resetInstanceTokenCache();
});

// ── PD-79: claim vazio com POST carimbado — lease vivo x vencido ─────────────
Deno.test('PD-79: POST carimbado com lease AINDA VIVO é 409 in_progress (duplo clique durante o envio)', async () => {
  const client = makeClient({
    messages: [{ data: {
      agent_id: 'profile-1', sender: 'agent', status: 'sending', external_id: null,
      contact_id: 'contact-1', whatsapp_connection_id: 'conn-1',
      delivery_post_started_at: new Date(Date.now() - 5_000).toISOString(),
      delivery_claim_expires_at: new Date(Date.now() + 60_000).toISOString(),
    }, error: null }],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => {
    throw new Error('provider must not be called');
  }));
  assertStatus(response.status, 409);
  const body = await response.json() as Row;
  assertEqual(body.code, 'in_progress', 'code');
  assertEqual(body.ambiguous, false, 'ambiguous');
});

Deno.test('PD-79: POST carimbado com lease VENCIDO continua 502 receipt_unconfirmed (ambíguo, sem reenvio)', async () => {
  const client = makeClient({
    messages: [{ data: {
      agent_id: 'profile-1', sender: 'agent', status: 'sending', external_id: null,
      contact_id: 'contact-1', whatsapp_connection_id: 'conn-1',
      delivery_post_started_at: new Date(Date.now() - 200_000).toISOString(),
      delivery_claim_expires_at: new Date(Date.now() - 100_000).toISOString(),
    }, error: null }],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => {
    throw new Error('provider must not be called');
  }));
  assertStatus(response.status, 502);
  const body = await response.json() as Row;
  assertEqual(body.code, 'receipt_unconfirmed', 'code');
  assertEqual(body.ambiguous, true, 'ambiguous');
});

Deno.test('PD-79: 42883 no mark_outbound_post_started NÃO é tolerado (só PGRST202): nada sai, failClaim', async () => {
  resetInstanceTokenCache();
  let providerCalled = false;
  const client = makeClient({
    claim: { data: [CLAIM], error: null },
    rpcErrors: { mark_outbound_post_started: { code: '42883', message: 'function x does not exist' } },
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => {
    providerCalled = true;
    return jsonOf(200, { key: { id: 'wamid.x' } });
  }));
  assertEqual(providerCalled, false, 'provider não chamado');
  assertStatus(response.status, 503);
  assertFailClaim(client);
  resetInstanceTokenCache();
});

Deno.test('PD-79: exceção LANÇADA no mark_outbound_post_started é infra (503 provider_unavailable, retryable), não 422 media_invalid', async () => {
  resetInstanceTokenCache();
  let providerCalled = false;
  const client = makeClient({
    claim: { data: [CLAIM], error: null },
    rpcThrows: ['mark_outbound_post_started'],
  });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => {
    providerCalled = true;
    return jsonOf(200, { key: { id: 'wamid.x' } });
  }));
  assertEqual(providerCalled, false, 'provider não chamado');
  assertStatus(response.status, 503);
  const body = await response.json() as Row;
  assertEqual(body.code, 'provider_unavailable', 'code');
  assertEqual(body.retryable, true, 'retryable');
  assertEqual(body.ambiguous, false, 'ambiguous');
  assertEqual(rpcCalled(client, 'enqueue_ai_job'), false, 'sem reconciliação');
  assertFailClaim(client);
  resetInstanceTokenCache();
});

// P1-1 (auditoria Conversas 2026-11-13): message_attempts passa a ser gravada a cada tentativa.
function attemptOutcomes(client: FakeClient): string[] {
  return client.rpcCalls
    .filter((call) => call.fn === 'log_message_attempt')
    .map((call) => String(call.args?.p_outcome));
}

Deno.test('P1-1: caminho feliz grava claimed + sent em message_attempts, sem corpo do provedor', async () => {
  const client = makeClient({ claim: { data: [{ ...CLAIM, delivery_attempt_count: 2 }], error: null } });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(200, { key: { id: 'wamid.provider-3' } })));
  assertStatus(response.status, 200);
  assertEqual(attemptOutcomes(client).join(','), 'claimed,sent', 'outcomes');
  for (const call of client.rpcCalls.filter((c) => c.fn === 'log_message_attempt')) {
    assertEqual(call.args?.p_attempt_no, 2, 'attempt_no vem do claim');
    assertEqual(call.args?.p_provider_response, null, 'nunca grava o corpo do provedor');
  }
});

Deno.test('P1-1: recusa definitiva grava failed_final com código estável e status do provedor', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(400, { message: 'Number is not registered on WhatsApp' })));
  assertEqual(attemptOutcomes(client).join(','), 'claimed,failed_final', 'outcomes');
  const final = client.rpcCalls.find((c) => c.fn === 'log_message_attempt' && c.args?.p_outcome === 'failed_final');
  assertEqual(final?.args?.p_error_code, 'invalid_number', 'error_code');
  assertEqual(final?.args?.p_provider_status, 400, 'provider_status');
  assertEqual(final?.args?.p_attempt_no, 1, 'attempt_no padrão 1');
});

Deno.test('P1-1: 5xx (ambíguo) grava failed_retryable, nunca failed_final', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null } });
  await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () => jsonOf(502, { message: 'bad gateway' })));
  assertEqual(attemptOutcomes(client).join(','), 'claimed,failed_retryable', 'outcomes');
});

Deno.test('P1-1: falha ao gravar a tentativa não derruba o envio', async () => {
  const client = makeClient({ claim: { data: [CLAIM], error: null }, rpcThrows: ['log_message_attempt'] });
  const response = await handleMessageDeliveryRequest(postRequest(), makeDeps(client, async () =>
    jsonOf(200, { key: { id: 'wamid.provider-4' } })));
  assertStatus(response.status, 200);
});

// ── Endereço de anexo: formato exato e pasta do contato, de novo antes de assinar ──
const CONTATO_DA_CONVERSA = 'c0000000-0000-0000-0000-000000000001';
const OUTRO_CONTATO = 'c0000000-0000-0000-0000-000000000002';

async function enviaAnexo(caminho: string, cfg: { contatoVisivel?: boolean; rpcErrors?: Record<string, { code?: string }> } = {}) {
  const claim = {
    ...CLAIM, contact_id: CONTATO_DA_CONVERSA, message_type: 'image',
    media_url: `https://supabase.invalid/storage/v1/object/public/whatsapp-media/${caminho}`,
  };
  const client = makeClient({ claim: { data: [claim], error: null }, ...cfg });
  const assinados: string[] = [];
  (client as unknown as Row).storage = {
    from: () => ({
      createSignedUrl: async (path: string) => {
        assinados.push(path);
        return { data: { signedUrl: `https://supabase.invalid/assinado/${path}` }, error: null };
      },
    }),
  };
  let enviou = false;
  const response = await handleMessageDeliveryRequest(postRequest(), {
    ...makeDeps(client, async () => { enviou = true; return jsonOf(200, { key: { id: 'wa-1' } }); }),
    requireEnv: (name: string) => (name === 'EVOLUTION_API_URL' ? 'https://evolution.invalid' : 'https://supabase.invalid'),
  });
  return { status: response.status, corpo: await response.json() as Row, assinados, enviou, client };
}

Deno.test('anexo da pasta do próprio contato sai sem consulta a mais', async () => {
  const r = await enviaAnexo(`${CONTATO_DA_CONVERSA}/image/a.png`);
  assertEqual(r.status, 200, 'status');
  assertEqual(r.enviou, true, 'enviou');
  assertEqual(rpcCalled(r.client, 'is_contact_visible_to_user'), false, 'consulta de visibilidade');
});

Deno.test('anexo da pasta de outro contato só sai se a pessoa atende esse contato', async () => {
  const atende = await enviaAnexo(`${OUTRO_CONTATO}/image/a.png`, { contatoVisivel: true });
  assertEqual(atende.status, 200, 'atende: status');
  assertEqual(rpcArgs(atende.client, 'is_contact_visible_to_user')?._contact_id, OUTRO_CONTATO, 'contato conferido');
  assertEqual(rpcArgs(atende.client, 'is_contact_visible_to_user')?._user_id, 'user-1', 'pessoa conferida');

  const naoAtende = await enviaAnexo(`${OUTRO_CONTATO}/image/a.png`);
  assertEqual(naoAtende.status, 422, 'não atende: status');
  assertEqual(naoAtende.corpo.code, 'media_invalid', 'não atende: code');
  assertEqual(naoAtende.assinados.length, 0, 'não atende: assinou');
  assertEqual(naoAtende.enviou, false, 'não atende: enviou');
  assertFailClaim(naoAtende.client);
});

Deno.test('anexo fora do formato não é assinado nem enviado', async () => {
  const r = await enviaAnexo(`${CONTATO_DA_CONVERSA}/image/a b.png`);
  assertEqual(r.status, 422, 'status');
  assertEqual(r.corpo.code, 'media_invalid', 'code');
  assertEqual(r.assinados.length, 0, 'assinou');
  assertEqual(r.enviou, false, 'enviou');
});

Deno.test('falha ao conferir o contato do anexo é infra: nada sai e pode tentar de novo', async () => {
  const r = await enviaAnexo(`${OUTRO_CONTATO}/image/a.png`, { rpcErrors: { is_contact_visible_to_user: { code: '57014' } } });
  assertEqual(r.status, 503, 'status');
  assertEqual(r.corpo.retryable, true, 'retryable');
  assertEqual(r.assinados.length, 0, 'assinou');
  assertEqual(r.enviou, false, 'enviou');
});
