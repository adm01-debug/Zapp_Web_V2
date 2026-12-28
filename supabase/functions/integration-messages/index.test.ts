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
  type EdgeClient,
  type EdgeDeps,
  handleIntegrationMessagesRequest,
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

/**
 * Ledger falso: reproduz o contrato das RPCs `integration_message_claim` e
 * `integration_message_settle` (UNIQUE no client_message_id + lease de 5 min),
 * para provar o dedupe sem banco.
 */
function makeLedgerClient(
  agora = () => Date.parse("2026-12-15T02:00:00.000Z"),
): { client: EdgeClient; linhas: Map<string, Record<string, unknown>> } {
  const linhas = new Map<string, Record<string, unknown>>();
  const connection = { instance_id: INSTANCE, status: "connected" };
  let seq = 0;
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
    rpc: async (fn: string, args?: Record<string, unknown>) => {
      if (fn === "integration_message_claim") {
        const cid = String(args?.p_client_message_id ?? "").trim();
        const atual = linhas.get(cid);
        if (!atual) {
          const id = `claim-${++seq}`;
          linhas.set(cid, {
            id,
            status: "sending",
            created_at: agora(),
            provider_message_id: null,
          });
          return {
            data: [{ claim_id: id, outcome: "claimed", provider_message_id: null }],
            error: null,
          };
        }
        if (atual.status === "sent") {
          return {
            data: [{
              claim_id: atual.id,
              outcome: "sent",
              provider_message_id: atual.provider_message_id,
            }],
            error: null,
          };
        }
        const viva = agora() - Number(atual.created_at) <= 5 * 60_000;
        if (atual.status === "sending" && viva) {
          return {
            data: [{ claim_id: atual.id, outcome: "in_flight", provider_message_id: null }],
            error: null,
          };
        }
        atual.status = "sending";
        atual.created_at = agora();
        atual.provider_message_id = null;
        return {
          data: [{ claim_id: atual.id, outcome: "claimed", provider_message_id: null }],
          error: null,
        };
      }
      if (fn === "integration_message_settle") {
        for (const linha of linhas.values()) {
          if (linha.id !== args?.p_claim_id) continue;
          linha.status = String(args?.p_status ?? "");
          linha.provider_message_id = args?.p_provider_message_id ?? null;
        }
        return { data: null, error: null };
      }
      return { data: "instance-token-abc", error: null };
    },
  } as unknown as EdgeClient;
  return { client, linhas };
}

Deno.test("retry com o mesmo client_message_id nao reenvia: 202 idempotent com o id da 1a entrega", async () => {
  const { client } = makeLedgerClient();
  const { deps, calls } = makeDeps({ client });
  const corpo = {
    number: "5511999999999",
    text: "pedido a caminho",
    client_message_id: "lalamove-abc-1",
  };

  const primeira = await handleIntegrationMessagesRequest(
    post("/messages/send-text", corpo),
    deps,
  );
  const b1 = await bodyOf(primeira);
  assert(primeira.status === 202, `1a chamada deveria ser 202, veio ${primeira.status}`);
  assert(b1.idempotent === false, "1a entrega nao e replay");
  assert(b1.message_id === "3EB0ABCDEF", `id do provedor esperado, veio ${b1.message_id}`);
  assert(calls.length === 1, `1 envio ao provedor esperado, houve ${calls.length}`);

  const retry = await handleIntegrationMessagesRequest(
    post("/messages/send-text", corpo),
    deps,
  );
  const b2 = await bodyOf(retry);
  assert(retry.status === 202, `retry deveria ser 202, veio ${retry.status}`);
  assert(b2.idempotent === true, "retry tem de vir marcado como idempotente");
  assert(
    b2.message_id === "3EB0ABCDEF",
    `retry devolve o id da 1a entrega, veio ${b2.message_id}`,
  );
  assert(
    calls.length === 1,
    `retry NAO pode reenviar ao provedor; houve ${calls.length} envios`,
  );
});

Deno.test("envio em curso com o mesmo id responde 409 duplicate, sem reenviar", async () => {
  const { client, linhas } = makeLedgerClient();
  const { deps, calls } = makeDeps({ client });
  // Deixa uma tentativa viva "em voo" (como outra instancia da edge faria).
  linhas.set("em-voo-1", {
    id: "claim-pre",
    status: "sending",
    created_at: Date.parse("2026-12-15T02:00:00.000Z"),
    provider_message_id: null,
  });

  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", {
      number: "5511999999999",
      text: "duplicado",
      client_message_id: "em-voo-1",
    }),
    deps,
  );
  const corpo = await bodyOf(res);
  const erro = corpo.error as { code?: string } | undefined;
  assert(res.status === 409, `esperado 409, veio ${res.status}`);
  assert(erro?.code === "duplicate", `esperado code=duplicate, veio ${erro?.code}`);
  assert(calls.length === 0, `nao pode enviar ao provedor; houve ${calls.length}`);
});

Deno.test("tentativa que falhou no provedor e reaproveitada no retry", async () => {
  const { client } = makeLedgerClient();
  let falhar = true;
  const { deps, calls } = makeDeps({
    client,
    fetcher: async (url, init) => {
      calls.push({
        url,
        body: JSON.parse(String(init.body ?? "{}")) as Record<string, unknown>,
        apikey: "",
      });
      if (falhar) return new Response("{}", { status: 500 });
      return new Response(JSON.stringify({ key: { id: "3EB0SEGUNDA" } }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    },
  });
  const corpo = {
    number: "5511999999999",
    text: "retentativa",
    client_message_id: "falhou-1",
  };

  const ruim = await handleIntegrationMessagesRequest(
    post("/messages/send-text", corpo),
    deps,
  );
  assert(ruim.status === 502, `falha de provedor deveria ser 502, veio ${ruim.status}`);

  falhar = false;
  const boa = await handleIntegrationMessagesRequest(
    post("/messages/send-text", corpo),
    deps,
  );
  const b = await bodyOf(boa);
  assert(boa.status === 202, `retry apos falha deveria enviar; veio ${boa.status}`);
  assert(b.idempotent === false, "retry de tentativa falha e envio de verdade");
  assert(b.message_id === "3EB0SEGUNDA", `id novo esperado, veio ${b.message_id}`);
  assert(calls.length === 2, `2 tentativas esperadas, houve ${calls.length}`);
});

Deno.test("sem client_message_id nao ha dedupe e o envio segue normal", async () => {
  const { client, linhas } = makeLedgerClient();
  const { deps, calls } = makeDeps({ client });

  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511999999999", text: "sem id" }),
    deps,
  );
  assert(res.status === 202, `esperado 202, veio ${res.status}`);
  assert(calls.length === 1, "envio tem de acontecer");
  assert(linhas.size === 0, "sem client_message_id nao grava ledger");
});

Deno.test("falha do ledger nao impede a entrega (degrada sem dedupe)", async () => {
  const { client } = makeLedgerClient();
  const quebrado = {
    ...client,
    rpc: async (fn: string) => {
      if (fn === "integration_message_claim") {
        return { data: null, error: { message: "relation does not exist" } };
      }
      return { data: "instance-token-abc", error: null };
    },
  } as unknown as EdgeClient;
  const { deps, calls } = makeDeps({ client: quebrado });

  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", {
      number: "5511999999999",
      text: "ledger fora",
      client_message_id: "qualquer-1",
    }),
    deps,
  );
  assert(res.status === 202, `entrega nao pode parar por causa do ledger, veio ${res.status}`);
  assert(calls.length === 1, "mensagem tem de sair mesmo sem dedupe");
});

Deno.test("send-media tambem respeita o dedupe", async () => {
  const { client } = makeLedgerClient();
  const { deps, calls } = makeDeps({ client });
  const corpo = {
    number: "5511999999999@g.us",
    media: "iVBORw0KGgo=",
    mimetype: "image/png",
    client_message_id: "midia-1",
  };

  const primeira = await handleIntegrationMessagesRequest(
    post("/messages/send-media", corpo),
    deps,
  );
  assert(primeira.status === 202, `esperado 202, veio ${primeira.status}`);

  const retry = await handleIntegrationMessagesRequest(
    post("/messages/send-media", corpo),
    deps,
  );
  const b = await bodyOf(retry);
  assert(b.idempotent === true, "retry de midia tem de vir idempotente");
  assert(calls.length === 1, `midia nao pode reenviar; houve ${calls.length}`);
});
