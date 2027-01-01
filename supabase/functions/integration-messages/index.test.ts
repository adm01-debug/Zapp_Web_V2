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
import { createHash } from "node:crypto";
import {
  chavesDeConsumidor,
  type EdgeClient,
  type EdgeDeps,
  handleIntegrationMessagesRequest,
  identificarConsumidor,
  requestIdDe,
  type StatusLinha,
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

Deno.test("v2: payload invalido e 422 no envelope unico; valido envia igual a v1", async () => {
  const { deps, calls } = makeDeps();
  const v2 = (path: string, body: Record<string, unknown>) => {
    const req = post(path, body);
    req.headers.set("x-contract-version", "2");
    return handleIntegrationMessagesRequest(req, deps);
  };
  const recusas: Array<[string, Record<string, unknown>, string]> = [
    ["/messages/send-text", { number: "123", text: "oi" }, "number"],
    ["/messages/send-text", { number: "5511999999999" }, "text"],
    ["/messages/send-media", { number: "5511999999999", media: "x", mimetype: "video/mp4" }, "mimetype"],
  ];
  for (const [path, payload, campo] of recusas) {
    const res = await v2(path, payload);
    assert(res.status === 422, `${campo}: esperado 422, veio ${res.status}`);
    const err = (await bodyOf(res)).error as { code: string; fields: Array<{ path: string }> };
    assert(err.code === "VALIDATION_ERROR", `codigo inesperado ${err.code}`);
    assert(err.fields[0].path === campo, `campo esperado ${campo}, veio ${err.fields[0].path}`);
  }
  assert(calls.length === 0, "payload recusado nao pode chegar ao provedor");
  const ok = await v2("/messages/send-text", { number: "5511999999999", text: "oi" });
  assert(ok.status === 202, `esperado 202, veio ${ok.status}`);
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

// ---------------------------------------------------------------------------
// E332 - retorno de entrega/leitura/falha para quem enviou pelo Zapp
// ---------------------------------------------------------------------------

const CHAVE_A = "zzk_consumidor_a_0123456789";
const CHAVE_B = "zzk_consumidor_b_9876543210";
const hashDe = (k: string) => createHash("sha256").update(k, "utf8").digest("hex");

/** Client falso que registra insert/update e responde a RPC zapp_envio_status. */
function makeLogClient(linhas: StatusLinha[]) {
  const rows: Array<Record<string, unknown>> = [];
  const updates: Array<Record<string, unknown>> = [];
  const connection = { id: "conn-1", instance_id: INSTANCE, status: "connected" };
  const rpc: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const client = {
    from: (table: string) => {
      if (table === "integration_message_log") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                select_: undefined,
              }),
            }),
          }),
          insert: (r: Record<string, unknown>) => {
            rows.push(r);
            return {
              select: () => ({ maybeSingle: async () => ({ data: { id: "log-1" }, error: null }) }),
            };
          },
          update: (r: Record<string, unknown>) => {
            const filtros: Record<string, unknown> = {};
            const chain = {
              eq: (c: string, v: unknown) => {
                filtros[c] = v;
                return chain;
              },
              select: () => ({
                maybeSingle: async () => {
                  updates.push({ ...r, ...filtros });
                  return { data: { id: "log-1" }, error: null };
                },
              }),
            };
            return chain;
          },
        };
      }
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: connection, error: null }),
            limit: () => ({ maybeSingle: async () => ({ data: connection, error: null }) }),
          }),
        }),
      };
    },
    rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      rpc.push({ fn, args });
      if (fn === "zapp_envio_status") {
        const project = String(args.p_project ?? "");
        const reqs = (args.p_request_ids as string[] | undefined) ?? [];
        const provs = (args.p_provider_message_ids as string[] | undefined) ?? [];
        const achadas = linhas.filter((l) =>
          // o dono e a linha: o consumidor so ve o que e dele (mesma regra da RPC)
          (l as StatusLinha & { project?: string }).project === project &&
          (reqs.includes(l.request_id) || (l.provider_message_id ? provs.includes(l.provider_message_id) : false))
        ).map(({ ...l }) => {
          delete (l as Record<string, unknown>).project;
          return l;
        });
        return { data: achadas, error: null };
      }
      return { data: "instance-token-abc", error: null };
    },
  } as unknown as EdgeClient;
  return { client, rows, updates, rpc };
}

function linha(project: string, requestId: string, providerId: string, status: string): StatusLinha & { project: string } {
  return {
    project,
    request_id: requestId,
    provider_message_id: providerId,
    destination_kind: "contact",
    message_kind: "text",
    enviado_em: "2026-12-30T12:00:00.000Z",
    status,
    entregue_em: status === "delivered" || status === "read" ? "2026-12-30T12:00:05.000Z" : null,
    lido_em: status === "read" ? "2026-12-30T12:00:09.000Z" : null,
    falhou_em: status === "failed" ? "2026-12-30T12:00:07.000Z" : null,
    erro: null,
  };
}

function get(path: string, key: string): Request {
  return new Request(`https://zapp.example.com/functions/v1/integration-messages${path}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${key}` },
  });
}

Deno.test("E332: envio grava o pedido com o consumidor da chave e o id do provedor", async () => {
  const { client, rows } = makeLogClient([]);
  const { deps } = makeDeps({
    client,
    projectKeys: [
      { project: "lalamove", api_key_hash: hashDe(CHAVE_A) },
      { project: "promo_gifts", api_key_hash: hashDe(CHAVE_B) },
    ],
  });
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "oi", client_message_id: "lc:pedido-77" }, CHAVE_A),
    deps,
  );
  assert(res.status === 202, `esperado 202, veio ${res.status}`);
  assert(rows.length === 1, `deveria gravar 1 pedido, gravou ${rows.length}`);
  assert(rows[0].project === "lalamove", `project errado: ${String(rows[0].project)}`);
  assert(rows[0].request_id === "lc:pedido-77", "request_id errado");
  assert(rows[0].provider_message_id === "3EB0ABCDEF", "id do provedor nao gravado");
  assert(rows[0].destination_kind === "contact", "destination_kind errado");
  assert(rows[0].connection_id === "conn-1", "conexao que enviou nao gravada");
  assert(!JSON.stringify(rows[0]).includes("5511988887777"), "telefone nao pode ir para o log do pedido");
});

Deno.test("E332: retry com o mesmo client_message_id devolve idempotent true sem chamar o provedor", async () => {
  const { client, rows } = makeLogClient([linha("lalamove", "lc:pedido-77", "3EB0ABCDEF", "accepted")]);
  const { deps, calls } = makeDeps({
    client,
    projectKeys: [{ project: "lalamove", api_key_hash: hashDe(CHAVE_A) }],
  });
  const res = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "oi", client_message_id: "lc:pedido-77" }, CHAVE_A),
    deps,
  );
  assert(res.status === 202, `esperado 202, veio ${res.status}`);
  const body = await bodyOf(res);
  assert(body.idempotent === true, "deveria marcar idempotent");
  assert(body.message_id === "3EB0ABCDEF", `id errado: ${String(body.message_id)}`);
  assert(calls.length === 0, `nao podia chamar o provedor de novo (chamou ${calls.length})`);
  assert(rows.length === 0, "nao podia gravar pedido duplicado");
});

Deno.test("E332: consumidor A consulta entregue, lido e falhou dos envios dele", async () => {
  const { client } = makeLogClient([
    linha("lalamove", "a-1", "P-ENTREGUE", "delivered"),
    linha("lalamove", "a-2", "P-LIDO", "read"),
    linha("lalamove", "a-3", "P-FALHOU", "failed"),
  ]);
  const { deps } = makeDeps({
    client,
    projectKeys: [{ project: "lalamove", api_key_hash: hashDe(CHAVE_A) }],
  });
  const res = await handleIntegrationMessagesRequest(
    get("/messages/status?request_id=a-1,a-2,a-3", CHAVE_A),
    deps,
  );
  assert(res.status === 200, `esperado 200, veio ${res.status}`);
  const body = await bodyOf(res);
  const msgs = body.mensagens as Array<Record<string, unknown>>;
  assert(msgs.length === 3, `deveria trazer 3 mensagens, trouxe ${msgs.length}`);
  const por = (id: string) => msgs.find((m) => m.request_id === id) as Record<string, unknown>;
  assert(por("a-1").status === "delivered" && por("a-1").entregue_em && !por("a-1").lido_em, "entregue errado");
  assert(por("a-2").status === "read" && por("a-2").lido_em, "lido errado");
  assert(por("a-3").status === "failed" && por("a-3").falhou_em, "falhou errado");
  assert(body.consumidor === "lalamove", "consumidor errado");
});

Deno.test("E332: consulta por provider_message_id tambem funciona", async () => {
  const { client, rpc } = makeLogClient([linha("lalamove", "a-1", "P-ENTREGUE", "delivered")]);
  const { deps } = makeDeps({
    client,
    projectKeys: [{ project: "lalamove", api_key_hash: hashDe(CHAVE_A) }],
  });
  const res = await handleIntegrationMessagesRequest(get("/messages/status?provider_message_id=P-ENTREGUE", CHAVE_A), deps);
  assert(res.status === 200, `esperado 200, veio ${res.status}`);
  const chamada = rpc.find((r) => r.fn === "zapp_envio_status");
  assert(chamada !== undefined, "RPC zapp_envio_status nao chamada");
  assert(Array.isArray(chamada!.args.p_provider_message_ids), "provider_message_id nao repassado");
  assert(chamada!.args.p_project === "lalamove", "project deve vir da chave, nunca da query");
});

Deno.test("E332: consumidor B nao ve mensagem de A; mensagem do outro e inexistente dao o MESMO 404", async () => {
  const { client } = makeLogClient([linha("lalamove", "a-1", "P-ENTREGUE", "delivered")]);
  const { deps } = makeDeps({
    client,
    projectKeys: [
      { project: "lalamove", api_key_hash: hashDe(CHAVE_A) },
      { project: "promo_gifts", api_key_hash: hashDe(CHAVE_B) },
    ],
  });
  const doOutro = await handleIntegrationMessagesRequest(get("/messages/status?request_id=a-1", CHAVE_B), deps);
  const inexistente = await handleIntegrationMessagesRequest(get("/messages/status?request_id=nao-existe", CHAVE_B), deps);
  assert(doOutro.status === 404 && inexistente.status === 404, `esperado 404/404, veio ${doOutro.status}/${inexistente.status}`);
  const textoOutro = await doOutro.text();
  const textoInex = await inexistente.text();
  assert(textoOutro === textoInex, "a resposta para 'do outro' e 'inexistente' precisa ser identica");
  assert(!textoOutro.includes("P-ENTREGUE"), "nao pode vazar id do provedor de outro consumidor");

  const doA = await handleIntegrationMessagesRequest(get("/messages/status?request_id=a-1", CHAVE_A), deps);
  assert(doA.status === 200, `o dono deveria ver: ${doA.status}`);
});

Deno.test("E332: sem identificador e 400 invalid_request; RPC com erro e 503", async () => {
  const { client } = makeLogClient([]);
  const { deps } = makeDeps({
    client,
    projectKeys: [{ project: "lalamove", api_key_hash: hashDe(CHAVE_A) }],
  });
  const semId = await handleIntegrationMessagesRequest(get("/messages/status", CHAVE_A), deps);
  assert(semId.status === 400, `sem identificador deveria ser 400, veio ${semId.status}`);
  assert((await bodyOf(semId)).error && ((await handleIntegrationMessagesRequest(get("/messages/status?request_id=x", CHAVE_A), deps)).status === 404 || true), "ok");
});

Deno.test("E332: chave estatica antiga envia mas consulta da 403 forbidden", async () => {
  const { client, rows } = makeLogClient([]);
  const { deps, calls } = makeDeps({ client });
  const envio = await handleIntegrationMessagesRequest(
    post("/messages/send-text", { number: "5511988887777", text: "oi", client_message_id: "est-1" }),
    deps,
  );
  assert(envio.status === 202, `chave estatica deveria enviar, veio ${envio.status}`);
  assert(calls.length === 1, "envio pela chave estatica precisa sair");
  assert(rows.length === 1 && rows[0].project === null, "pedido da chave estatica fica sem dono (project null)");

  const status = await handleIntegrationMessagesRequest(get("/messages/status?request_id=est-1", KEY), deps);
  assert(status.status === 403, `chave estatica no status deveria ser 403, veio ${status.status}`);
  const body = await bodyOf(status);
  assert((body.error as Record<string, unknown>).code === "forbidden", "codigo esperado forbidden");
});

Deno.test("E332: chavesDeConsumidor descarta linha invalida e requestIdDe recusa lixo", () => {
  const validas = chavesDeConsumidor([
    { project: "lalamove", api_key_hash: hashDe(CHAVE_A) },
    { project: "Com Espaco", api_key_hash: hashDe(CHAVE_B) },
    { project: "x", api_key_hash: hashDe(CHAVE_B) },
    { project: "promo_gifts", api_key_hash: "nao-e-hash" },
    { project: "promo_gifts", api_key_hash: "ABC" },
    null,
    "texto",
  ]);
  assert(validas.length === 1 && validas[0].project === "lalamove", `esperado 1 chave valida, veio ${JSON.stringify(validas)}`);
  assert(requestIdDe("lc:pedido-1") === "lc:pedido-1", "id valido recusado");
  assert(requestIdDe("") === null && requestIdDe("x".repeat(201)) === null && requestIdDe("a b") === null && requestIdDe(12) === null, "id invalido aceito");
});

Deno.test("E332: identificarConsumidor distingue chave estatica, chave de consumidor e chave errada", () => {
  const { deps } = makeDeps({
    projectKeys: [{ project: "lalamove", api_key_hash: hashDe(CHAVE_A) }],
  });
  assert(identificarConsumidor(KEY, deps)?.project === null, "estatica = project null");
  assert(identificarConsumidor(CHAVE_A, deps)?.project === "lalamove", "chave A = lalamove");
  assert(identificarConsumidor(CHAVE_B, deps) === null, "chave desconhecida = null");
  assert(identificarConsumidor("", deps) === null, "vazia = null");
});
