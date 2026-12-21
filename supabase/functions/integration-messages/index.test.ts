/**
 * Contrato executavel da edge integration-messages.
 *
 * Motivo de existir: o Lalamove V2 ja tem cliente Zapp (`_shared/channels/zapp.ts`)
 * apontando para `{ZAPP_API_URL}/messages/send-text`, e a regra do dono manda
 * TODA mensagem aos colaboradores da Promo (contato e grupo de trabalho) sair
 * pelo Zapp Web V2. Este teste prende esse contrato e o que mudou por dentro:
 * o envio passou a entrar na FILA CANONICA do inbox (`enqueue_integration_*`),
 * ganhou idempotencia persistida e pode usar chave por cliente (`zk_live_`).
 *
 * Roda offline: client, upload e despacho entram por `deps`; sem rede, banco,
 * env ou relogio real.
 *
 * Comando: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read <este arquivo>
 */
import {
  type EdgeClient,
  type EdgeDeps,
  fail,
  handleIntegrationMessagesRequest,
} from "./index.ts";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const KEY = "zik_test_secret_1234567890";
const CLIENT_KEY = "zk_live_teste1234567890abcdef";
const PEPPER = "pepper-de-teste";
const CONTACT_ID = "11111111-1111-4111-8111-111111111111";
const GROUP_ID = "22222222-2222-4222-8222-222222222222";
const MESSAGE_ID = "33333333-3333-4333-8333-333333333333";
const REQUEST_ID = "44444444-4444-4444-8444-444444444444";
const GROUP_JID = "120363041234567890@g.us";

interface RpcCall {
  fn: string;
  args: Record<string, unknown>;
}

interface Harness {
  deps: EdgeDeps;
  rpcCalls: RpcCall[];
  delivered: { messageId: string; agentUserId: string }[];
  uploads: { bytes: number; mimeType: string }[];
  /** Respostas por idempotency key, para simular replay. */
  seen: Map<string, { request_id: string; message_id: string | null; status: string }>;
}

interface HarnessOptions {
  /** "legacy" aceita o Bearer antigo; "client-key" aceita zk_live_ de um cliente. */
  mode?: "legacy" | "client-key";
  deliverOk?: boolean;
  failEnqueue?: string;
  /** Primeira chamada cria; as seguintes respondem replay idempotente. */
  replayAfterFirst?: boolean;
  /** `contacts.email` -> telefone; `null` = colaborador sem numero no Zapp. */
  collaborators?: Record<string, string | null>;
  /** Grupos que o Zapp conhece (`action: "list"` e busca por nome). */
  groupsList?: { id: string; name: string; group_id: string }[];
  /** Simula falha da RPC do ledger de client_message_id. */
  ledgerFail?: boolean;
  /** Linhas pre-existentes no ledger (chave = client_message_id). */
  ledgerSeed?: Record<string, { id: string; status: string; created_at: number; provider_message_id: string | null }>;
}

function makeHarness(options: HarnessOptions = {}): Harness {
  const mode = options.mode ?? "legacy";
  const rpcCalls: RpcCall[] = [];
  const delivered: Harness["delivered"] = [];
  const uploads: Harness["uploads"] = [];
  const seen = new Map<string, { request_id: string; message_id: string | null; status: string }>();
  const ledger = new Map<string, { id: string; status: string; created_at: number; provider_message_id: string | null }>(
    Object.entries(options.ledgerSeed ?? {}),
  );
  let ledgerSeq = 0;

  const depsNow = () => Date.parse("2026-12-15T02:00:00.000Z");
  const connection = { instance_id: "promo-principal", status: "connected" };
  const group = { id: GROUP_ID, name: "TI Promo", whatsapp_connection_id: null };
  const collaborators = options.collaborators ?? {};
  const groupsList = options.groupsList ?? [{ id: GROUP_ID, name: "TI Promo", group_id: GROUP_JID }];

  const client = {
    // deno-lint-ignore require-await -- o contrato usa Promise; o harness é síncrono
    rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      rpcCalls.push({ fn, args });
      const isClientKey = String(args.p_key_hash ?? "") !== "";
      const authorized = mode === "legacy" ? !isClientKey : isClientKey;
      if (fn === "integration_authorize_key" || fn === "integration_client_by_slug") {
        if (!authorized) return { data: [], error: null };
        return {
          data: [{
            client_id: "55555555-5555-4555-8555-555555555555",
            slug: mode === "legacy" ? "legacy-bearer" : "lalamove",
            agent_user_id: "66666666-6666-4666-8666-666666666666",
            agent_profile_id: "77777777-7777-4777-8777-777777777777",
            allowed_channels: ["whatsapp"],
            rate_limit_per_minute: 600,
            default_whatsapp_connection_id: null,
          }],
          error: null,
        };
      }
      if (fn === "integration_find_or_create_contact") return { data: CONTACT_ID, error: null };
      if (fn === "integration_begin_request") {
        const key = String(args.p_idempotency_key);
        const previous = seen.get(key);
        if (previous && options.replayAfterFirst) {
          return { data: { ...previous, idempotent: true }, error: null };
        }
        if (previous) {
          return { data: null, error: { message: "idempotency_conflict" } };
        }
        const entry = { request_id: REQUEST_ID, message_id: MESSAGE_ID, status: "accepted" };
        seen.set(key, entry);
        return { data: { ...entry, idempotent: false }, error: null };
      }
      if (
        fn === "enqueue_integration_outbound_message" ||
        fn === "enqueue_integration_group_outbound_message"
      ) {
        if (options.failEnqueue) return { data: null, error: { message: options.failEnqueue } };
        return { data: { id: MESSAGE_ID }, error: null };
      }
      if (fn === "integration_finish_request") return { data: { status: "accepted" }, error: null };
      if (fn === "integration_message_claim") {
        if (options.ledgerFail) {
          return { data: null, error: { message: "relation does not exist" } };
        }
        const cid = String(args.p_client_message_id ?? "").trim();
        const nowMs = (depsNow ?? (() => Date.parse("2026-12-15T02:00:00.000Z")))();
        const atual = ledger.get(cid);
        if (!atual) {
          const id = `claim-${++ledgerSeq}`;
          ledger.set(cid, { id, status: "sending", created_at: nowMs, provider_message_id: null });
          return { data: [{ claim_id: id, outcome: "claimed", provider_message_id: null }], error: null };
        }
        if (atual.status === "sent") {
          return { data: [{ claim_id: atual.id, outcome: "sent", provider_message_id: atual.provider_message_id }], error: null };
        }
        if (atual.status === "sending" && nowMs - atual.created_at <= 5 * 60_000) {
          return { data: [{ claim_id: atual.id, outcome: "in_flight", provider_message_id: null }], error: null };
        }
        atual.status = "sending";
        atual.created_at = nowMs;
        atual.provider_message_id = null;
        return { data: [{ claim_id: atual.id, outcome: "claimed", provider_message_id: null }], error: null };
      }
      if (fn === "integration_message_settle") {
        for (const linha of ledger.values()) {
          if (linha.id !== args.p_claim_id) continue;
          linha.status = String(args.p_status ?? "");
          linha.provider_message_id = (args.p_provider_message_id as string | null) ?? null;
        }
        return { data: null, error: null };
      }
      return { data: null, error: null };
    },
    from: (table: string) => ({
      select: (_columns: string) => ({
        eq: (column: string, value: string) => ({
          maybeSingle: () => ({
            data: table === "whatsapp_groups"
              ? column === "name"
                ? (() => {
                  const found = groupsList.find((row) => row.name === value);
                  return found
                    ? { id: found.id, name: found.name, whatsapp_connection_id: null }
                    : null;
                })()
                : (value === GROUP_JID ? group : null)
              : table === "contacts"
              ? ((value in collaborators) ? { phone: collaborators[value] } : null)
              : connection,
            error: null,
          }),
          limit: (_n: number) => ({ maybeSingle: () => ({ data: connection, error: null }) }),
        }),
        limit: (_n: number) => Promise.resolve({ data: groupsList, error: null }),
      }),
    }),
  } as unknown as EdgeClient;

  const deps: EdgeDeps = {
    client,
    integrationKey: mode === "legacy" ? KEY : null,
    keyPepper: PEPPER,
    enabled: true,
    evolutionUrl: "https://evolution.example.com",
    evolutionKey: "global-evolution-key",
    deliver: (messageId, agentUserId) => {
      delivered.push({ messageId, agentUserId });
      return Promise.resolve({ ok: options.deliverOk ?? true });
    },
    uploadMedia: (bytes, mimeType) => {
      uploads.push({ bytes: bytes.byteLength, mimeType });
      return Promise.resolve("https://storage.example.com/whatsapp-media/integration/x.jpg");
    },
    now: () => new Date("2026-12-15T02:00:00.000Z"),
  };

  return { deps, rpcCalls, delivered, uploads, seen };
}

function post(
  path: string,
  body: unknown,
  auth: { key?: string | null; clientKey?: string | null; idempotency?: string } = {},
): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth.clientKey) headers["x-zapp-key"] = auth.clientKey;
  else if (auth.key !== null) headers.Authorization = `Bearer ${auth.key ?? KEY}`;
  if (auth.idempotency) headers["Idempotency-Key"] = auth.idempotency;
  return new Request(`https://zapp.example.com/functions/v1/integration-messages${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

async function bodyOf(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

function codeOf(body: Record<string, unknown>): unknown {
  return (body.error as Record<string, unknown> | undefined)?.code;
}

Deno.test("401 sem credencial, com credencial errada e sem secret configurado", async () => {
  const { deps, rpcCalls, delivered } = makeHarness();
  const semKey = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511999999999", text: "oi" }, { key: null }),
    deps,
  );
  assert(semKey.status === 401, `sem header deveria ser 401, veio ${semKey.status}`);

  const errada = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511999999999", text: "oi" }, { key: "zik_outra" }),
    deps,
  );
  assert(errada.status === 401, `chave errada deveria ser 401, veio ${errada.status}`);

  const semConfig = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511999999999", text: "oi" }, { key: "" }),
    { ...deps, integrationKey: null },
  );
  assert(semConfig.status === 401, `sem secret configurado deveria ser 401, veio ${semConfig.status}`);
  assert(rpcCalls.length === 0, "credencial invalida nao pode tocar no banco");
  assert(delivered.length === 0, "credencial invalida nao pode enfileirar");
});

Deno.test("colaborador: enfileira na fila canonica e despacha com a identidade tecnica", async () => {
  const { deps, rpcCalls, delivered } = makeHarness();
  const res = await handleIntegrationMessagesRequest(
    post(
      "/messages/send-text",
      { number: "+55 (11) 98888-7777", text: "Bom dia", client_message_id: "cid-1" },
      { idempotency: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
    ),
    deps,
  );
  assert(res.status === 202, `aceito deveria ser 202, veio ${res.status}`);
  const body = await bodyOf(res);
  assert(body.message_id === MESSAGE_ID, `message_id inesperado: ${String(body.message_id)}`);
  assert(body.status === "queued", `status inesperado: ${String(body.status)}`);
  assert(body.dispatched === true, "mensagem enfileirada precisa ser despachada");

  const contactCall = rpcCalls.find((c) => c.fn === "integration_find_or_create_contact");
  assert(contactCall, "contato precisa ser resolvido no banco, nao na memoria");
  const phone = String(contactCall.args.p_phone).replace(/\D/g, "");
  assert(phone === "5511988887777", `telefone nao normalizado: ${String(contactCall.args.p_phone)}`);

  const enqueue = rpcCalls.find((c) => c.fn === "enqueue_integration_outbound_message");
  assert(enqueue, "envio de contato precisa passar pela fila canonica");
  assert(enqueue.args.p_contact_id === CONTACT_ID, "contato errado na fila");
  assert(enqueue.args.p_content === "Bom dia", "texto perdido");
  assert(
    delivered[0]?.messageId === MESSAGE_ID,
    `despacho deveria usar a mensagem enfileirada: ${JSON.stringify(delivered)}`,
  );
  assert(
    delivered[0]?.agentUserId === "66666666-6666-4666-8666-666666666666",
    "despacho precisa acontecer como a identidade tecnica do cliente",
  );
});

Deno.test("grupo de trabalho: JID @g.us resolvido para o grupo real do Zapp", async () => {
  const { deps, rpcCalls } = makeHarness();
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: GROUP_JID, text: "Reuniao as 9h" }),
    deps,
  );
  assert(res.status === 202, `grupo deveria ser aceito, veio ${res.status}`);
  const enqueue = rpcCalls.find((c) => c.fn === "enqueue_integration_group_outbound_message");
  assert(enqueue, "grupo precisa passar pela fila canonica de grupo");
  assert(enqueue.args.p_group_id === GROUP_ID, `grupo errado: ${String(enqueue.args.p_group_id)}`);
  assert(
    !rpcCalls.some((c) => c.fn === "enqueue_integration_outbound_message"),
    "grupo nao pode cair no enfileiramento de contato",
  );
});

Deno.test("grupo desconhecido responde 404 sem enfileirar", async () => {
  const { deps, rpcCalls } = makeHarness();
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "120363999999999999@g.us", text: "oi" }),
    deps,
  );
  assert(res.status === 404, `grupo inexistente deveria ser 404, veio ${res.status}`);
  assert(codeOf(await bodyOf(res)) === "message_group_not_found", "codigo esperado message_group_not_found");
  assert(!rpcCalls.some((c) => c.fn.startsWith("enqueue_")), "grupo inexistente nao pode enfileirar");
});

Deno.test("Idempotency-Key repetida nao duplica e devolve o pedido original", async () => {
  const { deps, rpcCalls } = makeHarness({ replayAfterFirst: true });
  const idem = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const first = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "oi" }, { idempotency: idem }),
    deps,
  );
  const second = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "oi" }, { idempotency: idem }),
    deps,
  );
  assert(first.status === 202 && second.status === 202, "replay precisa ser 202 nos dois");
  const replay = await bodyOf(second);
  assert(replay.idempotent === true, "segunda chamada precisa ser marcada como idempotente");
  assert(replay.request_id === REQUEST_ID, "replay precisa devolver o mesmo pedido");
  assert(
    rpcCalls.filter((c) => c.fn.startsWith("enqueue_")).length === 1,
    "replay nao pode enfileirar a mensagem de novo",
  );
});

Deno.test("Idempotency-Key reutilizada com outro conteudo vira 409", async () => {
  const { deps } = makeHarness();
  const idem = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const first = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "oi" }, { idempotency: idem }),
    deps,
  );
  assert(first.status === 202, `primeira chamada deveria ser 202, veio ${first.status}`);
  const conflict = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "outro texto" }, { idempotency: idem }),
    deps,
  );
  assert(conflict.status === 409, `conflito deveria ser 409, veio ${conflict.status}`);
  assert(codeOf(await bodyOf(conflict)) === "idempotency_conflict", "codigo esperado idempotency_conflict");
});

Deno.test("numero invalido e 400 invalid_number sem tocar no banco", async () => {
  const { deps, rpcCalls } = makeHarness();
  for (const numero of ["", "123", "abc", "5511999999999@c.us", "551198888777766665555"]) {
    const res = await handleIntegrationMessagesRequest(
      post("/messages/send-text", { number: numero, text: "oi" }),
      deps,
    );
    assert(res.status === 400, `"${numero}" deveria ser 400, veio ${res.status}`);
    assert(codeOf(await bodyOf(res)) === "invalid_number", `codigo esperado invalid_number para "${numero}"`);
  }
  assert(rpcCalls.length === 0, "numero invalido nao pode chegar ao banco");
});

Deno.test("expires_at vencido vira 410 expired antes do envio", async () => {
  const { deps, rpcCalls } = makeHarness();
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", {
      number: "5511999999999",
      text: "alerta",
      expires_at: "2026-12-15T01:59:59.000Z",
    }),
    deps,
  );
  assert(res.status === 410, `vencido deveria ser 410, veio ${res.status}`);
  assert(codeOf(await bodyOf(res)) === "expired", "codigo esperado expired");
  assert(rpcCalls.length === 0, "mensagem vencida nao pode sair");
});

Deno.test("falha do despacho mantem 202 com dispatched=false (a fila e a verdade)", async () => {
  const { deps } = makeHarness({ deliverOk: false });
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "oi" }),
    deps,
  );
  assert(res.status === 202, `fila aceitou, resposta precisa ser 202, veio ${res.status}`);
  const body = await bodyOf(res);
  assert(body.dispatched === false, "o chamador precisa saber que nao houve despacho imediato");
});

Deno.test("erros do banco viram codigo estavel, sem vazar mensagem SQL", async () => {
  const casos: [string, number, string][] = [
    ["recipient_suppressed", 422, "recipient_suppressed"],
    ["no_connected_whatsapp_connection", 503, "instance_unavailable"],
    ["integration_client_inactive", 502, "delivery_failed"],
  ];
  for (const [sqlError, expectedStatus, expectedCode] of casos) {
    const { deps } = makeHarness({ failEnqueue: sqlError });
    const res = await handleIntegrationMessagesRequest(
      post("/messages/send-text", { number: "5511988887777", text: "oi" }),
      deps,
    );
    assert(res.status === expectedStatus, `${sqlError} deveria ser ${expectedStatus}, veio ${res.status}`);
    const raw = JSON.stringify(await bodyOf(res));
    assert(raw.includes(expectedCode), `${sqlError} deveria virar ${expectedCode}`);
    assert(!raw.includes("P0001"), "codigo SQL nao pode vazar para a integracao");
  }
});

Deno.test("chave por cliente (zk_live_) autoriza sem precisar do segredo unico", async () => {
  const { deps, rpcCalls } = makeHarness({ mode: "client-key" });
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "oi" }, { clientKey: CLIENT_KEY, key: null }),
    deps,
  );
  assert(res.status === 202, `chave de cliente deveria autorizar, veio ${res.status}`);
  const authorize = rpcCalls.find((c) => c.fn === "integration_authorize_key");
  assert(authorize, "chave zk_ precisa ser conferida pelo hash no banco");
  assert(
    /^[0-9a-f]{64}$/.test(String(authorize.args.p_key_hash)),
    "o banco so pode receber o hash HMAC da chave",
  );
  assert(
    !JSON.stringify(rpcCalls).includes(CLIENT_KEY),
    "a chave em texto puro nunca pode chegar ao banco",
  );
});

Deno.test("kill switch responde 503 disabled e health continua respondendo", async () => {
  const { deps, rpcCalls } = makeHarness();
  const desligado = { ...deps, enabled: false };
  const envio = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "oi" }),
    desligado,
  );
  assert(envio.status === 503, `desligado deveria ser 503, veio ${envio.status}`);
  assert(codeOf(await bodyOf(envio)) === "disabled", "codigo esperado disabled");
  assert(rpcCalls.length === 0, "kill switch precisa agir antes do banco");

  const health = await handleIntegrationMessagesRequest(
    new Request("https://zapp.example.com/functions/v1/integration-messages/health", {
      method: "GET",
      headers: { Authorization: `Bearer ${KEY}` },
    }),
    desligado,
  );
  assert(health.status === 200, `health deveria continuar 200, veio ${health.status}`);
  const body = await bodyOf(health);
  assert(body.connection === "connected", `estado inesperado: ${String(body.connection)}`);
  assert(body.send_enabled === false, "health precisa anunciar o kill switch");
});

Deno.test("send-media sobe a imagem para o Storage e enfileira como imagem", async () => {
  const { deps, rpcCalls, uploads } = makeHarness();
  const ok = await handleIntegrationMessagesRequest(
    post("/messages/send-media", {
      number: "5511988887777",
      mediatype: "image",
      mimetype: "image/jpeg",
      media: "data:image/jpeg;base64,ZmFrZS1qcGVn",
      caption: "Comprovante",
    }),
    deps,
  );
  assert(ok.status === 202, `midia valida deveria ser 202, veio ${ok.status}`);
  assert(uploads.length === 1 && uploads[0].mimeType === "image/jpeg", "imagem precisa subir para o Storage");
  const enqueue = rpcCalls.find((c) => c.fn === "enqueue_integration_outbound_message");
  assert(enqueue, "midia precisa passar pela fila canonica");
  assert(enqueue.args.p_message_type === "image", `tipo errado: ${String(enqueue.args.p_message_type)}`);
  assert(enqueue.args.p_caption === "Comprovante", "legenda perdida");
  assert(
    String(enqueue.args.p_media_url).startsWith("https://"),
    "a fila precisa receber URL, nao base64",
  );

  const invalida = await handleIntegrationMessagesRequest(
    post("/messages/send-media", {
      number: "5511988887777",
      mimetype: "application/pdf",
      media: "data:application/pdf;base64,ZmFrZQ==",
    }),
    deps,
  );
  assert(invalida.status === 422, `mimetype invalido deveria ser 422, veio ${invalida.status}`);
  assert(codeOf(await bodyOf(invalida)) === "media_invalid", "codigo esperado media_invalid");
  assert(uploads.length === 1, "midia invalida nao pode subir");
});

Deno.test("send-media aceita o formato publicado: base64 puro + mimetype", async () => {
  const { deps, rpcCalls, uploads } = makeHarness();
  const aceito = await handleIntegrationMessagesRequest(
    post("/messages/send-media", {
      number: "5511988887777",
      mimetype: "image/png",
      media: "ZmFrZS1wbmc=",
      caption: "Rota do dia",
    }),
    deps,
  );
  assert(aceito.status === 202, `base64 puro deveria ser 202, veio ${aceito.status}`);
  assert(uploads.length === 1 && uploads[0].mimeType === "image/png", "mimetype do corpo precisa ser respeitado");
  const enqueue = rpcCalls.find((c) => c.fn === "enqueue_integration_outbound_message");
  assert(enqueue && enqueue.args.p_caption === "Rota do dia", "legenda perdida no formato publicado");

  const semMimetype = await handleIntegrationMessagesRequest(
    post("/messages/send-media", { number: "5511988887777", media: "ZmFrZS1wbmc=" }),
    deps,
  );
  assert(
    semMimetype.status === 422,
    `base64 sem mimetype nao pode passar como jpeg por acidente, veio ${semMimetype.status}`,
  );

  const divergente = await handleIntegrationMessagesRequest(
    post("/messages/send-media", {
      number: "5511988887777",
      mimetype: "image/png",
      media: "data:image/jpeg;base64,ZmFrZS1qcGVn",
    }),
    deps,
  );
  assert(divergente.status === 422, `mimetype divergente do data URI deveria ser 422, veio ${divergente.status}`);

  const lixo = await handleIntegrationMessagesRequest(
    post("/messages/send-media", { number: "5511988887777", mimetype: "image/png", media: "nao-e-base64!!" }),
    deps,
  );
  assert(lixo.status === 422, `base64 invalido deveria ser 422, veio ${lixo.status}`);
  assert(uploads.length === 1, "conteudo invalido nao pode subir");
});

Deno.test("health responde estado da conexao e rota desconhecida 404", async () => {
  const { deps } = makeHarness();
  const health = await handleIntegrationMessagesRequest(
    new Request("https://zapp.example.com/functions/v1/integration-messages/health", {
      method: "GET",
      headers: { Authorization: `Bearer ${KEY}` },
    }),
    deps,
  );
  assert(health.status === 200, `health deveria ser 200, veio ${health.status}`);
  const body = await bodyOf(health);
  assert(body.provider === "evolution", "provider inesperado");
  assert(body.pending === 0, `pending precisa existir (contrato publicado), veio ${String(body.pending)}`);

  const naoExiste = await handleIntegrationMessagesRequest(
    post("/messages/send-video", { number: "5511999999999" }),
    deps,
  );
  assert(naoExiste.status === 404, `rota inexistente deveria ser 404, veio ${naoExiste.status}`);
});

Deno.test("toda resposta de erro do contrato sai em JSON com codigo", async () => {
  const res = fail("recipient_suppressed", new Request("https://zapp.example.com/x"));
  assert(res.status === 422, `status esperado 422, veio ${res.status}`);
  assert(codeOf(await bodyOf(res)) === "recipient_suppressed", "codigo perdido na resposta");
});
/* ------------------------------------------------------------------ *
 * Contrato "projeto/audiencia" (`/external-send-message`)
 * Usado por Supply, Singu, DP, Loggi e Brindes: a mesma assinatura da
 * `external-send-message`, servida por esta edge para nao abrir uma
 * segunda porta de envio.
 * ------------------------------------------------------------------ */

const COLLAB_EMAIL = "fulano@promobrindes.com.br";
const COLLAB_PHONE = "5511988887777";

function projectBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    action: "send",
    project: "lalamove",
    audience: "collaborator",
    text: "Bom dia",
    request_id: "req-1",
    recipients: [{ email: COLLAB_EMAIL }],
    ...overrides,
  };
}

Deno.test("project/audience: projeto diferente do cliente e 403 e nao toca no banco", async () => {
  const { deps, rpcCalls } = makeHarness({
    mode: "client-key",
    collaborators: { [COLLAB_EMAIL]: COLLAB_PHONE },
  });
  const res = await handleIntegrationMessagesRequest(
    post("/external-send-message", projectBody({ project: "promo_supply" }), { clientKey: CLIENT_KEY }),
    deps,
  );
  assert(res.status === 403, `projeto de outro sistema deveria ser 403, veio ${res.status}`);
  assert(codeOf(await bodyOf(res)) === "project_not_allowed", "codigo errado");
  assert(!rpcCalls.some((call) => call.fn === "integration_begin_request"), "nao pode abrir pedido");
});

Deno.test("project/audience: colaborador sem telefone no Zapp vira recipient_unresolved", async () => {
  const { deps, delivered } = makeHarness({
    mode: "client-key",
    collaborators: { "semnumero@promobrindes.com.br": null },
  });
  const res = await handleIntegrationMessagesRequest(
    post(
      "/external-send-message",
      projectBody({ recipients: [{ email: "semnumero@promobrindes.com.br" }] }),
      { clientKey: CLIENT_KEY },
    ),
    deps,
  );
  const body = await bodyOf(res);
  assert(res.status === 200, `lote com falha parcial responde 200, veio ${res.status}`);
  assert(body.ok === false, "ok precisa ser false quando algum destinatario falha");
  assert(body.failed === 1 && body.delivered === 0, `contadores errados: ${JSON.stringify(body)}`);
  const results = body.results as Record<string, unknown>[];
  assert(results[0].error_code === "recipient_unresolved", `codigo errado: ${JSON.stringify(results[0])}`);
  assert(delivered.length === 0, "nada pode ser despachado");
});

Deno.test("project/audience: grupo por nome so sai se o Zapp conhecer o grupo", async () => {
  const { deps, delivered } = makeHarness({ mode: "client-key" });

  const ok = await handleIntegrationMessagesRequest(
    post(
      "/external-send-message",
      projectBody({ audience: "group", recipients: [], group_keys: ["TI Promo"] }),
      { clientKey: CLIENT_KEY },
    ),
    deps,
  );
  const okBody = await bodyOf(ok);
  assert(okBody.delivered === 1, `grupo conhecido deveria enfileirar: ${JSON.stringify(okBody)}`);
  assert(delivered.length === 1, "despacho in-process esperado");

  const falha = await handleIntegrationMessagesRequest(
    post(
      "/external-send-message",
      projectBody({ audience: "group", recipients: [], group_keys: ["Grupo Fantasma"] }),
      { clientKey: CLIENT_KEY },
    ),
    deps,
  );
  const falhaBody = await bodyOf(falha);
  assert(falhaBody.failed === 1, `grupo inexistente deveria falhar: ${JSON.stringify(falhaBody)}`);
  assert(
    (falhaBody.results as Record<string, unknown>[])[0].error_code === "recipient_unresolved",
    "grupo inexistente precisa ser recipient_unresolved",
  );
});

Deno.test("project/audience: retry com o mesmo request_id nao duplica mensagem", async () => {
  const { deps, delivered, rpcCalls } = makeHarness({
    mode: "client-key",
    collaborators: { [COLLAB_EMAIL]: COLLAB_PHONE },
    replayAfterFirst: true,
  });
  const body = projectBody({ recipients: [{ phone: COLLAB_PHONE }] });

  const primeira = await bodyOf(
    await handleIntegrationMessagesRequest(
      post("/external-send-message", body, { clientKey: CLIENT_KEY }),
      deps,
    ),
  );
  assert(primeira.delivered === 1, `primeira chamada deveria entregar: ${JSON.stringify(primeira)}`);

  const segunda = await bodyOf(
    await handleIntegrationMessagesRequest(
      post("/external-send-message", body, { clientKey: CLIENT_KEY }),
      deps,
    ),
  );
  assert(segunda.duplicate === 1, `replay deveria ser duplicate: ${JSON.stringify(segunda)}`);
  assert(segunda.delivered === 0, "replay nao pode entregar de novo");
  assert(delivered.length === 1, `despacho duplicado: ${delivered.length}`);
  const enqueues = rpcCalls.filter((call) => call.fn.startsWith("enqueue_integration_"));
  assert(enqueues.length === 1, `fila tocada ${enqueues.length} vezes`);
});

Deno.test("project/audience: dry_run valida os destinatarios sem enfileirar", async () => {
  const { deps, delivered, rpcCalls } = makeHarness({
    mode: "client-key",
    collaborators: { [COLLAB_EMAIL]: COLLAB_PHONE },
  });
  const body = await bodyOf(
    await handleIntegrationMessagesRequest(
      post(
        "/external-send-message",
        projectBody({ dry_run: true, recipients: [{ email: COLLAB_EMAIL }, { email: "semnumero@promobrindes.com.br" }] }),
        { clientKey: CLIENT_KEY },
      ),
      deps,
    ),
  );
  assert(body.dry_run === true, "dry_run precisa voltar na resposta");
  const results = body.results as Record<string, unknown>[];
  assert(results.some((row) => row.status === "dry_run"), `destinatario valido deveria ser dry_run: ${JSON.stringify(results)}`);
  assert(results.some((row) => row.status === "failed"), "destinatario invalido continua failed");
  assert(delivered.length === 0, "dry_run nao despacha");
  assert(!rpcCalls.some((call) => call.fn === "integration_begin_request"), "dry_run nao abre pedido");
});

Deno.test("project/audience: x-cron-secret autentica como o segredo unico antigo", async () => {
  const { deps, delivered } = makeHarness({
    mode: "legacy",
    collaborators: { [COLLAB_EMAIL]: COLLAB_PHONE },
  });
  const res = await handleIntegrationMessagesRequest(
    new Request(
      "https://zapp.example.com/functions/v1/integration-messages/external-send-message",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-cron-secret": KEY },
        body: JSON.stringify(projectBody({ project: "legacy-bearer" })),
      },
    ),
    deps,
  );
  assert(res.status === 200, `x-cron-secret deveria autorizar, veio ${res.status}`);
  assert((await bodyOf(res)).delivered === 1, "mensagem nao enfileirada");
  assert(delivered.length === 1, "despacho esperado");
});

Deno.test("project/audience: action list devolve os grupos do Zapp", async () => {
  const { deps } = makeHarness({ mode: "client-key" });
  const res = await handleIntegrationMessagesRequest(
    new Request(
      "https://zapp.example.com/functions/v1/integration-messages/external-send-message",
      { method: "GET", headers: { "x-zapp-key": CLIENT_KEY } },
    ),
    deps,
  );
  const body = await bodyOf(res);
  assert(res.status === 200, `list deveria responder 200, veio ${res.status}`);
  assert(body.count === 1, `count errado: ${JSON.stringify(body)}`);
  const groups = body.groups as Record<string, unknown>[];
  assert(groups[0].name === "TI Promo", "nome do grupo perdido");
});

Deno.test("project/audience: sync_collaborators nao e responsabilidade da porta de envio", async () => {
  const { deps } = makeHarness({ mode: "client-key" });
  const res = await handleIntegrationMessagesRequest(
    post("/external-send-message", projectBody({ action: "sync_collaborators" }), { clientKey: CLIENT_KEY }),
    deps,
  );
  assert(res.status === 501, `acao fora de escopo deveria ser 501, veio ${res.status}`);
  assert(codeOf(await bodyOf(res)) === "action_not_implemented", "codigo errado");
});

Deno.test("retry com o mesmo client_message_id nao reenvia: 202 idempotent com o id da 1a entrega", async () => {
  const { deps, rpcCalls, delivered } = makeHarness();
  const corpo = {
    number: "5511988887777",
    text: "pedido a caminho",
    client_message_id: "lalamove-abc-1",
  };

  const primeira = await handleIntegrationMessagesRequest(post("/messages/send-text", corpo), deps);
  const b1 = await bodyOf(primeira);
  assert(primeira.status === 202, `1a chamada deveria ser 202, veio ${primeira.status}`);
  assert(b1.idempotent === false, "1a entrega nao e replay");
  assert(b1.message_id === MESSAGE_ID, `message_id esperado, veio ${String(b1.message_id)}`);

  const retry = await handleIntegrationMessagesRequest(post("/messages/send-text", corpo), deps);
  const b2 = await bodyOf(retry);
  assert(retry.status === 202, `retry deveria ser 202, veio ${retry.status}`);
  assert(b2.idempotent === true, "retry tem de vir marcado como idempotente");
  assert(b2.message_id === MESSAGE_ID, `retry devolve o id da 1a entrega, veio ${String(b2.message_id)}`);
  assert(
    rpcCalls.filter((c) => c.fn.startsWith("enqueue_")).length === 1,
    "retry NAO pode enfileirar de novo",
  );
  assert(delivered.length === 1, `retry NAO pode despachar de novo; houve ${delivered.length}`);
});

Deno.test("envio em curso com o mesmo client_message_id responde 409 duplicate, sem reenviar", async () => {
  const { deps, rpcCalls } = makeHarness({
    ledgerSeed: {
      "em-voo-1": { id: "claim-pre", status: "sending", created_at: Date.parse("2026-12-15T02:00:00.000Z"), provider_message_id: null },
    },
  });
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "duplicado", client_message_id: "em-voo-1" }),
    deps,
  );
  const corpo = await bodyOf(res);
  assert(res.status === 409, `esperado 409, veio ${res.status}`);
  assert(codeOf(corpo) === "duplicate", `esperado code=duplicate, veio ${String(codeOf(corpo))}`);
  assert(!rpcCalls.some((c) => c.fn.startsWith("enqueue_")), "nao pode enfileirar em duplicidade");
});

Deno.test("tentativa que falhou no enfileiramento e reaproveitada no retry", async () => {
  const opts = { failEnqueue: "delivery_failed" };
  const { deps, rpcCalls, delivered } = makeHarness(opts);
  const corpo = { number: "5511988887777", text: "retentativa", client_message_id: "falhou-1" };

  const ruim = await handleIntegrationMessagesRequest(post("/messages/send-text", corpo), deps);
  assert(ruim.status === 502, `falha deveria ser 502, veio ${ruim.status}`);
  const settleRuim = rpcCalls.find((c) => c.fn === "integration_message_settle");
  assert(settleRuim?.args.p_status === "failed", "tentativa falha precisa fechar o ledger como failed");

  opts.failEnqueue = undefined as unknown as string;
  const boa = await handleIntegrationMessagesRequest(post("/messages/send-text", corpo), deps);
  const b = await bodyOf(boa);
  assert(boa.status === 202, `retry apos falha deveria enviar; veio ${boa.status}`);
  assert(b.idempotent === false, "retry de tentativa falha e envio de verdade");
  assert(delivered.length === 1, "retry bem-sucedido precisa despachar uma vez");
});

Deno.test("sem client_message_id nao ha dedupe pelo ledger e o envio segue normal", async () => {
  const { deps, rpcCalls, delivered } = makeHarness();
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "sem id" }),
    deps,
  );
  assert(res.status === 202, `esperado 202, veio ${res.status}`);
  assert(delivered.length === 1, "envio tem de acontecer");
  assert(!rpcCalls.some((c) => c.fn === "integration_message_claim"), "sem client_message_id nao aciona o ledger");
});

Deno.test("falha do ledger nao impede a entrega (degrada sem dedupe)", async () => {
  const { deps, delivered } = makeHarness({ ledgerFail: true });
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "ledger fora", client_message_id: "qualquer-1" }),
    deps,
  );
  assert(res.status === 202, `entrega nao pode parar por causa do ledger, veio ${res.status}`);
  assert(delivered.length === 1, "mensagem tem de sair mesmo sem dedupe");
});

Deno.test("send-media tambem respeita o dedupe por client_message_id", async () => {
  const { deps, rpcCalls, uploads, delivered } = makeHarness();
  const corpo = {
    number: "5511988887777",
    media: "ZmFrZS1wbmc=",
    mimetype: "image/png",
    caption: "Comprovante",
    client_message_id: "midia-1",
  };
  const primeira = await handleIntegrationMessagesRequest(post("/messages/send-media", corpo), deps);
  assert(primeira.status === 202, `1a chamada deveria ser 202, veio ${primeira.status}`);

  const retry = await handleIntegrationMessagesRequest(post("/messages/send-media", corpo), deps);
  const b = await bodyOf(retry);
  assert(retry.status === 202, `retry deveria ser 202, veio ${retry.status}`);
  assert(b.idempotent === true, "retry de midia tem de vir idempotente");
  assert(rpcCalls.filter((c) => c.fn.startsWith("enqueue_")).length === 1, "midia nao pode enfileirar de novo");
  assert(uploads.length === 1, `retry nao pode reenviar a midia ao Storage; houve ${uploads.length}`);
  assert(delivered.length === 1, "midia nao pode despachar de novo");
});
