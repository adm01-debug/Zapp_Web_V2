// T15 — provisionamento da linha pelo servidor.
//
// O que estes testes travam: (1) host/usuário/porta vêm do servidor e o front
// não pode voltar a conhecer a linha; (2) sem as variáveis de ambiente os
// defaults são exatamente os valores que estavam hardcoded no front (é o que
// permite publicar a função antes de configurar qualquer segredo novo); (3)
// porta vazia ou não-numérica não vira NaN — um `wss://host:NaN/ws` derruba a
// conexão inteira.
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env supabase/functions/get-sip-password/index.test.ts

import { assert, assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { provisionamentoSip, handleGetSipPassword, type GetSipCallerClient, type GetSipPasswordDeps } from "./index.ts";

const semEnv = () => undefined;
const comEnv = (vars: Record<string, string>) => (key: string) => vars[key];

Deno.test("T15: sem variáveis de ambiente não há central padrão (nada de Bitrix embutido)", () => {
  assertEquals(provisionamentoSip(semEnv), {
    server: undefined,
    user: undefined,
    wsPort: 8089,
  });
});

Deno.test("T15: com variáveis de ambiente usa o que o servidor diz", () => {
  assertEquals(
    provisionamentoSip(comEnv({ SIP_SERVER: "sip.outro.com", SIP_USER: "phone9", SIP_WS_PORT: "5066" })),
    { server: "sip.outro.com", user: "phone9", wsPort: 5066 },
  );
});

Deno.test("T15: porta vazia ou não-numérica cai no default (nunca NaN)", () => {
  assertEquals(provisionamentoSip(comEnv({ SIP_WS_PORT: "" })).wsPort, 8089);
  assertEquals(provisionamentoSip(comEnv({ SIP_WS_PORT: "abc" })).wsPort, 8089);
});

Deno.test("T15: wsPort sai como número (o front tipa number)", () => {
  assertEquals(typeof provisionamentoSip(comEnv({ SIP_WS_PORT: "5066" })).wsPort, "number");
});

// ── Rate limit do handler: persistente, chave por IP antes e por USUARIO depois ──

const SIP_URL = "https://example.supabase.co/functions/v1/get-sip-password";
const USER = "00000000-0000-4000-8000-000000000001";

function postSip(headers: Record<string, string> = {}): Request {
  return new Request(SIP_URL, { method: "POST", headers: { ...headers, "content-type": "application/json" } });
}

/** Client do chamador injetado: claims válidos + profile ativo, sem tocar rede. */
interface FakeChain {
  select: (columns: string) => FakeChain;
  eq: (column: string, value: string) => FakeChain;
  maybeSingle: () => Promise<{ data: { id: string; is_active: boolean } | null; error: null }>;
}

function fakeClient(
  sub: string,
  profile: { id: string; is_active: boolean } | null,
  isAdmin = false,
): GetSipCallerClient {
  const chain: FakeChain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: () => Promise.resolve({ data: profile, error: null }),
  };
  return {
    auth: { getClaims: () => Promise.resolve({ data: { claims: { sub } }, error: null }) },
    from: () => chain,
    rpc: (fn: string) =>
      Promise.resolve(
        fn === 'is_admin_or_supervisor'
          ? { data: isAdmin, error: null }
          : { data: null, error: { message: `unexpected rpc ${fn}` } },
      ),
  } as unknown as GetSipCallerClient;
}

Deno.test("rate limit (IP) nega antes de autenticar -> 429 sem entregar a senha", async () => {
  const keys: string[] = [];
  const res = await handleGetSipPassword(postSip({ "x-forwarded-for": "9.9.9.9" }), {
    enforceRateLimit: (key) => {
      keys.push(key);
      return Promise.resolve({ allowed: false });
    },
  });

  assertEquals(res.status, 429);
  assertEquals(keys, ["sip-pwd:9.9.9.9"]);
  assertEquals((await res.text()).includes("SIP_PASSWORD"), false);
});

Deno.test("rate limit por USUARIO pos-auth: conta comprometida trocando de IP -> 429", async () => {
  const keys: string[] = [];
  const res = await handleGetSipPassword(postSip({ "x-forwarded-for": "9.9.9.9", Authorization: "Bearer x.y.z" }), {
    requireAuthFn: async () => ({ userId: USER }),
    client: fakeClient(USER, { id: "p1", is_active: true }),
    enforceRateLimit: (key) => {
      keys.push(key);
      return Promise.resolve({ allowed: !key.includes(":user:") });
    },
  });

  assertEquals(res.status, 429);
  assertEquals(keys, ["sip-pwd:9.9.9.9", `sip-pwd:user:${USER}`]);
});

// ── Ramal próprio por atendente (Vault) com fallback para a linha compartilhada ──

const SEGREDO_PROPRIO = "senha-propria-do-atendente-XYZ";
const SEGREDO_COMPARTILHADO = "senha-compartilhada-ABC";

/** Roda o handler autenticado, com SIP_PASSWORD compartilhada e logs capturados. */
async function chamarAutenticado(
  credentialsFn: NonNullable<GetSipPasswordDeps["credentialsFn"]>,
  opts: { isAdmin?: boolean; privilegedFn?: NonNullable<GetSipPasswordDeps["privilegedFn"]> } = {},
  registrarEntregaCompartilhadaFn: NonNullable<GetSipPasswordDeps["registrarEntregaCompartilhadaFn"]> = () => Promise.resolve(),
) {
  const logs: string[] = [];
  const originais = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  const capturar = (...args: unknown[]) => { logs.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ")); };
  console.log = capturar; console.error = capturar; console.warn = capturar; console.info = capturar;
  Deno.env.set("SIP_PASSWORD", SEGREDO_COMPARTILHADO);
  Deno.env.set("SIP_SERVER", "sip.exemplo.com");
  Deno.env.set("SIP_USER", "phone1");
  try {
    const res = await handleGetSipPassword(postSip({ "x-forwarded-for": "9.9.9.9", Authorization: "Bearer x.y.z" }), {
      requireAuthFn: async () => ({ userId: USER }),
      client: fakeClient(USER, { id: "p1", is_active: true }, opts.isAdmin ?? false),
      enforceRateLimit: () => Promise.resolve({ allowed: true }),
      credentialsFn,
      ...(opts.privilegedFn ? { privilegedFn: opts.privilegedFn } : {}),
      registrarEntregaCompartilhadaFn,
    });
    return { res, body: await res.json(), logs };
  } finally {
    Object.assign(console, originais);
    Deno.env.delete("SIP_PASSWORD");
    Deno.env.delete("SIP_SERVER");
    Deno.env.delete("SIP_USER");
  }
}

Deno.test("ramal próprio: atendente com credencial recebe ramal e senha DELE, não a compartilhada", async () => {
  const pedidos: string[] = [];
  const { res, body } = await chamarAutenticado((profileId) => {
    pedidos.push(profileId);
    return Promise.resolve({ ramal: "1042", sip_password: SEGREDO_PROPRIO });
  });

  assertEquals(res.status, 200);
  assertEquals(pedidos, ["p1"]);
  assertEquals(body.user, "1042");
  assertEquals(body.password, SEGREDO_PROPRIO);
  assertEquals(body.profileId, "p1");
  assertEquals(body.wsPort, 8089);
});

// SEC-SAIDAS_DE_INFORMACAO-05: a linha compartilhada é segredo ÚNICO da empresa. Antes
// deste contrato qualquer conta ativa sem ramal recebia SIP_PASSWORD e podia registrar
// softphone/rota externa. Agora só admin/supervisor recebe a compartilhada.
Deno.test("SEC-05: admin/supervisor sem ramal próprio ainda recebe a linha compartilhada", async () => {
  const { res, body } = await chamarAutenticado(() => Promise.resolve(null), { isAdmin: true });

  assertEquals(res.status, 200);
  assertEquals(body.user, "phone1");
  assertEquals(body.password, SEGREDO_COMPARTILHADO);
});

Deno.test("SEC-05: atendente (nao-admin) sem ramal NAO recebe a senha compartilhada", async () => {
  const { res, body } = await chamarAutenticado(() => Promise.resolve(null), { isAdmin: false });

  assertEquals(res.status, 409);
  assertEquals(body.code, "SIP_NO_PERSONAL_CREDENTIAL");
  assertEquals(JSON.stringify(body).includes(SEGREDO_COMPARTILHADO), false);
});

Deno.test("SEC-05: atendente com ramal proprio continua atendido mesmo sem papel de gestao", async () => {
  const { res, body } = await chamarAutenticado(
    () => Promise.resolve({ ramal: "1042", sip_password: SEGREDO_PROPRIO }),
    { isAdmin: false },
  );

  assertEquals(res.status, 200);
  assertEquals(body.password, SEGREDO_PROPRIO);
});

Deno.test("SEC-05: falha da RPC de papel -> 503, sem entregar segredo", async () => {
  const { res, body } = await chamarAutenticado(() => Promise.resolve(null), {
    privilegedFn: () => Promise.reject(new Error("rpc fora")),
  });

  assertEquals(res.status, 503);
  assertEquals(body.code, "SIP_ROLE_ERROR");
  assertEquals(JSON.stringify(body).includes(SEGREDO_COMPARTILHADO), false);
});

Deno.test("SEC-05: o gate de papel consulta a RPC com o userId autenticado", async () => {
  const pedidos: string[] = [];
  const { res } = await chamarAutenticado(() => Promise.resolve(null), {
    privilegedFn: (uid) => {
      pedidos.push(uid);
      return Promise.resolve(true);
    },
  });

  assertEquals(res.status, 200);
  assertEquals(pedidos, [USER]);
});

Deno.test("erro da RPC: 503 com código estável e sem entregar nenhuma senha", async () => {
  const { res, body } = await chamarAutenticado(() => Promise.reject(new Error("vault indisponivel")));

  assertEquals(res.status, 503);
  assertEquals(body.code, "SIP_CREDENTIAL_ERROR");
  assertEquals(JSON.stringify(body).includes(SEGREDO_COMPARTILHADO), false);
  assertEquals(JSON.stringify(body).includes(SEGREDO_PROPRIO), false);
});

Deno.test("sem SIP_SERVER/SIP_USER: 503 SIP_NOT_CONFIGURED (não 200 com server undefined)", async () => {
  const originais = { server: Deno.env.get("SIP_SERVER"), user: Deno.env.get("SIP_USER") };
  const originaisConsole = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  const silencio = () => {};
  console.log = silencio; console.error = silencio; console.warn = silencio; console.info = silencio;
  Deno.env.set("SIP_PASSWORD", SEGREDO_COMPARTILHADO);
  Deno.env.delete("SIP_SERVER");
  Deno.env.delete("SIP_USER");
  try {
    const res = await handleGetSipPassword(postSip({ "x-forwarded-for": "9.9.9.9", Authorization: "Bearer x.y.z" }), {
      requireAuthFn: async () => ({ userId: USER }),
      client: fakeClient(USER, { id: "p1", is_active: true }),
      enforceRateLimit: () => Promise.resolve({ allowed: true }),
      credentialsFn: () => Promise.resolve(null),
    });
    const body = await res.json();
    assertEquals(res.status, 503);
    assertEquals(body.code, "SIP_NOT_CONFIGURED");
    assertEquals(JSON.stringify(body).includes(SEGREDO_COMPARTILHADO), false);
  } finally {
    Object.assign(console, originaisConsole);
    Deno.env.delete("SIP_PASSWORD");
    if (originais.server !== undefined) Deno.env.set("SIP_SERVER", originais.server); else Deno.env.delete("SIP_SERVER");
    if (originais.user !== undefined) Deno.env.set("SIP_USER", originais.user); else Deno.env.delete("SIP_USER");
  }
});

Deno.test("a senha do atendente não vai para o log (nem no sucesso nem no erro)", async () => {
  const ok = await chamarAutenticado(() => Promise.resolve({ ramal: "1042", sip_password: SEGREDO_PROPRIO }));
  assertEquals(ok.logs.some((l) => l.includes(SEGREDO_PROPRIO)), false);

  const erro = await chamarAutenticado(() => Promise.reject(new Error("vault indisponivel")));
  assert(erro.logs.some((l) => l.includes("SIP_CREDENTIAL") || l.includes("credencial SIP")), "o erro deve ficar logado");
  assertEquals(erro.logs.some((l) => l.includes(SEGREDO_PROPRIO) || l.includes(SEGREDO_COMPARTILHADO)), false);
});

// SEC-05 — a credencial do tronco e COMPARTILHADA e sai para o navegador. O gate
// acima restringe a entrega a admin/supervisor; estes testes garantem que, quando
// ela sai, deixa trilha de quem levou — e que um soluço no audit_logs nao tira o
// telefone de quem atende.
Deno.test("SEC-05: linha compartilhada deixa trilha de quem levou a credencial", async () => {
  const trilha: Array<{ userId: string; profileId: string }> = [];
  const { res, body } = await chamarAutenticado(
    () => Promise.resolve(null),
    { isAdmin: true },
    (userId, profileId) => { trilha.push({ userId, profileId }); return Promise.resolve(); },
  );

  assertEquals(res.status, 200);
  assertEquals(body.password, SEGREDO_COMPARTILHADO);
  assertEquals(trilha, [{ userId: USER, profileId: "p1" }]);
});

Deno.test("SEC-05: ramal proprio NAO gera trilha de credencial compartilhada", async () => {
  const trilha: string[] = [];
  const { res, body } = await chamarAutenticado(
    () => Promise.resolve({ ramal: "1042", sip_password: SEGREDO_PROPRIO }),
    { isAdmin: true },
    (_u, profileId) => { trilha.push(profileId); return Promise.resolve(); },
  );

  assertEquals(res.status, 200);
  assertEquals(body.password, SEGREDO_PROPRIO);
  assertEquals(trilha, [], "quem tem ramal proprio nao usa a linha compartilhada");
});

Deno.test("SEC-05: falha da trilha NAO derruba a chamada (melhor esforco)", async () => {
  const { res, body, logs } = await chamarAutenticado(
    () => Promise.resolve(null),
    { isAdmin: true },
    () => Promise.reject(new Error("audit_logs fora")),
  );

  assertEquals(res.status, 200, "soluco no audit_logs nao pode tirar o telefone de quem atende");
  assertEquals(body.password, SEGREDO_COMPARTILHADO);
  assertEquals(logs.some((l) => l.includes("Falha ao registrar a entrega")), true);
  assertEquals(logs.some((l) => l.includes(SEGREDO_COMPARTILHADO)), false, "a senha nunca vai para o log");
});
