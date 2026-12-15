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
}

function makeHarness(options: HarnessOptions = {}): Harness {
  const mode = options.mode ?? "legacy";
  const rpcCalls: RpcCall[] = [];
  const delivered: Harness["delivered"] = [];
  const uploads: Harness["uploads"] = [];
  const seen = new Map<string, { request_id: string; message_id: string | null; status: string }>();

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