// T15 — provisionamento da linha pelo servidor.
//
// O que estes testes travam: (1) host/usuário/porta vêm do servidor e o front
// não pode voltar a conhecer a linha; (2) sem as variáveis de ambiente não há
// default: a central do Bitrix saiu no Onda 0-T do PLANO_REMOCAO_BITRIX24, e a
// função responde 503 SIP_NOT_CONFIGURED em vez de 200 com `server: undefined`;
// (3) porta vazia ou não-numérica não vira NaN — um `wss://host:NaN/ws` derruba
// a conexão inteira.
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env supabase/functions/get-sip-password/index.test.ts

import { assert, assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { provisionamentoSip, handleGetSipPassword, type GetSipCallerClient, type GetSipPasswordDeps } from "./index.ts";

const semEnv = () => undefined;
const comEnv = (vars: Record<string, string>) => (key: string) => vars[key];

Deno.test("T15/Onda 0-T: sem variáveis de ambiente não há default (a central do Bitrix saiu)", () => {
  assertEquals(provisionamentoSip(semEnv), { server: undefined, user: undefined, wsPort: 8089 });
  // env presente mas com o literal "undefined" também não serve como linha
  assertEquals(provisionamentoSip(comEnv({ SIP_SERVER: "undefined", SIP_USER: "undefined" })).server, undefined);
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

/** Ambientes SIP que o handler lê; `comCentralSip` restaura o depois. */
const CHAVES_SIP = ["SIP_SERVER", "SIP_USER", "SIP_PASSWORD", "SIP_WS_PORT"];
function comCentralSip(): () => void {
  const antes = CHAVES_SIP.map((k) => [k, Deno.env.get(k)] as const);
  for (const k of CHAVES_SIP) Deno.env.delete(k);
  Deno.env.set("SIP_SERVER", "sip.linha-propria.com");
  Deno.env.set("SIP_USER", "phone1");
  return () => {
    for (const [k, v] of antes) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  };
}

function postSip(headers: Record<string, string> = {}): Request {
  return new Request(SIP_URL, { method: "POST", headers: { ...headers, "content-type": "application/json" } });
}

/** Client do chamador injetado: claims válidos + profile ativo, sem tocar rede. */
interface FakeChain {
  select: (columns: string) => FakeChain;
  eq: (column: string, value: string) => FakeChain;
  maybeSingle: () => Promise<{ data: { id: string; is_active: boolean } | null; error: null }>;
}

function fakeClient(sub: string, profile: { id: string; is_active: boolean } | null): GetSipCallerClient {
  const chain: FakeChain = {
    select: () => chain,
    eq: () => chain,
    maybeSingle: () => Promise.resolve({ data: profile, error: null }),
  };
  return {
    auth: { getClaims: () => Promise.resolve({ data: { claims: { sub } }, error: null }) },
    from: () => chain,
  } as unknown as GetSipCallerClient;
}

Deno.test("rate limit (IP) nega antes de autenticar -> 429 sem entregar a senha", async () => {
  const restaurar = comCentralSip();
  try {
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
  } finally {
    restaurar();
  }
});

Deno.test("rate limit por USUARIO pos-auth: conta comprometida trocando de IP -> 429", async () => {
  const restaurar = comCentralSip();
  try {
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
  } finally {
    restaurar();
  }
});

// ── Ramal próprio por atendente (Vault) com fallback para a linha compartilhada ──

const SEGREDO_PROPRIO = "senha-propria-do-atendente-XYZ";
const SEGREDO_COMPARTILHADO = "senha-compartilhada-ABC";
const LINHA_COMPARTILHADA = "phone1";

/** Roda o handler autenticado, com SIP_PASSWORD compartilhada e logs capturados. */
async function chamarAutenticado(credentialsFn: NonNullable<GetSipPasswordDeps["credentialsFn"]>) {
  const logs: string[] = [];
  const originais = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  const capturar = (...args: unknown[]) => { logs.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ")); };
  console.log = capturar; console.error = capturar; console.warn = capturar; console.info = capturar;
  Deno.env.set("SIP_PASSWORD", SEGREDO_COMPARTILHADO);
  Deno.env.set("SIP_SERVER", "sip.linha-propria.com");
  Deno.env.set("SIP_USER", LINHA_COMPARTILHADA);
  try {
    const res = await handleGetSipPassword(postSip({ "x-forwarded-for": "9.9.9.9", Authorization: "Bearer x.y.z" }), {
      requireAuthFn: async () => ({ userId: USER }),
      client: fakeClient(USER, { id: "p1", is_active: true }),
      enforceRateLimit: () => Promise.resolve({ allowed: true }),
      credentialsFn,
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

Deno.test("sem credencial cadastrada: cai na linha compartilhada (SIP_USER + SIP_PASSWORD)", async () => {
  const { res, body } = await chamarAutenticado(() => Promise.resolve(null));

  assertEquals(res.status, 200);
  assertEquals(body.user, LINHA_COMPARTILHADA);
  assertEquals(body.server, "sip.linha-propria.com");
  assertEquals(body.password, SEGREDO_COMPARTILHADO);
});

Deno.test("erro da RPC: 503 com código estável e sem entregar nenhuma senha", async () => {
  const { res, body } = await chamarAutenticado(() => Promise.reject(new Error("vault indisponivel")));

  assertEquals(res.status, 503);
  assertEquals(body.code, "SIP_CREDENTIAL_ERROR");
  assertEquals(JSON.stringify(body).includes(SEGREDO_COMPARTILHADO), false);
  assertEquals(JSON.stringify(body).includes(SEGREDO_PROPRIO), false);
});

Deno.test("a senha do atendente não vai para o log (nem no sucesso nem no erro)", async () => {
  const ok = await chamarAutenticado(() => Promise.resolve({ ramal: "1042", sip_password: SEGREDO_PROPRIO }));
  assertEquals(ok.logs.some((l) => l.includes(SEGREDO_PROPRIO)), false);

  const erro = await chamarAutenticado(() => Promise.reject(new Error("vault indisponivel")));
  assert(erro.logs.some((l) => l.includes("SIP_CREDENTIAL") || l.includes("credencial SIP")), "o erro deve ficar logado");
  assertEquals(erro.logs.some((l) => l.includes(SEGREDO_PROPRIO) || l.includes(SEGREDO_COMPARTILHADO)), false);
});

// ── Onda 0-T: sem central SIP não há o que entregar (503 SIP_NOT_CONFIGURED) ──

/** Roda o handler autenticado com o ambiente SIP que o teste mandar; devolve o status e o corpo. */
async function chamarSemCentral(vars: Record<string, string>, credentialsFn: NonNullable<GetSipPasswordDeps["credentialsFn"]>) {
  const logs: string[] = [];
  const originais = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  const capturar = (...args: unknown[]) => { logs.push(args.join(" ")); };
  for (const k of ["SIP_SERVER", "SIP_USER", "SIP_PASSWORD", "SIP_WS_PORT"]) Deno.env.delete(k);
  for (const [k, v] of Object.entries(vars)) Deno.env.set(k, v);
  console.log = capturar; console.error = capturar; console.warn = capturar; console.info = capturar;
  try {
    const res = await handleGetSipPassword(postSip({ "x-forwarded-for": "9.9.9.9", Authorization: "Bearer x.y.z" }), {
      requireAuthFn: async () => ({ userId: USER }),
      client: fakeClient(USER, { id: "p1", is_active: true }),
      enforceRateLimit: () => Promise.resolve({ allowed: true }),
      credentialsFn,
    });
    return { res, body: await res.json(), logs };
  } finally {
    Object.assign(console, originais);
    for (const k of ["SIP_SERVER", "SIP_USER", "SIP_PASSWORD", "SIP_WS_PORT"]) Deno.env.delete(k);
  }
}

Deno.test("Onda 0-T: sem SIP_SERVER/SIP_USER responde 503 SIP_NOT_CONFIGURED, sem consultar o Vault", async () => {
  let consultou = false;
  const { res, body } = await chamarSemCentral({ SIP_PASSWORD: SEGREDO_COMPARTILHADO }, () => {
    consultou = true;
    return Promise.resolve({ ramal: "1042", sip_password: SEGREDO_PROPRIO });
  });

  assertEquals(res.status, 503);
  assertEquals(body.code, "SIP_NOT_CONFIGURED");
  assertEquals(consultou, false);
  assertEquals(JSON.stringify(body).includes(SEGREDO_COMPARTILHADO), false);
});

Deno.test("Onda 0-T: com SIP_PASSWORD mas sem SIP_SERVER também é 503, nunca 200 com server nulo", async () => {
  const { res, body } = await chamarSemCentral({ SIP_PASSWORD: SEGREDO_COMPARTILHADO, SIP_USER: LINHA_COMPARTILHADA }, () => Promise.resolve(null));

  assertEquals(res.status, 503);
  assertEquals(body.code, "SIP_NOT_CONFIGURED");
  assertEquals(body.server, undefined);
});
