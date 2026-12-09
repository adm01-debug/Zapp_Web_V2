/**
 * Contrato executável do `csat-dispatch` (envio da pesquisa CSAT).
 *
 * Chama o handler REAL (`handleCsatDispatch`) com o client Supabase injetado (fake em
 * memória que registra RPCs, updates e inserts) e `globalThis.fetch` trocado por um
 * espião que faz o papel da Evolution GO. Sem rede, sem banco, env e segredos sintéticos.
 *
 * Prova:
 *   1. autorização: sem credencial 401; cron secret errado 401; usuário sem papel 403;
 *      nenhuma rejeição toca tabela nem RPC de dados;
 *   2. config desligada / sem conexão / conexão desconectada / instância pausada / sem
 *      token: NÃO reivindica (claim não é chamado) e não envia;
 *   3. claim vazio: 200, nada enviado;
 *   4. envio ok: um POST por convite, saída gravada em `messages` (sender agent, status
 *      sent, external_id do provedor), nenhum convite revertido;
 *   5. falha de envio (HTTP 500, exceção de rede, telefone inválido, texto vazio):
 *      a linha volta para 'failed' (só a que está 'sent') e os demais convites seguem;
 *   6. falha do claim: 500, nada enviado;
 *   7. orçamento de tempo: esgotado no meio do lote, o que não foi tentado volta a
 *      'scheduled' (só o que está 'sent') e nada além do já enviado sai.
 *
 * Run with:
 *   deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/csat-dispatch/index.test.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { resetInstanceTokenCache } from "../_shared/evolution-instance-token.ts";
import { CSAT_BATCH_LIMIT, CSAT_WALL_BUDGET_MS, handleCsatDispatch } from "./index.ts";

const SEGREDO_CRON = "segredo-cron-csat-sintetico";
const SERVICE_KEY = "service-role-sintetica";
const EVOLUTION = "https://evolution.stub.test";
const INSTANCIA = "PRINCIPAL";
const CONEXAO = "conn-csat-1";

interface Convite {
  id: string;
  contact_id: string;
  phone: string | null;
  message_text: string | null;
}

const CONVITE_A: Convite = { id: "s1", contact_id: "c1", phone: "+55 (11) 99999-0001", message_text: "Ola Ana! Avalie de 1 a 5." };
const CONVITE_B: Convite = { id: "s2", contact_id: "c2", phone: "5511999990002", message_text: "Ola Bia! Avalie de 1 a 5." };

interface Fake {
  rpcs: Array<{ nome: string; args: unknown }>;
  tabelas: string[];
  updates: Array<{ tabela: string; valores: Record<string, unknown>; filtros: Array<[string, unknown]> }>;
  inserts: Array<{ tabela: string; linha: Record<string, unknown> }>;
}

interface FakeOpts {
  config?: Record<string, unknown> | null;
  conexao?: Record<string, unknown> | null;
  convites?: Convite[];
  claimErro?: boolean;
  pausada?: boolean;
  tokenInstancia?: string | null;
  privilegiado?: boolean;
  insertMessagesErro?: boolean;
}

const CONFIG_LIGADA = { is_enabled: true, whatsapp_connection_id: CONEXAO };
const CONEXAO_OK = { id: CONEXAO, status: "connected", instance_id: INSTANCIA };

function fakeSupabase(opts: FakeOpts = {}) {
  const fake: Fake = { rpcs: [], tabelas: [], updates: [], inserts: [] };
  const config = opts.config === undefined ? CONFIG_LIGADA : opts.config;
  const conexao = opts.conexao === undefined ? CONEXAO_OK : opts.conexao;

  function consulta(tabela: string): Record<string, unknown> {
    const filtros: Array<[string, unknown]> = [];
    let valoresUpdate: Record<string, unknown> | null = null;
    const q: Record<string, unknown> = {};
    for (const m of ["select", "order", "limit"]) q[m] = () => q;
    q.eq = (coluna: string, valor: unknown) => {
      filtros.push([coluna, valor]);
      return q;
    };
    q.in = (coluna: string, valores: unknown[]) => {
      filtros.push([coluna, valores]);
      return q;
    };
    q.maybeSingle = () => {
      if (tabela === "csat_auto_config") return Promise.resolve({ data: config, error: null });
      if (tabela === "whatsapp_connections") return Promise.resolve({ data: conexao, error: null });
      return Promise.resolve({ data: null, error: null });
    };
    q.update = (valores: Record<string, unknown>) => {
      valoresUpdate = valores;
      return q;
    };
    q.insert = (linha: Record<string, unknown>) => {
      fake.inserts.push({ tabela, linha });
      return Promise.resolve({
        data: null,
        error: tabela === "messages" && opts.insertMessagesErro ? { message: "insert falhou" } : null,
      });
    };
    q.then = (ok: (v: unknown) => unknown, falha?: (e: unknown) => unknown) => {
      if (valoresUpdate) fake.updates.push({ tabela, valores: valoresUpdate, filtros });
      return Promise.resolve({ data: null, error: null }).then(ok, falha);
    };
    return q;
  }

  const client = {
    rpc(nome: string, args?: unknown) {
      fake.rpcs.push({ nome, args });
      if (nome === "get_csat_dispatch_cron_secret") return Promise.resolve({ data: SEGREDO_CRON, error: null });
      if (nome === "is_admin_or_supervisor") return Promise.resolve({ data: opts.privilegiado ?? false, error: null });
      if (nome === "is_instance_paused") return Promise.resolve({ data: opts.pausada ?? false, error: null });
      if (nome === "get_instance_token") {
        return Promise.resolve({ data: opts.tokenInstancia === undefined ? "token-instancia-sintetico" : opts.tokenInstancia, error: null });
      }
      if (nome === "claim_due_csat_surveys") {
        return Promise.resolve(
          opts.claimErro
            ? { data: null, error: { message: "claim falhou" } }
            : { data: opts.convites ?? [], error: null },
        );
      }
      return Promise.resolve({ data: null, error: { message: "rpc nao stubada" } });
    },
    auth: {
      getUser: () => Promise.resolve({ data: { user: { id: "user-1" } }, error: null }),
    },
    from(tabela: string) {
      fake.tabelas.push(tabela);
      return consulta(tabela);
    },
  };
  return { client, fake };
}

interface ComEvolutionOpts {
  /** status HTTP por número de telefone; o padrão é 200 com id do provedor. */
  statusPorNumero?: Record<string, number>;
  /** números cujo POST lança exceção de rede. */
  excecaoPorNumero?: string[];
}

/** Env da Evolution GO + fetch espião (registra cada POST de envio). */
async function comEvolution<T>(
  opcoes: ComEvolutionOpts,
  fn: (posts: Array<{ url: string; corpo: Record<string, unknown> }>) => Promise<T>,
): Promise<T> {
  const valores: Record<string, string | undefined> = {
    EVOLUTION_API_URL: EVOLUTION,
    EVOLUTION_API_KEY: "evolution-key-sintetica",
    EVOLUTION_INSTANCE_NAME: INSTANCIA,
    EVOLUTION_INSTANCE_TOKEN: undefined,
    EVOLUTION_API_FLAVOR: undefined,
  };
  const salvos = Object.keys(valores).map((k) => [k, Deno.env.get(k)] as const);
  for (const [k, v] of Object.entries(valores)) {
    if (v === undefined) Deno.env.delete(k);
    else Deno.env.set(k, v);
  }
  resetInstanceTokenCache();
  const original = globalThis.fetch;
  const posts: Array<{ url: string; corpo: Record<string, unknown> }> = [];
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const corpo = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    posts.push({ url, corpo });
    const numero = String(corpo.Phone ?? corpo.number ?? "");
    if (opcoes.excecaoPorNumero?.includes(numero)) return Promise.reject(new TypeError("connection reset"));
    const status = opcoes.statusPorNumero?.[numero] ?? 200;
    const resposta = status === 200
      ? JSON.stringify({ data: { Info: { ID: `wa-${numero}` } } })
      : JSON.stringify({ error: "falha do provedor" });
    return Promise.resolve(new Response(resposta, { status, headers: { "content-type": "application/json" } }));
  }) as typeof fetch;
  try {
    return await fn(posts);
  } finally {
    globalThis.fetch = original;
    resetInstanceTokenCache();
    for (const [k, v] of salvos) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

function pedido(headers: Record<string, string>, method = "POST"): Request {
  return new Request("https://edge.invalid/functions/v1/csat-dispatch", { method, headers });
}

const comCron = () => pedido({ "x-cron-secret": SEGREDO_CRON });
const injetado = (client: unknown) => ({ supabase: client, serviceKey: SERVICE_KEY });

Deno.test("csat-dispatch: preflight OPTIONS responde CORS sem tocar o banco", async () => {
  const { client, fake } = fakeSupabase();
  const res = await handleCsatDispatch(pedido({}, "OPTIONS"), injetado(client));
  await res.body?.cancel();
  assertEquals(res.status, 200);
  assertEquals(fake.tabelas.length + fake.rpcs.length, 0);
});

Deno.test("csat-dispatch: sem credencial devolve 401 e não toca tabela nem claim", async () => {
  const { client, fake } = fakeSupabase();
  const res = await handleCsatDispatch(pedido({}), injetado(client));
  await res.body?.cancel();
  assertEquals(res.status, 401);
  assertEquals(fake.tabelas.length, 0);
  assertEquals(fake.rpcs.some((r) => r.nome === "claim_due_csat_surveys"), false);
});

Deno.test("csat-dispatch: cron secret errado devolve 401", async () => {
  const { client, fake } = fakeSupabase();
  const res = await handleCsatDispatch(pedido({ "x-cron-secret": "errado" }), injetado(client));
  await res.body?.cancel();
  assertEquals(res.status, 401);
  assertEquals(fake.tabelas.length, 0);
});

Deno.test("csat-dispatch: usuário autenticado sem papel admin/supervisor recebe 403", async () => {
  const { client, fake } = fakeSupabase({ privilegiado: false });
  const res = await handleCsatDispatch(pedido({ authorization: "Bearer jwt-agente" }), injetado(client));
  await res.body?.cancel();
  assertEquals(res.status, 403);
  assertEquals(fake.tabelas.length, 0);
  assertEquals(fake.rpcs.some((r) => r.nome === "claim_due_csat_surveys"), false);
});

Deno.test("csat-dispatch: admin/supervisor autenticado é autorizado", async () => {
  const { client } = fakeSupabase({ privilegiado: true, convites: [] });
  const res = await handleCsatDispatch(pedido({ authorization: "Bearer jwt-admin" }), injetado(client));
  const corpo = await res.json();
  assertEquals(res.status, 200);
  assertEquals(corpo.claimed, 0);
});

const CASOS_SEM_CLAIM: Array<[string, FakeOpts]> = [
  ["config inexistente", { config: null }],
  ["config desligada", { config: { is_enabled: false, whatsapp_connection_id: CONEXAO } }],
  ["config ligada sem conexão", { config: { is_enabled: true, whatsapp_connection_id: null } }],
  ["conexão desconectada", { conexao: { ...CONEXAO_OK, status: "disconnected" } }],
  ["conexão sem instance_id", { conexao: { ...CONEXAO_OK, instance_id: null } }],
  ["conexão inexistente", { conexao: null }],
  ["instância pausada", { pausada: true }],
  ["instância sem token", { tokenInstancia: null }],
];

for (const [nome, opts] of CASOS_SEM_CLAIM) {
  Deno.test(`csat-dispatch: ${nome} não reivindica convite e não envia`, async () => {
    const { client, fake } = fakeSupabase({ ...opts, convites: [CONVITE_A] });
    await comEvolution({}, async (posts) => {
      const res = await handleCsatDispatch(comCron(), injetado(client));
      const corpo = await res.json();
      assertEquals(res.status, 200);
      assertEquals(corpo.claimed, 0);
      assertEquals(posts.length, 0);
      assertEquals(fake.rpcs.some((r) => r.nome === "claim_due_csat_surveys"), false);
      assertEquals(fake.updates.length, 0);
      assertEquals(fake.inserts.length, 0);
    });
  });
}

Deno.test("csat-dispatch: claim vazio responde 200 sem envio", async () => {
  const { client, fake } = fakeSupabase({ convites: [] });
  await comEvolution({}, async (posts) => {
    const res = await handleCsatDispatch(comCron(), injetado(client));
    const corpo = await res.json();
    assertEquals(res.status, 200);
    assertEquals(corpo.claimed, 0);
    assertEquals(posts.length, 0);
    const claim = fake.rpcs.find((r) => r.nome === "claim_due_csat_surveys");
    assertEquals(claim?.args, { p_limit: CSAT_BATCH_LIMIT });
    assertEquals(CSAT_BATCH_LIMIT <= 10, true);
  });
});

Deno.test("csat-dispatch: falha do claim devolve 500 e não envia", async () => {
  const { client } = fakeSupabase({ claimErro: true });
  await comEvolution({}, async (posts) => {
    const res = await handleCsatDispatch(comCron(), injetado(client));
    await res.body?.cancel();
    assertEquals(res.status, 500);
    assertEquals(posts.length, 0);
  });
});

Deno.test("csat-dispatch: envio ok manda um POST por convite e grava a saída em messages", async () => {
  const { client, fake } = fakeSupabase({ convites: [CONVITE_A, CONVITE_B] });
  await comEvolution({}, async (posts) => {
    const res = await handleCsatDispatch(comCron(), injetado(client));
    const corpo = await res.json();
    assertEquals(res.status, 200);
    assertEquals([corpo.claimed, corpo.sent, corpo.failed], [2, 2, 0]);
    assertEquals(posts.length, 2);
    assertEquals(posts.every((p) => p.url.startsWith(EVOLUTION)), true);
    // telefone vai só com dígitos
    assertEquals(posts[0].corpo.Phone ?? posts[0].corpo.number, "5511999990001");
    // nenhuma linha revertida
    assertEquals(fake.updates.length, 0);
    assertEquals(fake.inserts.length, 2);
    assertEquals(fake.inserts[0], {
      tabela: "messages",
      linha: {
        contact_id: "c1",
        whatsapp_connection_id: CONEXAO,
        content: CONVITE_A.message_text,
        message_type: "text",
        sender: "agent",
        status: "sent",
        is_read: true,
        external_id: "wa-5511999990001",
      },
    });
  });
});

Deno.test("csat-dispatch: HTTP 500 do provedor reverte só o convite que falhou e segue o lote", async () => {
  const { client, fake } = fakeSupabase({ convites: [CONVITE_A, CONVITE_B] });
  await comEvolution({ statusPorNumero: { "5511999990001": 500 } }, async (posts) => {
    const res = await handleCsatDispatch(comCron(), injetado(client));
    const corpo = await res.json();
    assertEquals(res.status, 200);
    assertEquals([corpo.sent, corpo.failed], [1, 1]);
    assertEquals(posts.length, 2);
    assertEquals(fake.updates, [{
      tabela: "csat_surveys",
      valores: { status: "failed" },
      filtros: [["id", "s1"], ["status", "sent"]],
    }]);
    assertEquals(fake.inserts.length, 1);
    assertEquals(fake.inserts[0].linha.contact_id, "c2");
  });
});

Deno.test("csat-dispatch: exceção de rede no envio reverte para failed sem retry", async () => {
  const { client, fake } = fakeSupabase({ convites: [CONVITE_B] });
  await comEvolution({ excecaoPorNumero: ["5511999990002"] }, async (posts) => {
    const res = await handleCsatDispatch(comCron(), injetado(client));
    const corpo = await res.json();
    assertEquals([corpo.sent, corpo.failed], [0, 1]);
    assertEquals(posts.length, 1);
    assertEquals(fake.updates.map((u) => u.filtros), [[["id", "s2"], ["status", "sent"]]]);
    assertEquals(fake.inserts.length, 0);
  });
});

Deno.test("csat-dispatch: telefone inválido e texto vazio viram failed sem chamar o provedor", async () => {
  const semFone: Convite = { id: "s3", contact_id: "c3", phone: "abc@lid", message_text: "Oi" };
  const semTexto: Convite = { id: "s4", contact_id: "c4", phone: "5511999990004", message_text: "   " };
  const { client, fake } = fakeSupabase({ convites: [semFone, semTexto] });
  await comEvolution({}, async (posts) => {
    const res = await handleCsatDispatch(comCron(), injetado(client));
    const corpo = await res.json();
    assertEquals([corpo.claimed, corpo.sent, corpo.failed], [2, 0, 2]);
    assertEquals(posts.length, 0);
    assertEquals(fake.updates.map((u) => u.filtros[0]), [["id", "s3"], ["id", "s4"]]);
  });
});

Deno.test("csat-dispatch: falha ao gravar o histórico não reverte o convite já enviado", async () => {
  const { client, fake } = fakeSupabase({ convites: [CONVITE_A], insertMessagesErro: true });
  await comEvolution({}, async (posts) => {
    const res = await handleCsatDispatch(comCron(), injetado(client));
    const corpo = await res.json();
    assertEquals([corpo.sent, corpo.failed], [1, 0]);
    assertEquals(posts.length, 1);
    assertEquals(fake.updates.length, 0);
  });
});

Deno.test("csat-dispatch: orçamento de tempo esgotado devolve a 'scheduled' o que não foi tentado", async () => {
  const { client, fake } = fakeSupabase({ convites: [CONVITE_A, CONVITE_B, { ...CONVITE_B, id: "s5", contact_id: "c5", phone: "5511999990005" }] });
  await comEvolution({}, async (posts) => {
    // 1ª leitura = início; 2ª (antes do 1º envio) dentro do orçamento; 3ª (antes do 2º) estourada.
    const leituras = [0, 0, CSAT_WALL_BUDGET_MS];
    let i = 0;
    const relogio = () => leituras[Math.min(i++, leituras.length - 1)];
    const res = await handleCsatDispatch(comCron(), injetado(client), relogio);
    const corpo = await res.json();
    assertEquals(res.status, 200);
    assertEquals([corpo.claimed, corpo.sent, corpo.failed, corpo.released], [3, 1, 0, 2]);
    assertEquals(posts.length, 1);
    assertEquals(fake.inserts.length, 1);
    assertEquals(fake.updates, [{
      tabela: "csat_surveys",
      valores: { status: "scheduled" },
      filtros: [["id", ["s2", "s5"]], ["status", "sent"]],
    }]);
  });
});
