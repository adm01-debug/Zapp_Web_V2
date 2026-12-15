/**
 * R2-API-022 — contrato executável do auto-close-conversations.
 *
 * Trava o que a decisão de decomposição (2026-10-04) promete:
 *   1. sem identidade → 401; x-cron-secret inválido → 401; CRON_SECRET vazio/ausente
 *      NÃO habilita o caminho do cron (fail-closed) → 401;
 *   2. usuário comum (JWT válido sem papel admin/supervisor) → 403; JWT inválido → 401;
 *   3. admin/supervisor e x-cron-secret válido → autorizados (scan roda, fecha 200);
 *   4. nenhuma rejeição toca o banco: zero scan (.from), zero insert e zero update.
 *
 * Roda sem rede, sem banco e sem env: tudo entra por `injected`.
 * Comando do CI: deno test --config scripts/ci/deno.json --frozen --allow-env <este arquivo>
 */
import { handleAutoCloseConversations, CRON_SECRET_HEADER, CRON_SECRET_ENV } from "./index.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const TEST_CRON_SECRET = "cron-secret-auto-close-64chars-for-timing-safe-comparison-xxxxx";

interface ServiceCtx {
  tables: string[];
  selects: string[];
  inserts: Array<{ table: string; row: unknown }>;
  updates: Array<{ table: string; row: unknown }>;
  /** Toda chamada de builder (eq/lt/not/in/is/limit/order) por tabela, com os argumentos — prova do filtro aplicado. */
  calls: Array<{ table: string; method: string; args: unknown[] }>;
  /** Toda chamada `.rpc(name, args)` feita pelo client, na ordem em que ocorreram. */
  rpcCalls: Array<{ name: string; args: unknown }>;
}

interface ServiceOpts {
  config?: unknown;
  staleContacts?: unknown[];
  /** Erro PostgREST devolvido pelo insert da tabela (valor fixo ou função da linha). */
  insertErrors?: Record<string, unknown>;
  /** Erro PostgREST devolvido pelo update da tabela (valor fixo ou função da linha). */
  updateErrors?: Record<string, unknown>;
  /** Erro devolvido por `supabase.rpc(name, ...)` (valor fixo ou função dos args). */
  rpcErrors?: Record<string, unknown>;
  /** `data` devolvido por `supabase.rpc(name, ...)` quando não há erro (ex.: cron secret do Vault). */
  rpcData?: Record<string, unknown>;
}

/** Permite injetar o erro por linha (ex.: só o 2º contato falha), como o PostgREST faz. */
function resolveInjectedError(injected: unknown, row: Record<string, unknown>): unknown {
  if (typeof injected === "function") {
    return (injected as (r: Record<string, unknown>) => unknown)(row);
  }
  return injected ?? null;
}

/**
 * Client service role falso: responde `auto_close_config`/`contacts` conforme a
 * cadeia PostgREST capturada e registra TODO acesso de tabela, insert, update e
 * RPC — é assim que o teste prova "nenhum efeito após rejeição" e cobre a RPC
 * `close_conversation_atomic` (PK-02) e o fallback de cron secret no Vault (PK-22).
 */
function makeServiceClient(opts: ServiceOpts = {}): { client: unknown; ctx: ServiceCtx } {
  const ctx: ServiceCtx = { tables: [], selects: [], inserts: [], updates: [], calls: [], rpcCalls: [] };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function from(table: string): any {
    ctx.tables.push(table);
    let mode: "select" | "insert" | "update" = "select";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b: Record<string, any> = {};
    const track = (method: string) => (...args: unknown[]) => {
      ctx.calls.push({ table, method, args });
      return b;
    };
    b.select = () => {
      ctx.selects.push(table);
      mode = "select";
      return b;
    };
    b.eq = track("eq");
    b.lt = track("lt");
    b.not = track("not");
    b.in = track("in");
    b.is = track("is");
    b.limit = track("limit");
    b.order = track("order");
    b.maybeSingle = () =>
      Promise.resolve({ data: table === "auto_close_config" ? (opts.config ?? null) : null, error: null });
    b.insert = (row: Record<string, unknown>) => {
      ctx.inserts.push({ table, row });
      return Promise.resolve({ data: null, error: resolveInjectedError(opts.insertErrors?.[table], row) });
    };
    b.update = (row: Record<string, unknown>) => {
      ctx.updates.push({ table, row });
      mode = "update";
      return b;
    };
    b.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => {
      let value: { data: unknown; error: unknown };
      if (mode === "update") {
        value = { data: null, error: resolveInjectedError(opts.updateErrors?.[table], {}) };
      } else if (table === "contacts") {
        value = { data: opts.staleContacts ?? [], error: null };
      } else {
        value = { data: null, error: null };
      }
      return Promise.resolve(value).then(res, rej);
    };
    b.catch = (rej: (e: unknown) => unknown) => Promise.resolve().catch(rej);
    return b;
  }
  function rpc(name: string, args?: unknown): Promise<{ data: unknown; error: unknown }> {
    ctx.rpcCalls.push({ name, args });
    const error = resolveInjectedError(opts.rpcErrors?.[name], (args ?? {}) as Record<string, unknown>);
    const data = error ? null : opts.rpcData?.[name] ?? null;
    return Promise.resolve({ data, error });
  }
  return { client: { from, rpc }, ctx };
}

interface AuthClientOpts {
  userId?: string | null;
  userError?: unknown;
  isAdmin?: boolean;
  roleError?: unknown;
}

/** Client anon falso: getUser resolve o usuário e rpc resolve o papel admin/supervisor. */
function makeAuthClient(opts: AuthClientOpts = {}): unknown {
  return {
    auth: {
      getUser: () =>
        Promise.resolve({
          data: { user: opts.userId ? { id: opts.userId } : null },
          error: opts.userError ?? null,
        }),
    },
    rpc: () => Promise.resolve({ data: opts.isAdmin ?? false, error: opts.roleError ?? null }),
  };
}

function makeRequest(opts: { cronSecret?: string; bearer?: string } = {}): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.cronSecret !== undefined) headers[CRON_SECRET_HEADER] = opts.cronSecret;
  if (opts.bearer !== undefined) headers["Authorization"] = `Bearer ${opts.bearer}`;
  return new Request("https://edge.test/auto-close-conversations", { method: "POST", headers, body: "{}" });
}

function makeDeps(o: { serviceClient: unknown; authClient?: unknown; cronSecret?: string }): {
  supabase: unknown;
  authClient?: unknown;
  cronSecret?: string;
  env: (key: string) => string | undefined;
} {
  return {
    supabase: o.serviceClient,
    authClient: o.authClient,
    cronSecret: o.cronSecret,
    env: (key: string) => (key === "SUPABASE_URL" ? "https://supabase-test.example" : undefined),
  };
}

function assertNoEffects(ctx: ServiceCtx, label: string): void {
  assert(ctx.tables.length === 0, `${label}: nenhum .from()/scan pode ocorrer (tocou ${ctx.tables.join(",")})`);
  assert(ctx.selects.length === 0, `${label}: nenhum select pode ocorrer (${ctx.selects.length})`);
  assert(ctx.inserts.length === 0, `${label}: nenhum insert/encerramento pode ocorrer (${ctx.inserts.length})`);
  assert(ctx.updates.length === 0, `${label}: nenhum update pode ocorrer (${ctx.updates.length})`);
}

// --------------------------------------------------------------------------- auth

Deno.test("R2-API-022: sem identidade → 401 e nenhum scan/efeito", async () => {
  const { client, ctx } = makeServiceClient();
  const res = await handleAutoCloseConversations(
    makeRequest(),
    makeDeps({ serviceClient: client, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 401, `esperado 401, recebido ${res.status}`);
  const body = await res.json();
  assert(body.error === "Unauthorized", `body inesperado: ${JSON.stringify(body)}`);
  assertNoEffects(ctx, "sem identidade");
});

Deno.test("R2-API-022: x-cron-secret inválido → 401 e nenhum scan/efeito", async () => {
  const { client, ctx } = makeServiceClient();
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: "segredo-errado" }),
    makeDeps({ serviceClient: client, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 401, `esperado 401, recebido ${res.status}`);
  assertNoEffects(ctx, "cron inválido");
});

Deno.test(`R2-API-022: ${CRON_SECRET_ENV} vazio não habilita cron → 401 (fail-closed)`, async () => {
  const { client, ctx } = makeServiceClient();
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: TEST_CRON_SECRET }),
    makeDeps({ serviceClient: client, cronSecret: "" }),
  );
  assert(res.status === 401, `esperado 401, recebido ${res.status}`);
  // PK-22: sem CRON_SECRET (env), o gate tenta o fallback do Vault — aqui sem
  // segredo configurado (rpcData vazio), então continua fail-closed.
  assert(
    ctx.rpcCalls.length === 1 && ctx.rpcCalls[0].name === "get_auto_close_conversations_cron_secret",
    `esperava 1 chamada ao fallback do Vault, recebido ${JSON.stringify(ctx.rpcCalls)}`,
  );
  assertNoEffects(ctx, "cron sem segredo configurado");
});

Deno.test("PK-22: sem CRON_SECRET (env), cron secret dedicado do Vault autoriza (200)", async () => {
  const { client, ctx } = makeServiceClient({
    config: null,
    staleContacts: [],
    rpcData: { get_auto_close_conversations_cron_secret: TEST_CRON_SECRET },
  });
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: TEST_CRON_SECRET }),
    makeDeps({ serviceClient: client, cronSecret: "" }),
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  assert(
    ctx.rpcCalls.some((c) => c.name === "get_auto_close_conversations_cron_secret"),
    "deve consultar o segredo dedicado do Vault quando CRON_SECRET (env) está vazio",
  );
  assert(ctx.selects.includes("auto_close_config"), "o scan de auto_close_config deve ocorrer após autorizar");
});

Deno.test("PK-22: Vault sem o segredo (RPC com erro) não autoriza o cron → 401", async () => {
  const { client, ctx } = makeServiceClient({
    rpcErrors: { get_auto_close_conversations_cron_secret: { message: "function not found" } },
  });
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: TEST_CRON_SECRET }),
    makeDeps({ serviceClient: client, cronSecret: "" }),
  );
  assert(res.status === 401, `esperado 401, recebido ${res.status}`);
  assertNoEffects(ctx, "cron com RPC do Vault falhando");
});

Deno.test("R2-API-022: usuário comum (JWT válido, papel ausente) → 403 e nenhum scan/efeito", async () => {
  const { client, ctx } = makeServiceClient();
  const authClient = makeAuthClient({ userId: "u-comum", isAdmin: false });
  const res = await handleAutoCloseConversations(
    makeRequest({ bearer: "jwt-de-usuario-comum" }),
    makeDeps({ serviceClient: client, authClient, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 403, `esperado 403, recebido ${res.status}`);
  const body = await res.json();
  assert(body.error === "Forbidden", `body inesperado: ${JSON.stringify(body)}`);
  assertNoEffects(ctx, "usuário comum");
});

Deno.test("R2-API-022: JWT inválido/vencido → 401 e nenhum scan/efeito", async () => {
  const { client, ctx } = makeServiceClient();
  const authClient = makeAuthClient({ userId: null, userError: new Error("invalid token") });
  const res = await handleAutoCloseConversations(
    makeRequest({ bearer: "jwt-invalido" }),
    makeDeps({ serviceClient: client, authClient, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 401, `esperado 401, recebido ${res.status}`);
  assertNoEffects(ctx, "jwt inválido");
});

// --------------------------------------------------------------------------- admissão

Deno.test("R2-API-022: admin/supervisor → autorizado e o scan roda (200)", async () => {
  const { client, ctx } = makeServiceClient({ config: null, staleContacts: [] });
  const authClient = makeAuthClient({ userId: "u-admin", isAdmin: true });
  const res = await handleAutoCloseConversations(
    makeRequest({ bearer: "jwt-de-admin" }),
    makeDeps({ serviceClient: client, authClient, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const body = await res.json();
  assert(body.message === "Auto-close is disabled", `body inesperado: ${JSON.stringify(body)}`);
  assert(ctx.selects.includes("auto_close_config"), "o scan de auto_close_config deve ocorrer após autorizar");
});

Deno.test("R2-API-022: x-cron-secret válido → autorizado e o scan roda (200)", async () => {
  const { client, ctx } = makeServiceClient({ config: null, staleContacts: [] });
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: TEST_CRON_SECRET }),
    makeDeps({ serviceClient: client, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const body = await res.json();
  assert(body.message === "Auto-close is disabled", `body inesperado: ${JSON.stringify(body)}`);
  assert(ctx.selects.includes("auto_close_config"), "o scan de auto_close_config deve ocorrer após autorizar");
});

Deno.test("R2-API-022: fluxo autorizado encerra conversas stale (mensagem + fechamento + desatribuição)", async () => {
  const config = { is_enabled: true, inactivity_hours: 24, close_message: "Conversa encerrada por inatividade." };
  const staleContacts = [{ id: "c-1", name: "Contato", phone: "+55", assigned_to: "p-1" }];
  const { client, ctx } = makeServiceClient({ config, staleContacts });
  const authClient = makeAuthClient({ userId: "u-admin", isAdmin: true });
  const res = await handleAutoCloseConversations(
    makeRequest({ bearer: "jwt-de-admin" }),
    makeDeps({ serviceClient: client, authClient, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const body = await res.json();
  assert(body.closed === 1, `esperado closed:1, recebido ${JSON.stringify(body)}`);
  assert(ctx.inserts.some((i) => i.table === "messages"), "deve inserir a mensagem de fechamento");
  // PK-02: o fechamento agora é a RPC canônica, não um insert manual.
  const closureCall = ctx.rpcCalls.find((c) => c.name === "close_conversation_atomic");
  assert(closureCall !== undefined, "deve chamar a RPC close_conversation_atomic");
  const closureArgs = closureCall?.args as Record<string, unknown>;
  assert(closureArgs.p_contact_id === "c-1", `p_contact_id inesperado: ${JSON.stringify(closureArgs)}`);
  assert(closureArgs.p_close_reason === "inactivity", `p_close_reason inesperado: ${JSON.stringify(closureArgs)}`);
  assert(closureArgs.p_outcome === "auto_closed", `p_outcome inesperado: ${JSON.stringify(closureArgs)}`);
  assert(typeof closureArgs.p_client_request_id === "string" && closureArgs.p_client_request_id.length > 0,
    "p_client_request_id deve ser um uuid gerado por chamada");
  assert(ctx.updates.some((u) => u.table === "contacts"), "deve desatribuir o contato");
});

Deno.test("PK-01: a busca de conversas stale filtra status open/waiting, exclui deletados e limita o lote", async () => {
  const config = { is_enabled: true, inactivity_hours: 24, close_message: null };
  const { client, ctx } = makeServiceClient({ config, staleContacts: [] });
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: TEST_CRON_SECRET }),
    makeDeps({ serviceClient: client, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const contactCalls = ctx.calls.filter((c) => c.table === "contacts");
  const inCall = contactCalls.find((c) => c.method === "in");
  assert(
    inCall && inCall.args[0] === "conversation_status" && JSON.stringify(inCall.args[1]) === JSON.stringify(["open", "waiting"]),
    `esperava .in("conversation_status", ["open","waiting"]), recebido ${JSON.stringify(contactCalls)}`,
  );
  const isCall = contactCalls.find((c) => c.method === "is");
  assert(
    isCall && isCall.args[0] === "deleted_at" && isCall.args[1] === null,
    `esperava .is("deleted_at", null), recebido ${JSON.stringify(contactCalls)}`,
  );
  const limitCall = contactCalls.find((c) => c.method === "limit");
  assert(limitCall && limitCall.args[0] === 200, `esperava .limit(200), recebido ${JSON.stringify(contactCalls)}`);
});

// ------------------------------------------------- R2-API-028 / item #203
//
// O defeito: o laço ignorava o `error` das três escritas e somava `closed++`
// de qualquer jeito — o relatório do cron anunciava encerramento que não
// aconteceu. Agora só conta quando TODAS as escritas da conversa concluem.

const CLOSABLE_CONFIG = {
  is_enabled: true,
  inactivity_hours: 24,
  close_message: "Conversa encerrada por inatividade.",
};
const ONE_STALE = [{ id: "c-1", name: "Contato", phone: "+55", assigned_to: "p-1" }];

function makeCloseRun(opts: {
  insertErrors?: Record<string, unknown>;
  updateErrors?: Record<string, unknown>;
  rpcErrors?: Record<string, unknown>;
  staleContacts?: unknown[];
}) {
  const { client, ctx } = makeServiceClient({
    config: CLOSABLE_CONFIG,
    staleContacts: opts.staleContacts ?? ONE_STALE,
    insertErrors: opts.insertErrors,
    updateErrors: opts.updateErrors,
    rpcErrors: opts.rpcErrors,
  });
  return { client, ctx };
}

Deno.test("R2-API-028: mensagem de fechamento falha → NÃO conta encerramento", async () => {
  const { client, ctx } = makeCloseRun({ insertErrors: { messages: { message: "insert denied" } } });
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: TEST_CRON_SECRET }),
    makeDeps({ serviceClient: client, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const body = await res.json();
  assert(body.closed === 0, `não pode contar encerramento: ${JSON.stringify(body)}`);
  assert(body.failed === 1, `deve reportar 1 falha: ${JSON.stringify(body)}`);
  assert(ctx.inserts.some((i) => i.table === "messages"), "a tentativa de mensagem tem de ter ocorrido");
});

Deno.test("R2-API-028/PK-02: RPC close_conversation_atomic falha (ex.: já fechado) → NÃO conta encerramento e não manda despedida nem desatribui", async () => {
  const { client, ctx } = makeCloseRun({
    rpcErrors: { close_conversation_atomic: { code: "23514", message: "invalid_transition" } },
  });
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: TEST_CRON_SECRET }),
    makeDeps({ serviceClient: client, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const body = await res.json();
  assert(body.closed === 0, `não pode contar encerramento: ${JSON.stringify(body)}`);
  assert(body.failed === 1, `deve reportar 1 falha: ${JSON.stringify(body)}`);
  assert(
    ctx.rpcCalls.some((c) => c.name === "close_conversation_atomic"),
    "a tentativa de fechamento pela RPC tem de ter ocorrido",
  );
  assert(ctx.inserts.length === 0, "RPC falhando não deve mandar a mensagem de despedida");
  assert(ctx.updates.length === 0, "RPC falhando não deve desatribuir o contato");
});

Deno.test("R2-API-028: desatribuição falha → NÃO conta encerramento", async () => {
  const { client, ctx } = makeCloseRun({ updateErrors: { contacts: { message: "update denied" } } });
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: TEST_CRON_SECRET }),
    makeDeps({ serviceClient: client, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const body = await res.json();
  assert(body.closed === 0, `não pode contar encerramento: ${JSON.stringify(body)}`);
  assert(body.failed === 1, `deve reportar 1 falha: ${JSON.stringify(body)}`);
  assert(ctx.updates.some((u) => u.table === "contacts"), "a tentativa de desatribuição tem de ter ocorrido");
});

Deno.test("R2-API-028: contagem é por conversa — 1 fecha, 1 falha", async () => {
  const { client } = makeCloseRun({
    staleContacts: [...ONE_STALE, { id: "c-2", name: "Outro", phone: "+55", assigned_to: "p-2" }],
    rpcErrors: {
      close_conversation_atomic: (args: Record<string, unknown>) =>
        args.p_contact_id === "c-2" ? { message: "closure denied" } : null,
    },
  });
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: TEST_CRON_SECRET }),
    makeDeps({ serviceClient: client, cronSecret: TEST_CRON_SECRET }),
  );
  assert(res.status === 200, `esperado 200, recebido ${res.status}`);
  const body = await res.json();
  assert(body.closed === 1, `esperado closed:1, recebido ${JSON.stringify(body)}`);
  assert(body.failed === 1, `esperado failed:1, recebido ${JSON.stringify(body)}`);
});

Deno.test("R2-API-028: conversa sem falha continua contando (guarda de regressão)", async () => {
  const { client } = makeCloseRun({});
  const res = await handleAutoCloseConversations(
    makeRequest({ cronSecret: TEST_CRON_SECRET }),
    makeDeps({ serviceClient: client, cronSecret: TEST_CRON_SECRET }),
  );
  const body = await res.json();
  assert(body.closed === 1, `esperado closed:1, recebido ${JSON.stringify(body)}`);
  assert(body.failed === 0, `esperado failed:0, recebido ${JSON.stringify(body)}`);
});
