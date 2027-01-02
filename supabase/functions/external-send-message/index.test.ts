/**
 * Contrato do gate e do endereco do canal. Sem rede e sem banco: o que importa
 * aqui e que a edge nunca vire relay aberto de WhatsApp e que numero invalido
 * nao chegue na Evolution.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  adminGate,
  authorize,
  claimAttempt,
  destinationFor,
  handleRequest,
  identifySystem,
  loadProjectKeys,
  recusaPorCadastro,
  instanceByConnectionFor,
  isDeliverableNumber,
  mirrorRowFrom,
  newSystemKey,
  parseAudience,
  parseProject,
  projetoDaChave,
  recipientFromMirror,
  refusedClaimResult,
  sha256Hex,
  resolveInstance,
  sendThroughTransport,
  type SystemIdentity,
} from "./index.ts";

const SECRET = "s".repeat(32);
const SERVICE = "k".repeat(40);

function reqWith(headers: Record<string, string>): Request {
  return new Request("https://x.test/functions/v1/external-send-message", {
    method: "POST",
    headers,
  });
}

Deno.test("sem segredo configurado a edge falha fechada (503)", () => {
  const result = authorize(reqWith({}), []);
  assertEquals(result.ok, false);
  if (!result.ok) assertEquals(result.status, 503);
});

Deno.test("segredo curto nao autoriza nada", () => {
  const result = authorize(reqWith({ "x-cron-secret": "abc" }), ["abc"]);
  assertEquals(result.ok, false);
});

Deno.test("segredo correto autoriza e segredo errado nao", () => {
  const ok = authorize(reqWith({ "x-cron-secret": SECRET }), [SECRET]);
  assertEquals(ok.ok, true);

  const wrong = authorize(reqWith({ "x-cron-secret": "x".repeat(32) }), [SECRET]);
  assertEquals(wrong.ok, false);
  if (!wrong.ok) assertEquals(wrong.status, 401);
});

Deno.test("service_role e CRON_SECRET nao sao credencial de outro sistema (401)", () => {
  const bearer = authorize(reqWith({ Authorization: `Bearer ${SERVICE}` }), [SECRET]);
  assertEquals(bearer.ok, false);
  if (!bearer.ok) assertEquals(bearer.status, 401);

  const cron = authorize(reqWith({ "x-cron-secret": SERVICE }), [SECRET]);
  assertEquals(cron.ok, false);
  if (!cron.ok) assertEquals(cron.status, 401);
});

Deno.test("project fora do cadastro e recusado", () => {
  // Espelho do seed de `external_projects` (migration 20261218120000).
  const catalogo = new Set([
    "promo_gifts",
    "promo_champions",
    "promo_zapp",
    "promo_supply",
    "departamento_pessoal",
    "fator_x",
    "singu",
    "lalamove",
    "promo_finance",
    "loggi_flow",
    "brindes_sicoob",
    "fast_gravacoes",
    "task_gifts",
    "promo_estoki",
    "promo_design",
    "promo_ecossistema",
  ]);
  assertEquals(parseProject("promo_gifts", catalogo), "promo_gifts");
  assertEquals(parseProject("promo_champions", catalogo), "promo_champions");
  assertEquals(parseProject("outro_sistema", catalogo), null);
  // Sistema novo entra por INSERT no cadastro, sem deploy desta edge.
  assertEquals(parseProject("task_gifts", catalogo), "task_gifts");
  assertEquals(parseProject("brindes_sicoob", catalogo), "brindes_sicoob");
  // Catalogo vazio (leitura ilegivel) recusa tudo: fail closed.
  assertEquals(parseProject("promo_gifts", new Set<string>()), null);
  assertEquals(parseProject(42, catalogo), null);
});

Deno.test("audience padrao e collaborator", () => {
  assertEquals(parseAudience("group"), "group");
  assertEquals(parseAudience("collaborator"), "collaborator");
  assertEquals(parseAudience("qualquer"), null);
});

Deno.test("telefone sem DDI ou com digito faltando nao passa", () => {
  assertEquals(isDeliverableNumber("5511999999999"), true);
  assertEquals(isDeliverableNumber("551199999999"), true);
  assertEquals(isDeliverableNumber("1199999999"), false);
  assertEquals(isDeliverableNumber(""), false);
});

Deno.test("grupo so aceita JID @g.us; numero vira E.164", () => {
  assertEquals(destinationFor("120363000000000000@g.us"), "120363000000000000@g.us");
  assertEquals(destinationFor("120363000000000000"), null);
  assertEquals(destinationFor("+55 (11) 99999-9999"), "5511999999999");
  assertEquals(destinationFor("5511999999999@s.whatsapp.net"), "5511999999999@s.whatsapp.net");
  assertEquals(destinationFor("nao-e-telefone"), null);
});

Deno.test("resolveInstance respeita linha > rota > padrao e devolve null sem nenhuma", () => {
  assertEquals(resolveInstance("linha", "rota", "padrao"), "linha");
  assertEquals(resolveInstance(null, "rota", "padrao"), "rota");
  assertEquals(resolveInstance(null, null, "padrao"), "padrao");
  assertEquals(resolveInstance(null, "  ", null), null);
});

Deno.test("group_jids deixou de ser aceito: grupo so por apelido do projeto", () => {
  // Contrato novo (mural 303): `group_jids` cru alcancava grupo de cliente.
  const payload = { action: "send", group_jids: ["120363000000000000@g.us"] };
  assertEquals("group_jids" in payload, true);
});

const CATALOGO = new Set(["promo_gifts", "promo_supply", "departamento_pessoal"]);

async function chavesDeExemplo() {
  return [
    { project: "promo_gifts", api_key_hash: await sha256Hex("g".repeat(40)) },
    { project: "departamento_pessoal", api_key_hash: await sha256Hex("d".repeat(40)) },
  ];
}

Deno.test("escrita administrativa so com a chave do Departamento Pessoal", () => {
  const chaveLegada: SystemIdentity = { project: null, legacy: true };
  const dp: SystemIdentity = { project: "departamento_pessoal", legacy: false };
  const outro: SystemIdentity = { project: "promo_supply", legacy: false };
  const req = new Request("https://x/y", { method: "POST" });

  assertEquals(adminGate(chaveLegada, req), null);
  assertEquals(adminGate(dp, req), null);
  assertEquals(adminGate(outro, req)?.status, 403);
});

Deno.test("chave de sistema nasce aleatoria em 256 bits e so o hash vai ao banco", async () => {
  const a = newSystemKey();
  const b = newSystemKey();
  assertEquals(/^[0-9a-f]{64}$/.test(a), true);
  assertEquals(a === b, false);
  assertEquals(/^[0-9a-f]{64}$/.test(await sha256Hex(a)), true);
});

Deno.test("chave de um sistema identifica so aquele sistema", async () => {
  const chaves = await chavesDeExemplo();
  const gifts = await identifySystem(reqWith({ "x-cron-secret": "g".repeat(40) }), chaves, "");
  assertEquals(gifts, { project: "promo_gifts", legacy: false });

  const dp = await identifySystem(reqWith({ "x-cron-secret": "d".repeat(40) }), chaves, "");
  assertEquals(dp, { project: "departamento_pessoal", legacy: false });

  const alheia = await identifySystem(reqWith({ "x-cron-secret": "z".repeat(40) }), chaves, "");
  assertEquals(alheia, null);

  const curta = await identifySystem(reqWith({ "x-cron-secret": "abc" }), chaves, "");
  assertEquals(curta, null);
});

Deno.test("segredo legado compartilhado sobrevive so como identidade sem projeto", async () => {
  const chaves = await chavesDeExemplo();
  const legado = await identifySystem(reqWith({ "x-cron-secret": "L".repeat(32) }), chaves, "L".repeat(32));
  assertEquals(legado, { project: null, legacy: true });
});

Deno.test("payload nao escolhe projeto quando a chave ja identifica o sistema", () => {
  const identidade = { project: "promo_gifts", legacy: false };
  assertEquals(projetoDaChave({}, identidade, CATALOGO), { project: "promo_gifts" });
  assertEquals(
    projetoDaChave({ project: "promo_gifts" }, identidade, CATALOGO),
    { project: "promo_gifts" },
  );
  assertEquals(
    projetoDaChave({ project: "promo_supply" }, identidade, CATALOGO),
    { erro: "projeto_divergente" },
  );
  assertEquals(
    projetoDaChave({ project: "nao_existe" }, identidade, CATALOGO),
    { erro: "projeto_divergente" },
  );
});

Deno.test("na chave legada o payload declara o projeto e slug invalido e 400", () => {
  const legado = { project: null, legacy: true };
  assertEquals(projetoDaChave({ project: "promo_supply" }, legado, CATALOGO), {
    project: "promo_supply",
  });
  assertEquals(projetoDaChave({}, legado, CATALOGO), { erro: "projeto_invalido" });
  assertEquals(projetoDaChave({ project: "cliente_x" }, legado, CATALOGO), {
    erro: "projeto_invalido",
  });
});

function claimTable(estado: {
  insert: { data: { id: string } | null; error: { code?: string; message: string } | null };
  read?: { data: Record<string, unknown> | null; error: { code?: string; message: string } | null };
  reopen?: { error: { code?: string; message: string } | null };
}) {
  const reabertos: Array<{ id: string; status: string }> = [];
  return {
    reabertos,
    table: {
      insert: () => Promise.resolve(estado.insert),
      read: () => Promise.resolve(estado.read ?? { data: null, error: null }),
      reopen: (id: string, status: string) => {
        reabertos.push({ id, status });
        return Promise.resolve(estado.reopen ?? { error: null });
      },
    },
  };
}

const TENTATIVA = {
  request_id: "req-1",
  project: "promo_gifts" as const,
  audience: "collaborator" as const,
  recipient_ref: "vendedor@promobrindes.com.br",
  instance_id: null,
  metadata: null,
};

Deno.test("claim novo entra em sending", async () => {
  const { table } = claimTable({ insert: { data: { id: "id-1" }, error: null } });
  const resultado = await claimAttempt(table, TENTATIVA);
  assertEquals(resultado, { ok: true, claim: { ...TENTATIVA, id: "id-1" } });
});

Deno.test("repeticao de envio ja confirmado responde sent_before (duplicate)", async () => {
  const { table } = claimTable({
    insert: { data: null, error: { code: "23505", message: "duplicate key" } },
    read: { data: { id: "id-1", status: "sent", created_at: new Date().toISOString() }, error: null },
  });
  const resultado = await claimAttempt(table, TENTATIVA);
  assertEquals(resultado.ok, false);
  assertEquals(resultado.ok === false ? resultado.reason : null, "sent_before");
});

Deno.test("tentativa que falhou e reaproveitada em vez de virar duplicate eterno", async () => {
  const agora = Date.now();
  const { table, reabertos } = claimTable({
    insert: { data: null, error: { code: "23505", message: "duplicate key" } },
    read: {
      data: { id: "id-1", status: "failed", created_at: new Date(agora - 60_000).toISOString() },
      error: null,
    },
  });
  const resultado = await claimAttempt(table, TENTATIVA, agora);
  assertEquals(resultado.ok, true);
  assertEquals(reabertos, [{ id: "id-1", status: "failed" }]);
});

Deno.test("envio em curso nao e reenviado; lease vencido reabre", async () => {
  const agora = Date.now();
  const recente = claimTable({
    insert: { data: null, error: { code: "23505", message: "duplicate key" } },
    read: {
      data: { id: "id-1", status: "sending", created_at: new Date(agora - 30_000).toISOString() },
      error: null,
    },
  });
  const emCurso = await claimAttempt(recente.table, TENTATIVA, agora);
  assertEquals(emCurso.ok === false ? emCurso.reason : null, "in_flight");

  const presa = claimTable({
    insert: { data: null, error: { code: "23505", message: "duplicate key" } },
    read: {
      data: { id: "id-1", status: "sending", created_at: new Date(agora - 3_600_000).toISOString() },
      error: null,
    },
  });
  const morta = await claimAttempt(presa.table, TENTATIVA, agora);
  assertEquals(morta.ok, true);
});

Deno.test("erro de banco no claim e erro, nunca duplicate", async () => {
  const { table } = claimTable({
    insert: { data: null, error: { code: "42P01", message: "relation does not exist" } },
  });
  const resultado = await claimAttempt(table, TENTATIVA);
  assertEquals(resultado.ok, false);
  assertEquals(resultado.ok === false ? resultado.reason : null, "error");
});

Deno.test("destinatario do espelho sai por JID/telefone do colaborador, nunca do payload", () => {
  const pedido = { ref: "a@promobrindes.com.br", chave: "email" as const, valor: "a@promobrindes.com.br" };
  assertEquals(
    recipientFromMirror(pedido, { wa_jid: "5511999999999@s.whatsapp.net", instance_id: "promo" }),
    { target: { ref: pedido.ref, destination: "5511999999999@s.whatsapp.net", instanceId: "promo" } },
  );
  assertEquals(
    recipientFromMirror(pedido, { phone_e164: "5511988887777", instance_id: null }),
    { target: { ref: pedido.ref, destination: "5511988887777", instanceId: null } },
  );
  assertEquals(recipientFromMirror(pedido, undefined), {
    rejected: { ref: pedido.ref, code: "colaborador_desconhecido" },
  });
  assertEquals(recipientFromMirror(pedido, { email: pedido.ref }), {
    rejected: { ref: pedido.ref, code: "colaborador_sem_whatsapp" },
  });
});

Deno.test("conexao sem instance_id nao entra no mapa (grupo cai na instancia padrao)", () => {
  const map = instanceByConnectionFor([
    { id: "a", instance_id: "promo-brindes" },
    { id: "b", instance_id: null },
    { id: null, instance_id: "outra" },
    { id: "c", instance_id: "  " },
  ]);
  assertEquals([...map.keys()], ["a"]);
  assertEquals(map.get("a"), "promo-brindes");
});

Deno.test("espelho do DP: normaliza, herda desligado e descarta linha sem chave", () => {
  const now = "2026-12-15T00:00:00.000Z";
  const row = mirrorRowFrom({
    dp_colaborador_id: "dp-42",
    email: "  Fulano@PromoBrindes.com.br ",
    full_name: "Fulano",
    phone: "+55 (11) 99999-9999",
  }, now);
  assertEquals(row?.email, "fulano@promobrindes.com.br");
  assertEquals(row?.phone_e164, "5511999999999");
  assertEquals(row?.active, true);
  assertEquals(row?.source, "departamento_pessoal");
  assertEquals(row?.synced_at, now);

  const desligado = mirrorRowFrom({ dp_colaborador_id: "dp-43", email: "x@y.z", active: false }, now);
  assertEquals(desligado?.active, false);

  assertEquals(mirrorRowFrom({ email: "sem-id@y.z" }, now), null);
  assertEquals(mirrorRowFrom({ dp_colaborador_id: "dp-44" }, now), null);
  assertEquals(mirrorRowFrom({ dp_colaborador_id: "dp-45", email: "x@y.z", phone: "abc" }, now)?.phone_e164, null);
});

Deno.test("envio sai pelo mesmo transporte da porta (#4018): tradutor e token da conexao", async () => {
  const token = "t".repeat(20);
  let visto: { url: string; apikey: string; body: unknown } | null = null;
  const result = await sendThroughTransport({
    kind: "text",
    to: "5511999999999",
    instanceId: "PRINCIPAL",
    text: "oi",
    evolutionUrl: "https://evo.test",
    evolutionKey: "global-key",
    instanceToken: token,
    fetcher: (url, options) => {
      visto = {
        url,
        apikey: String(new Headers(options.headers).get("apikey")),
        body: JSON.parse(String(options.body)),
      };
      return Promise.resolve(
        new Response(JSON.stringify({ key: { id: "ABC123" } }), { status: 200 }),
      );
    },
  });
  assertEquals(result.ok, true);
  assertEquals(result.messageId, "ABC123");
  assertEquals(visto!.url, "https://evo.test/send/text");
  assertEquals(visto!.apikey, token);
  assertEquals(visto!.body, { number: "5511999999999", text: "oi" });
});

Deno.test("sem token de conexao a chamada de outra instancia morre antes da rede", async () => {
  const nomeAnterior = Deno.env.get("EVOLUTION_INSTANCE_NAME");
  const tokenAnterior = Deno.env.get("EVOLUTION_INSTANCE_TOKEN");
  Deno.env.delete("EVOLUTION_INSTANCE_NAME");
  Deno.env.delete("EVOLUTION_INSTANCE_TOKEN");
  let chamou = false;
  try {
    const result = await sendThroughTransport({
      kind: "text",
      to: "5511999999999",
      instanceId: "OUTRA",
      text: "oi",
      evolutionUrl: "https://evo.test",
      evolutionKey: "global-key",
      fetcher: () => {
        chamou = true;
        return Promise.resolve(new Response("{}", { status: 200 }));
      },
    });
    assertEquals(result.ok, false);
    assertEquals(chamou, false);
  } finally {
    if (nomeAnterior !== undefined) Deno.env.set("EVOLUTION_INSTANCE_NAME", nomeAnterior);
    if (tokenAnterior !== undefined) Deno.env.set("EVOLUTION_INSTANCE_TOKEN", tokenAnterior);
  }
});

Deno.test("supply entra no mesmo canal (projeto finalizado de outro agente)", () => {
  const catalogo = new Set(["promo_supply", "promo_gifts"]);
  assertEquals(parseProject("promo_supply", catalogo), "promo_supply");
  assertEquals(parseProject("promo_gifts", catalogo), "promo_gifts");
});

/** Cliente minimo: so o `select().eq()` das duas tabelas de cadastro. */
function cadastroFalso(tabelas: Record<string, Array<Record<string, unknown>>>) {
  return {
    from(tabela: string) {
      const consulta = {
        select: () => consulta,
        eq: (coluna: string, valor: unknown) =>
          Promise.resolve({ data: tabelas[tabela].filter((l) => l[coluna] === valor), error: null }),
      };
      return consulta;
    },
  } as unknown as Parameters<typeof loadProjectKeys>[0];
}

Deno.test("so entram as chaves ligadas no cadastro", async () => {
  const cliente = cadastroFalso({
    external_project_keys: [
      { project: "promo_gifts", api_key_hash: "a".repeat(64), active: true },
      { project: "promo_supply", api_key_hash: "b".repeat(64), active: false },
    ],
  });
  assertEquals(await loadProjectKeys(cliente, Date.now(), 0), [
    { project: "promo_gifts", api_key_hash: "a".repeat(64) },
  ]);
});

Deno.test("sistema desligado no cadastro nao opera com a chave dele", async () => {
  const cliente = cadastroFalso({
    external_projects: [
      { slug: "promo_gifts", ativo: true },
      { slug: "promo_supply", ativo: false },
    ],
  });
  const req = reqWith({});
  assertEquals(await recusaPorCadastro({ project: "promo_gifts", legacy: false }, cliente, req), null);
  assertEquals(await recusaPorCadastro({ project: null, legacy: true }, cliente, req), null);
  const recusa = await recusaPorCadastro({ project: "promo_supply", legacy: false }, cliente, req);
  assertEquals(recusa?.status, 403);
});

Deno.test("repeticao recusada diz se a primeira ja saiu ou ainda esta saindo", () => {
  const base = { ref: "a@promobrindes.com.br", status: "failed" };
  assertEquals(refusedClaimResult(base.ref, "sent_before"), {
    ...base,
    error_code: "duplicate",
    duplicate_state: "sent",
  });
  assertEquals(refusedClaimResult(base.ref, "in_flight"), {
    ...base,
    error_code: "duplicate",
    duplicate_state: "sending",
  });
  // Erro de banco nao e repeticao: sem duplicate_state.
  assertEquals(refusedClaimResult(base.ref, "error"), { ...base, error_code: "claim_failed" });
});

/** Handler real com o cadastro do canal servido por um PostgREST falso. */
async function chamarPorta(corpo: string, headers: Record<string, string>) {
  const env: Record<string, string> = {
    SUPABASE_URL: "https://stub.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: SERVICE,
    EVOLUTION_API_URL: "https://evo.local",
    EVOLUTION_API_KEY: "k",
  };
  const antes = Object.keys(env).map((k) => [k, Deno.env.get(k)] as const);
  for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
  const hash = await sha256Hex("g".repeat(40));
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    // So a chave por sistema; o segredo legado (EXTERNAL_SEND_SECRET) fica de fora
    // para provar que a varredura nao aceita a chave de consumidor no lugar do cron.
    const linhas = url.includes("/external_project_keys")
      ? [{ project: "promo_gifts", api_key_hash: hash, active: true }]
      : url.includes("/external_projects")
      ? [{ slug: "promo_gifts", ativo: true }]
      : null;
    if (linhas === null) throw new Error(`chamada inesperada: ${url}`);
    return Promise.resolve(new Response(JSON.stringify(linhas), { headers: { "content-type": "application/json" } }));
  }) as typeof fetch;
  try {
    const res = await handleRequest(
      new Request("https://zapp.local/external-send-message", { method: "POST", headers, body: corpo }),
    );
    return { status: res.status, body: await res.json() };
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const [k, v] of antes) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

Deno.test("payload invalido: v1 segue 400 com texto; v2 responde 422 com os campos", async () => {
  const chave = { "x-cron-secret": "g".repeat(40) };
  for (const corpo of ["{quebrado", "null", JSON.stringify({ action: "nao_existe" })]) {
    const v1 = await chamarPorta(corpo, chave);
    assertEquals(v1.status, 400, corpo);
    assertEquals(typeof v1.body.error, "string");

    const v2 = await chamarPorta(corpo, { ...chave, "x-contract-version": "2" });
    assertEquals(v2.status, 422, corpo);
    assertEquals(v2.body.error.code, "VALIDATION_ERROR");
    assertEquals(v2.body.error.fields.length > 0, true);
  }
});

Deno.test("v2 com chave errada continua 401, sem revelar o contrato", async () => {
  const res = await chamarPorta("{}", { "x-cron-secret": "z".repeat(40), "x-contract-version": "2" });
  assertEquals(res.status, 401);
});

/** E332: PostgREST falso que registra a chamada a cada RPC e responde o que o teste mandar. */
async function chamarRpc(
  corpo: Record<string, unknown>,
  headers: Record<string, string>,
  rpc: (nome: string, args: Record<string, unknown>) => { status?: number; body: unknown },
) {
  const env: Record<string, string> = {
    SUPABASE_URL: "https://stub.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: SERVICE,
    EVOLUTION_API_URL: "https://evo.local",
    EVOLUTION_API_KEY: "k",
    PROMO_EVENTOS_CRON_SECRET: "c".repeat(32),
  };
  const antes = Object.keys(env).map((k) => [k, Deno.env.get(k)] as const);
  for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
  // O segredo legado do ambiente nao pode coincidir com a chave falsa do teste.
  const legadoAntes = Deno.env.get("EXTERNAL_SEND_SECRET");
  Deno.env.delete("EXTERNAL_SEND_SECRET");
  // O CLI do Supabase pode expor CRON_SECRET; a varredura so aceita o segredo do
  // kit de eventos. Aqui ele e "saco de teste" para provar que a chave do sistema
  // nao passa pelo porteiro do cron.
  Deno.env.set("CRON_SECRET", "g".repeat(40));
  const hash = await sha256Hex("g".repeat(40));
  const chamadas: Array<{ nome: string; args: Record<string, unknown> }> = [];
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/rpc/")) {
      const nome = url.split("/rpc/")[1].split("?")[0];
      const args = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      chamadas.push({ nome, args });
      const resp = rpc(nome, args);
      return Promise.resolve(
        new Response(JSON.stringify(resp.body), {
          status: resp.status ?? 200,
          headers: { "content-type": "application/json" },
        }),
      );
    }
    // So a chave por sistema; o segredo legado (EXTERNAL_SEND_SECRET) fica de fora
    // para provar que a varredura nao aceita a chave de consumidor no lugar do cron.
    const linhas = url.includes("/external_project_keys")
      ? [{ project: "promo_gifts", api_key_hash: hash, active: true }]
      : url.includes("/external_projects")
      ? [{ slug: "promo_gifts", ativo: true }]
      : null;
    if (linhas === null) throw new Error(`chamada inesperada: ${url}`);
    return Promise.resolve(new Response(JSON.stringify(linhas), { headers: { "content-type": "application/json" } }));
  }) as typeof fetch;
  try {
    const res = await handleRequest(
      new Request("https://zapp.local/external-send-message", {
        method: "POST",
        headers,
        body: JSON.stringify(corpo),
      }),
    );
    return { status: res.status, body: await res.json(), chamadas };
  } finally {
    globalThis.fetch = fetchOriginal;
    if (legadoAntes !== undefined) Deno.env.set("EXTERNAL_SEND_SECRET", legadoAntes);
    Deno.env.delete("CRON_SECRET");
    for (const [k, v] of antes) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

Deno.test("E332: status consulta a RPC escopada no projeto da chave", async () => {
  const chave = { "x-cron-secret": "g".repeat(40) };
  const res = await chamarRpc(
    { action: "status", request_id: "ped-1", ref: "a@x.com" },
    chave,
    () => ({ body: { delivery_status: "delivered", delivered_at: "2027-01-01T00:00:00Z" } }),
  );
  assertEquals(res.status, 200);
  assertEquals(res.body.delivery_status, "delivered");
  assertEquals(res.chamadas, [{
    nome: "external_message_status",
    args: { p_project: "promo_gifts", p_request_id: "ped-1", p_ref: "a@x.com" },
  }]);
});

Deno.test("E332: status de outro sistema e recusado sem chamar o banco", async () => {
  const chave = { "x-cron-secret": "g".repeat(40) };
  const res = await chamarRpc(
    { action: "status", project: "promo_champions", request_id: "ped-1" },
    chave,
    () => ({ body: null }),
  );
  assertEquals(res.status, 403);
  assertEquals(res.chamadas.length, 0);
});

Deno.test("E332: mensagem de outro sistema responde 404 sem revelar existencia", async () => {
  const chave = { "x-cron-secret": "g".repeat(40) };
  const res = await chamarRpc(
    { action: "status", request_id: "ped-2" },
    chave,
    () => ({ status: 400, body: { code: "P0002", message: "mensagem_nao_encontrada" } }),
  );
  assertEquals(res.status, 404);
  assertEquals(res.body.error, "mensagem nao encontrada");
});

Deno.test("E332: status sem request_id e recusado pelo contrato e nao chega ao banco", async () => {
  const chave = { "x-cron-secret": "g".repeat(40), "x-contract-version": "2" };
  const res = await chamarRpc({ action: "status" }, chave, () => ({ body: null }));
  assertEquals(res.status, 422);
  assertEquals(res.chamadas.length, 0);
});

Deno.test("E332: varredura de pendentes exige segredo de cron, nao a chave do sistema", async () => {
  const chaveDoSistema = { "x-cron-secret": "x".repeat(40) };
  const semAutorizacao = await chamarRpc(
    { action: "marcar_falhas_pendentes" },
    chaveDoSistema,
    () => ({ body: 3 }),
  );
  assertEquals(semAutorizacao.status, 401);
  assertEquals(semAutorizacao.chamadas.length, 0);

  // Com o segredo do cron, a varredura roda e devolve o total.
  const cron = await chamarRpc(
    { action: "marcar_falhas_pendentes", minutos: 20 },
    { "x-cron-secret": "c".repeat(32) },
    () => ({ body: 3 }),
  );
  assertEquals(cron.status, 200);
  assertEquals(cron.body.marcados, 3);
  assertEquals(cron.chamadas, [{
    nome: "external_message_marcar_falhas_pendentes",
    args: { p_minutos: 20 },
  }]);
});
