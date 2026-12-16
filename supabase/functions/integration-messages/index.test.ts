/**
 * Contrato executavel da edge integration-messages.
 *
 * Motivo de existir: o Lalamove V2 ja tem cliente Zapp (`_shared/channels/zapp.ts`)
 * apontando para `{ZAPP_API_URL}/messages/send-text`, mas o Zapp nao tinha essa
 * rota - o canal novo ficava sem destino. Este teste prende o contrato que o
 * cliente ja publica, incluindo a regra de negocio do dono: mensagem para a
 * equipe sai em GRUPO (`<digitos>@g.us`) e para colaborador individual sai no
 * telefone, ambos por esta edge.
 *
 * Roda offline: client e fetch entram por `deps`, nada de rede, banco ou env.
 *
 * Comando: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read <este arquivo>
 */
import {
<<<<<<< HEAD
  type EdgeClient,
  type EdgeDeps,
  handleIntegrationMessagesRequest,
=======
  createIdempotencyStore,
  type EdgeClient,
  type EdgeDeps,
  handleIntegrationMessagesRequest,
  IDEMPOTENCY_TTL_MS,
>>>>>>> 4a019b6f419 (fix(team-chat): arquivar grupo em vez de apagar (ZAPP-03))
} from "./index.ts";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const KEY = "zik_test_secret_1234567890";
const INSTANCE = "promo-principal";

interface Call {
  url: string;
  body: Record<string, unknown>;
  apikey: string;
}

/** Client falso: uma conexao conectada e token de instancia conhecido. */
function makeClient(
  status = "connected",
): { client: EdgeClient; rpcCalls: string[] } {
  const rpcCalls: string[] = [];
  const connection = { instance_id: INSTANCE, status };
  const client = {
    from: (_table: string) => ({
      select: (_columns: string) => ({
        eq: (_column: string, _value: string) => ({
          maybeSingle: async () => ({ data: connection, error: null }),
          limit: (_n: number) => ({
            maybeSingle: async () => ({ data: connection, error: null }),
          }),
        }),
      }),
    }),
    rpc: async (fn: string) => {
      rpcCalls.push(fn);
      return { data: "instance-token-abc", error: null };
    },
  } as unknown as EdgeClient;
  return { client, rpcCalls };
}

function makeDeps(
  overrides: Partial<EdgeDeps> = {},
): { deps: EdgeDeps; calls: Call[] } {
  const calls: Call[] = [];
  const { client } = makeClient();
  const deps: EdgeDeps = {
    client,
    fetcher: async (url, init) => {
      calls.push({
        url,
        body: JSON.parse(String(init.body ?? "{}")) as Record<string, unknown>,
        apikey: String(
          (init.headers as Record<string, string> | undefined)?.apikey ?? "",
        ),
      });
      return new Response(JSON.stringify({ key: { id: "3EB0ABCDEF" } }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    },
    evolutionUrl: "https://evolution.example.com",
    evolutionKey: "global-evolution-key",
    integrationKey: KEY,
    defaultInstance: INSTANCE,
    instanceTokenOverride: "instance-token-abc",
    now: () => new Date("2026-12-15T02:00:00.000Z"),
    ...overrides,
  };
  return { deps, calls };
}

function post(path: string, body: unknown, key: string | null = KEY): Request {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (key !== null) headers.Authorization = `Bearer ${key}`;
  return new Request(
    `https://zapp.example.com/functions/v1/integration-messages${path}`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    },
  );
}

async function bodyOf(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

Deno.test("401 sem credencial e com credencial errada", async () => {
  const { deps, calls } = makeDeps();
  const semKey = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511999999999", text: "oi" }, null),
    deps,
  );
  assert(
    semKey.status === 401,
    `sem header deveria ser 401, veio ${semKey.status}`,
  );
  const errada = await handleIntegrationMessagesRequest(
    post(
      "/messages/send-text",
      { number: "5511999999999", text: "oi" },
      "zik_outra_chave",
    ),
    deps,
  );
  assert(
    errada.status === 401,
    `chave errada deveria ser 401, veio ${errada.status}`,
  );
  assert(calls.length === 0, "nao pode chamar o provedor sem autenticar");
});

Deno.test("edge sem secret configurado fecha em 401 - nunca abre por falta de configuracao", async () => {
  const { deps, calls } = makeDeps({ integrationKey: null });
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511999999999", text: "oi" }, ""),
    deps,
  );
  assert(res.status === 401, `deveria ser 401, veio ${res.status}`);
  assert(calls.length === 0, "sem secret nao pode sair mensagem");
});

Deno.test("send-text para colaborador entrega no telefone e devolve 202 com id", async () => {
  const { deps, calls } = makeDeps();
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", {
      number: "+55 (11) 98888-7777",
      text: "Bom dia",
      client_message_id: "cid-1",
    }),
    deps,
  );
  assert(res.status === 202, `aceito deveria ser 202, veio ${res.status}`);
  const body = await bodyOf(res);
  assert(
    body.message_id === "3EB0ABCDEF",
    `message_id inesperado: ${String(body.message_id)}`,
  );
  assert(body.status === "queued", `status inesperado: ${String(body.status)}`);
  assert(
    calls.length === 1,
    `deveria chamar o provedor uma vez, chamou ${calls.length}`,
  );
  // O tradutor GO tira o nome da instancia do path: quem identifica a conexao
  // passa a ser o token da instancia no header `apikey` (E15/TRA-002).
  assert(
    /sendText|send\/text/.test(calls[0].url),
    `rota de texto inesperada: ${calls[0].url}`,
  );
  assert(
    calls[0].apikey === "instance-token-abc",
    `credencial da instancia nao usada: ${calls[0].apikey}`,
  );
  assert(
    calls[0].body.number === "5511988887777",
    `numero nao normalizado: ${String(calls[0].body.number)}`,
  );
  assert(calls[0].body.text === "Bom dia", "texto perdido no payload");
});

Deno.test("send-text para grupo de trabalho preserva o JID @g.us", async () => {
  const { deps, calls } = makeDeps();
  const jid = "120363041234567890@g.us";
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: jid, text: "Reuniao as 9h" }),
    deps,
  );
  assert(
    res.status === 202,
    `grupo deveria ser aceito (202), veio ${res.status}`,
  );
  assert(calls.length === 1, "grupo precisa sair pelo provedor");
  assert(
    calls[0].body.number === jid,
    `JID destruido: ${String(calls[0].body.number)}`,
  );
});

Deno.test("numero invalido e 400 invalid_number sem tocar no provedor", async () => {
  const { deps, calls } = makeDeps();
  const casos = [
    "",
    "123",
    "abc",
    "5511999999999@c.us",
    "551198888777766665555",
  ];
  for (const numero of casos) {
    const res = await handleIntegrationMessagesRequest(
      post("/messages/send-text", { number: numero, text: "oi" }),
      deps,
    );
    assert(
      res.status === 400,
      `"${numero}" deveria ser 400, veio ${res.status}`,
    );
    const body = await bodyOf(res);
    const err = body.error as Record<string, unknown>;
    assert(
      err.code === "invalid_number",
      `codigo esperado invalid_number, veio ${String(err.code)}`,
    );
  }
  assert(calls.length === 0, "numero invalido nao pode chegar ao provedor");
});

Deno.test("expires_at vencido vira 410 expired antes do envio", async () => {
  const { deps, calls } = makeDeps();
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", {
      number: "5511999999999",
      text: "alerta",
      expires_at: "2026-12-15T01:59:59.000Z",
    }),
    deps,
  );
  assert(res.status === 410, `vencido deveria ser 410, veio ${res.status}`);
  const body = await bodyOf(res);
  assert(
    (body.error as Record<string, unknown>).code === "expired",
    "codigo esperado expired",
  );
  assert(calls.length === 0, "mensagem vencida nao pode sair");
});

Deno.test("provedor indisponivel vira instance_unavailable, sem vazar corpo do provedor", async () => {
  const { deps } = makeDeps({
    fetcher: async () =>
      new Response("ECONNREFUSED em 10.0.0.7:8080", { status: 503 }),
  });
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511999999999", text: "oi" }),
    deps,
  );
  assert(
    res.status === 502,
    `falha do provedor deveria ser 502, veio ${res.status}`,
  );
  const raw = JSON.stringify(await bodyOf(res));
  assert(
    raw.includes("instance_unavailable"),
    "codigo esperado instance_unavailable",
  );
  assert(
    !raw.includes("ECONNREFUSED"),
    "corpo do provedor nao pode vazar para a integracao",
  );
});

Deno.test("conexao fora do ar vira 503 instance_unavailable", async () => {
  const { client } = makeClient("disconnected");
  const { deps, calls } = makeDeps({ client });
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511999999999", text: "oi" }),
    deps,
  );
  assert(
    res.status === 503,
    `desconectado deveria ser 503, veio ${res.status}`,
  );
  assert(calls.length === 0, "sem conexao nao pode enviar");
});

Deno.test("send-media exige imagem base64 e entrega no provedor", async () => {
  const { deps, calls } = makeDeps();
  const ok = await handleIntegrationMessagesRequest(
    post("/messages/send-media", {
      number: "5511988887777",
      mediatype: "image",
      mimetype: "image/jpeg",
      media: "ZmFrZS1qcGVn",
      caption: "Comprovante",
    }),
    deps,
  );
  assert(ok.status === 202, `midia valida deveria ser 202, veio ${ok.status}`);
  // O tradutor v2->GO renomeia mediatype->type e media->url; o teste aceita
  // as duas formas para nao acoplar ao flavor do ambiente.
  assert(
    calls[0].body.mediatype === "image" || calls[0].body.type === "image",
    `mediatype perdido: ${JSON.stringify(calls[0].body)}`,
  );
  assert(
    calls[0].body.media === "ZmFrZS1qcGVn" ||
      calls[0].body.url === "ZmFrZS1qcGVn",
    `base64 perdido: ${JSON.stringify(calls[0].body)}`,
  );
  assert(calls[0].body.caption === "Comprovante", "legenda perdida");

  const invalida = await handleIntegrationMessagesRequest(
    post("/messages/send-media", {
      number: "5511988887777",
      mimetype: "application/pdf",
      media: "ZmFrZQ==",
    }),
    deps,
  );
  assert(
    invalida.status === 422,
    `mimetype invalido deveria ser 422, veio ${invalida.status}`,
  );
  const body = await bodyOf(invalida);
  assert(
    (body.error as Record<string, unknown>).code === "media_invalid",
    "codigo esperado media_invalid",
  );
  assert(calls.length === 1, "midia invalida nao pode chegar ao provedor");
});

Deno.test("health responde estado da conexao", async () => {
  const { deps } = makeDeps();
  const req = new Request(
    "https://zapp.example.com/functions/v1/integration-messages/health",
    {
      method: "GET",
      headers: { Authorization: `Bearer ${KEY}` },
    },
  );
  const res = await handleIntegrationMessagesRequest(req, deps);
  assert(res.status === 200, `health deveria ser 200, veio ${res.status}`);
  const body = await bodyOf(res);
  assert(
    body.connection === "connected",
    `estado inesperado: ${String(body.connection)}`,
  );
  assert(body.provider === "evolution", "provider inesperado");
});

Deno.test("rota desconhecida responde 404 e OPTIONS responde CORS", async () => {
  const { deps } = makeDeps();
  const naoExiste = await handleIntegrationMessagesRequest(
    post("/messages/send-video", { number: "5511999999999" }),
    deps,
  );
  assert(
    naoExiste.status === 404,
    `rota inexistente deveria ser 404, veio ${naoExiste.status}`,
  );

  const options = await handleIntegrationMessagesRequest(
    new Request(
      "https://zapp.example.com/functions/v1/integration-messages/messages/send-text",
      {
        method: "OPTIONS",
        headers: { Origin: "https://lalamove.example.com" },
      },
    ),
    deps,
  );
  assert(
    options.status === 200,
    `preflight deveria ser 200, veio ${options.status}`,
  );
});
<<<<<<< HEAD
=======

// --- Idempotencia: retentativa do chamador nao duplica mensagem no WhatsApp ---

function postWithHeader(
  path: string,
  body: unknown,
  idempotencyKey: string,
): Request {
  return new Request(
    `https://zapp.example.com/functions/v1/integration-messages${path}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${KEY}`,
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(body),
    },
  );
}

Deno.test("client_message_id repetido nao reenvia e devolve o mesmo id", async () => {
  const { deps, calls } = makeDeps({
    idempotencyStore: createIdempotencyStore(() => 0),
  });
  const body = {
    number: "5511999999999",
    text: "pedido 42 saiu para entrega",
    client_message_id: "pedido-42-entrega",
  };
  const first = await handleIntegrationMessagesRequest(
    post("/messages/send-text", body),
    deps,
  );
  const second = await handleIntegrationMessagesRequest(
    post("/messages/send-text", body),
    deps,
  );

  assert(calls.length === 1, `provedor chamado ${calls.length}x, esperado 1`);
  const a = await bodyOf(first);
  const b = await bodyOf(second);
  assert(
    first.status === 202,
    `primeira deveria ser 202, veio ${first.status}`,
  );
  assert(a.idempotent === false, "primeiro envio nao e idempotente");
  assert(b.idempotent === true, "retentativa precisa marcar idempotent: true");
  assert(
    a.message_id === b.message_id && a.message_id === "3EB0ABCDEF",
    `message_id divergente: ${String(a.message_id)} x ${String(b.message_id)}`,
  );
});

Deno.test("Idempotency-Key no header deduplica mesmo sem client_message_id", async () => {
  const { deps, calls } = makeDeps({
    idempotencyStore: createIdempotencyStore(() => 0),
  });
  const body = { number: "5511999999999", text: "aviso de trajeto" };
  await handleIntegrationMessagesRequest(
    postWithHeader("/messages/send-text", body, "lalamove-abc"),
    deps,
  );
  const retry = await handleIntegrationMessagesRequest(
    postWithHeader("/messages/send-text", body, "lalamove-abc"),
    deps,
  );

  assert(calls.length === 1, `provedor chamado ${calls.length}x, esperado 1`);
  assert((await bodyOf(retry)).idempotent === true, "retentativa deduplicada");
});

Deno.test("chave de send-text nao silencia send-media com a mesma chave", async () => {
  const { deps, calls } = makeDeps({
    idempotencyStore: createIdempotencyStore(() => 0),
  });
  await handleIntegrationMessagesRequest(
    post("/messages/send-text", {
      number: "5511999999999",
      text: "primeiro",
      client_message_id: "mesma-chave",
    }),
    deps,
  );
  const media = await handleIntegrationMessagesRequest(
    post("/messages/send-media", {
      number: "5511999999999",
      media: "iVBORw0KGgo=",
      mimetype: "image/png",
      client_message_id: "mesma-chave",
    }),
    deps,
  );

  assert(calls.length === 2, `provedor chamado ${calls.length}x, esperado 2`);
  assert(media.status === 202, `midia deveria ser 202, veio ${media.status}`);
});

Deno.test("sem chave continua enviando a cada chamada (sem regressao)", async () => {
  const { deps, calls } = makeDeps({
    idempotencyStore: createIdempotencyStore(() => 0),
  });
  const body = { number: "5511999999999", text: "sem chave" };
  const first = await handleIntegrationMessagesRequest(
    post("/messages/send-text", body),
    deps,
  );
  const second = await handleIntegrationMessagesRequest(
    post("/messages/send-text", body),
    deps,
  );

  assert(calls.length === 2, `provedor chamado ${calls.length}x, esperado 2`);
  assert((await bodyOf(first)).idempotent === false, "primeira nao deduplica");
  assert((await bodyOf(second)).idempotent === false, "segunda nao deduplica");
});

Deno.test("chave vencida libera novo envio depois da janela", async () => {
  let clock = 0;
  const { deps, calls } = makeDeps({
    idempotencyStore: createIdempotencyStore(() => clock),
  });
  const body = {
    number: "5511999999999",
    text: "reentrega legitima",
    client_message_id: "pedido-99",
  };
  await handleIntegrationMessagesRequest(
    post("/messages/send-text", body),
    deps,
  );
  clock = IDEMPOTENCY_TTL_MS + 1;
  const again = await handleIntegrationMessagesRequest(
    post("/messages/send-text", body),
    deps,
  );

  assert(calls.length === 2, `provedor chamado ${calls.length}x, esperado 2`);
  assert(
    (await bodyOf(again)).idempotent === false,
    "chave vencida nao deduplica",
  );
});

Deno.test("falha do provedor nao e cacheada: retentativa tenta de novo", async () => {
  let attempt = 0;
  const okFetch = makeDeps().deps.fetcher;
  const { deps } = makeDeps({
    idempotencyStore: createIdempotencyStore(() => 0),
    fetcher: async (url, init) => {
      attempt += 1;
      if (attempt === 1) return new Response("{}", { status: 503 });
      return await okFetch(url, init);
    },
  });
  const body = {
    number: "5511999999999",
    text: "primeira tentativa falha",
    client_message_id: "pedido-77",
  };
  const failed = await handleIntegrationMessagesRequest(
    post("/messages/send-text", body),
    deps,
  );
  const retry = await handleIntegrationMessagesRequest(
    post("/messages/send-text", body),
    deps,
  );

  assert(failed.status === 502, `falha deveria ser 502, veio ${failed.status}`);
  assert(attempt === 2, `provedor chamado ${attempt}x, esperado 2`);
  assert(retry.status === 202, `retry deveria ser 202, veio ${retry.status}`);
});
>>>>>>> 4a019b6f419 (fix(team-chat): arquivar grupo em vez de apagar (ZAPP-03))
