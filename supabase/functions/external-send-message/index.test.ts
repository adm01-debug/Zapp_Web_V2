/**
 * Contrato da porta dos sistemas: quem entra, por qual projeto, para quem manda e
 * o que acontece quando a chamada se repete. Sem rede e sem banco.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  adminGate,
  claimAttempt,
  countResults,
  destinationFor,
  handleRequest,
  identifySystem,
  indexMirror,
  isDeliverableNumber,
  legacyMaySend,
  mirrorRowFrom,
  parseAudience,
  parseProject,
  projetoDaChave,
  recipientFromMirror,
  resolveInstance,
  resultOfRefusedClaim,
  sendThroughTransport,
  sha256Hex,
  type SystemIdentity,
} from "./index.ts";

function reqWith(headers: Record<string, string>): Request {
  return new Request("https://x.test/functions/v1/external-send-message", {
    method: "POST",
    headers,
  });
}

Deno.test("project fora do cadastro e recusado", () => {
  // Espelho do seed de `external_projects` (migration 20261214121000).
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
  assertEquals(isDeliverableNumber("5500900000000"), true);
  assertEquals(isDeliverableNumber("550090000000"), true);
  assertEquals(isDeliverableNumber("1199999999"), false);
  assertEquals(isDeliverableNumber(""), false);
});

Deno.test("grupo so aceita JID @g.us; numero vira E.164", () => {
  assertEquals(destinationFor("120363000000000000@g.us"), "120363000000000000@g.us");
  assertEquals(destinationFor("120363000000000000"), null);
  assertEquals(destinationFor("+55 (00) 90000-0000"), "5500900000000");
  assertEquals(destinationFor("5500900000000@s.whatsapp.net"), "5500900000000@s.whatsapp.net");
  assertEquals(destinationFor("nao-e-telefone"), null);
});

Deno.test("resolveInstance respeita linha > rota > padrao e devolve null sem nenhuma", () => {
  assertEquals(resolveInstance("linha", "rota", "padrao"), "linha");
  assertEquals(resolveInstance(null, "rota", "padrao"), "rota");
  assertEquals(resolveInstance(null, null, "padrao"), "padrao");
  assertEquals(resolveInstance(null, "  ", null), null);
});

const CATALOGO = new Set(["promo_gifts", "promo_supply", "departamento_pessoal"]);

async function chavesDeExemplo() {
  return [
    { project: "promo_gifts", api_key_hash: await sha256Hex("g".repeat(40)), active: true },
    { project: "departamento_pessoal", api_key_hash: await sha256Hex("d".repeat(40)), active: true },
    { project: "promo_supply", api_key_hash: await sha256Hex("p".repeat(40)), active: false },
  ];
}

Deno.test("escrita administrativa so com a chave do Departamento Pessoal", () => {
  const chaveLegada: SystemIdentity = { project: null, legacy: true };
  const dp: SystemIdentity = { project: "departamento_pessoal", legacy: false };
  const outro: SystemIdentity = { project: "promo_supply", legacy: false };
  const req = new Request("https://x/y", { method: "POST" });

  assertEquals(adminGate(chaveLegada, req)?.status, 403);
  assertEquals(adminGate(dp, req), null);
  assertEquals(adminGate(outro, req)?.status, 403);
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

Deno.test("chave desligada nao identifica ninguem, nem quando e igual ao segredo compartilhado", async () => {
  const chaves = await chavesDeExemplo();
  const req = reqWith({ "x-cron-secret": "p".repeat(40) });
  assertEquals(await identifySystem(req, chaves, ""), null);
  assertEquals(await identifySystem(req, chaves, "p".repeat(40)), null);
});

Deno.test("segredo compartilhado so fala por sistema sem chave propria", async () => {
  const chaves = await chavesDeExemplo();
  assertEquals(legacyMaySend("singu", chaves), true);
  assertEquals(legacyMaySend("promo_gifts", chaves), false);
  // Desligar a chave propria nao reabre o caminho antigo.
  assertEquals(legacyMaySend("promo_supply", chaves), false);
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

Deno.test("sistema desligado no cadastro nao envia nem com a propria chave", () => {
  const identidade = { project: "fator_x", legacy: false };
  assertEquals(projetoDaChave({}, identidade, CATALOGO), { erro: "projeto_desligado" });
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
  reabertas?: Array<{ id: string }>;
}) {
  const reabertos: Array<{ id: string; status: string; claimed_at: string }> = [];
  return {
    reabertos,
    table: {
      insert: () => Promise.resolve(estado.insert),
      read: () => Promise.resolve(estado.read ?? { data: null, error: null }),
      reopen: (id: string, lido: { status: string; claimed_at: string }) => {
        reabertos.push({ id, ...lido });
        return Promise.resolve({ data: estado.reabertas ?? [{ id }], error: null });
      },
    },
  };
}

const TENTATIVA = {
  request_id: "req-1",
  project: "promo_gifts" as const,
  audience: "collaborator" as const,
  recipient_ref: "vendedor@example.com",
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
    read: { data: { id: "id-1", status: "sent", claimed_at: new Date().toISOString() }, error: null },
  });
  const resultado = await claimAttempt(table, TENTATIVA);
  assertEquals(resultado.ok, false);
  assertEquals(resultado.ok === false ? resultado.reason : null, "sent_before");
});

Deno.test("tentativa que falhou e reaproveitada em vez de virar duplicate eterno", async () => {
  const agora = Date.now();
  const lidoEm = new Date(agora - 60_000).toISOString();
  const { table, reabertos } = claimTable({
    insert: { data: null, error: { code: "23505", message: "duplicate key" } },
    read: {
      data: { id: "id-1", status: "failed", claimed_at: lidoEm },
      error: null,
    },
  });
  const resultado = await claimAttempt(table, TENTATIVA, agora);
  assertEquals(resultado.ok, true);
  assertEquals(reabertos, [{ id: "id-1", status: "failed", claimed_at: lidoEm }]);
});

Deno.test("quem perde a corrida da reabertura nao envia: volta como duplicate", async () => {
  const { table } = claimTable({
    insert: { data: null, error: { code: "23505", message: "duplicate key" } },
    read: { data: { id: "id-1", status: "failed", claimed_at: new Date().toISOString() }, error: null },
    reabertas: [],
  });
  const resultado = await claimAttempt(table, TENTATIVA);
  assertEquals(resultado.ok === false ? resultado.reason : null, "in_flight");
});

Deno.test("repeticao conta como duplicate, e so erro de banco conta como falha", () => {
  const results = [
    resultOfRefusedClaim("a", "sent_before"),
    resultOfRefusedClaim("b", "in_flight"),
    resultOfRefusedClaim("c", "error"),
    { ref: "d", status: "sent" },
  ];
  assertEquals(results.slice(0, 3), [
    { ref: "a", status: "duplicate", state: "sent" },
    { ref: "b", status: "duplicate", state: "sending" },
    { ref: "c", status: "failed", error_code: "claim_failed" },
  ]);
  assertEquals(countResults(results), { failed: 1, duplicate: 2 });
});

Deno.test("envio em curso nao e reenviado; lease vencido reabre", async () => {
  const agora = Date.now();
  const recente = claimTable({
    insert: { data: null, error: { code: "23505", message: "duplicate key" } },
    read: {
      data: { id: "id-1", status: "sending", claimed_at: new Date(agora - 30_000).toISOString() },
      error: null,
    },
  });
  const emCurso = await claimAttempt(recente.table, TENTATIVA, agora);
  assertEquals(emCurso.ok === false ? emCurso.reason : null, "in_flight");

  const presa = claimTable({
    insert: { data: null, error: { code: "23505", message: "duplicate key" } },
    read: {
      data: { id: "id-1", status: "sending", claimed_at: new Date(agora - 3_600_000).toISOString() },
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
  const pedido = { ref: "a@example.com", chave: "email" as const, valor: "a@example.com" };
  assertEquals(
    recipientFromMirror(pedido, { wa_jid: "5500900000000@s.whatsapp.net", instance_id: "promo" }),
    { target: { ref: pedido.ref, destination: "5500900000000@s.whatsapp.net", instanceId: "promo" } },
  );
  assertEquals(
    recipientFromMirror(pedido, { phone_e164: "5500900001111", instance_id: null }),
    { target: { ref: pedido.ref, destination: "5500900001111", instanceId: null } },
  );
  assertEquals(recipientFromMirror(pedido, undefined), {
    rejected: { ref: pedido.ref, code: "colaborador_desconhecido" },
  });
  assertEquals(recipientFromMirror(pedido, { email: pedido.ref }), {
    rejected: { ref: pedido.ref, code: "colaborador_sem_whatsapp" },
  });
});

Deno.test("e-mail repetido: vale a linha do DP, inclusive quando ela diz desligado", () => {
  const antiga = { email: "a@example.com", dp_colaborador_id: null, active: true };
  const doDp = { email: "A@example.com", dp_colaborador_id: "dp-1", active: false };
  for (const ordem of [[antiga, doDp], [doDp, antiga]]) {
    const linha = indexMirror(ordem).porEmail.get("a@example.com");
    assertEquals(linha, doDp);
    assertEquals(
      recipientFromMirror({ ref: "r", chave: "email", valor: "a@example.com" }, linha),
      { rejected: { ref: "r", code: "colaborador_desligado" } },
    );
  }
  const inativa = { ...antiga, active: false };
  assertEquals(indexMirror([inativa, antiga]).porEmail.get("a@example.com"), antiga);
});

Deno.test("espelho do DP: normaliza, herda desligado e descarta linha sem chave", () => {
  const now = "2026-12-15T00:00:00.000Z";
  const row = mirrorRowFrom({
    dp_colaborador_id: "dp-42",
    email: "  Fulano@Example.com ",
    full_name: "Fulano",
    phone: "+55 (00) 90000-0000",
  }, now);
  assertEquals(row?.email, "fulano@example.com");
  assertEquals(row?.phone_e164, "5500900000000");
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
    to: "5500900000000",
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
  assertEquals(visto!.body, { number: "5500900000000", text: "oi" });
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
      to: "5500900000000",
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

// --- A porta inteira, com banco e provedor de mentira -----------------------------

const LEGADO = "L".repeat(32);
const URL_BANCO = "https://banco.test";
const URL_EVO = "https://evo.test";

interface Porta {
  chamar: (body: unknown, chave?: string) => Promise<{ status: number; body: Record<string, unknown> }>;
  enviadas: () => number;
  log: Array<Record<string, unknown>>;
  falharProvedor: (falhar: boolean) => void;
  derrubarChaves: () => void;
}

/** PostgREST minimo: filtros `eq`/`in` em memoria, unique do log e UPDATE condicional. */
async function comPorta(corpo: (porta: Porta) => Promise<void>): Promise<void> {
  const log: Array<Record<string, unknown>> = [];
  const tabelas: Record<string, Array<Record<string, unknown>>> = {
    external_project_keys: await chavesDeExemplo(),
    external_projects: ["promo_gifts", "promo_supply", "departamento_pessoal", "singu"]
      .map((slug) => ({ slug, ativo: true })),
    external_groups: ["promo_gifts", "singu"]
      .map((project) => ({ project, group_key: "equipe", wa_jid: "1@g.us", active: true })),
    whatsapp_connections: [{ id: "c1", instance_id: "PRINCIPAL", is_default: true }],
    external_message_log: log,
  };
  let enviadas = 0;
  let provedorFalha = false;
  let chavesFora = false;

  const json = (valor: unknown, status = 200) =>
    new Response(JSON.stringify(valor), {
      status,
      headers: { "content-type": "application/json", "content-range": "0-0/0" },
    });

  const fetchFalso = async (entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const req = new Request(entrada, init);
    const url = new URL(req.url);
    await new Promise((resolve) => setTimeout(resolve, 1));
    if (url.origin === URL_EVO) {
      enviadas += 1;
      return provedorFalha ? json({}, 500) : json({ key: { id: `M${enviadas}` } });
    }
    const tabela = url.pathname.replace("/rest/v1/", "");
    if (chavesFora && tabela === "external_project_keys") return json({ message: "fora" }, 500);
    if (tabela.startsWith("rpc/")) return json("t".repeat(20));
    const linhas = tabelas[tabela] ?? [];
    const filtradas = linhas.filter((linha) =>
      [...url.searchParams].every(([coluna, filtro]) => {
        if (filtro.startsWith("eq.")) return String(linha[coluna]) === filtro.slice(3);
        if (filtro.startsWith("in.(")) return filtro.slice(4, -1).split(",").includes(String(linha[coluna]));
        return true;
      })
    );
    const unico = (req.headers.get("accept") ?? "").includes("pgrst.object");
    if (req.method === "POST") {
      const nova = await req.json() as Record<string, unknown>;
      if (tabela !== "external_message_log") return json([nova], 201);
      const repetida = log.some((l) =>
        l.project === nova.project && l.request_id === nova.request_id && l.recipient_ref === nova.recipient_ref
      );
      if (repetida) return json({ code: "23505", message: "duplicate key" }, 409);
      const gravada = { id: `id-${log.length + 1}`, claimed_at: new Date().toISOString(), ...nova };
      log.push(gravada);
      return json(unico ? gravada : [gravada], 201);
    }
    if (req.method === "PATCH") {
      const mudanca = await req.json() as Record<string, unknown>;
      // Sem await entre filtrar e gravar: equivale ao lock de linha do banco.
      const alvo = filtradas.filter((linha) =>
        [...url.searchParams].every(([c, f]) => !f.startsWith("eq.") || String(linha[c]) === f.slice(3))
      );
      for (const linha of alvo) Object.assign(linha, mudanca);
      return json(alvo.map((l) => ({ id: l.id })));
    }
    return json(unico ? filtradas[0] ?? null : filtradas);
  };

  const env: Record<string, string> = {
    SUPABASE_URL: URL_BANCO,
    SUPABASE_SERVICE_ROLE_KEY: "chave-de-teste",
    EVOLUTION_API_URL: URL_EVO,
    EVOLUTION_API_KEY: "chave-de-teste",
    EXTERNAL_SEND_SECRET: LEGADO,
  };
  const envAnterior = Object.keys(env).map((nome) => [nome, Deno.env.get(nome)] as const);
  const fetchAnterior = globalThis.fetch;
  for (const [nome, valor] of Object.entries(env)) Deno.env.set(nome, valor);
  globalThis.fetch = fetchFalso;
  try {
    await corpo({
      log,
      enviadas: () => enviadas,
      falharProvedor: (falhar) => { provedorFalha = falhar; },
      derrubarChaves: () => { chavesFora = true; },
      chamar: async (body, chave) => {
        const res = await handleRequest(
          new Request("https://x.test/functions/v1/external-send-message", {
            method: "POST",
            headers: { "content-type": "application/json", ...(chave ? { "x-cron-secret": chave } : {}) },
            body: JSON.stringify(body),
          }),
        );
        return { status: res.status, body: await res.json() };
      },
    });
  } finally {
    globalThis.fetch = fetchAnterior;
    for (const [nome, valor] of envAnterior) {
      if (valor === undefined) Deno.env.delete(nome);
      else Deno.env.set(nome, valor);
    }
  }
}

const GIFTS = "g".repeat(40);
const DP = "d".repeat(40);
const envio = (request_id: string, extra: Record<string, unknown> = {}) => ({
  action: "send",
  audience: "group",
  group_keys: ["equipe"],
  text: "oi",
  request_id,
  ...extra,
});

/** Os timers do supabase-js nao sao deste teste. */
const portaTest = (nome: string, fn: () => Promise<void>) =>
  Deno.test({ name: nome, fn, sanitizeOps: false, sanitizeResources: false });

portaTest("porta: sem chave 401, chave desligada 401, cadastro de chaves fora do ar 503", () =>
  comPorta(async (porta) => {
    assertEquals((await porta.chamar({})).status, 401);
    assertEquals((await porta.chamar(envio("r"), "p".repeat(40))).status, 401);
    assertEquals((await porta.chamar(envio("r"), "z".repeat(40))).status, 401);
    porta.derrubarChaves();
    assertEquals((await porta.chamar(envio("r"), GIFTS)).status, 503);
    assertEquals(porta.enviadas(), 0);
  }));

portaTest("porta: repetir devolve duplicate com contador certo e nao reenvia", () =>
  comPorta(async (porta) => {
    const primeira = await porta.chamar(envio("r1"), GIFTS);
    assertEquals([primeira.status, primeira.body.delivered, primeira.body.duplicate], [200, 1, 0]);
    const segunda = await porta.chamar(envio("r1"), GIFTS);
    assertEquals(
      [segunda.body.ok, segunda.body.delivered, segunda.body.failed, segunda.body.duplicate],
      [true, 0, 0, 1],
    );
    assertEquals(segunda.body.results, [{ ref: "equipe", status: "duplicate", state: "sent" }]);
    assertEquals(porta.enviadas(), 1);
  }));

portaTest("porta: retentativas simultaneas de uma falha enviam uma vez so", () =>
  comPorta(async (porta) => {
    porta.falharProvedor(true);
    assertEquals((await porta.chamar(envio("r2"), GIFTS)).body.failed, 1);
    porta.falharProvedor(false);
    const respostas = await Promise.all(Array.from({ length: 6 }, () => porta.chamar(envio("r2"), GIFTS)));
    assertEquals(porta.enviadas(), 2); // 1 que falhou + 1 retentativa
    const soma = (campo: string) => respostas.reduce((t, r) => t + Number(r.body[campo]), 0);
    assertEquals([soma("delivered"), soma("failed"), soma("duplicate")], [1, 0, 5]);
    assertEquals(porta.log.map((l) => l.status), ["sent"]);
  }));

portaTest("porta: o mesmo request_id em outro sistema e outro envio", () =>
  comPorta(async (porta) => {
    assertEquals((await porta.chamar(envio("r3"), GIFTS)).body.delivered, 1);
    assertEquals((await porta.chamar(envio("r3", { project: "singu" }), LEGADO)).body.delivered, 1);
  }));

portaTest("porta: segredo compartilhado envia por quem nao tem chave e nao faz mais nada", () =>
  comPorta(async (porta) => {
    assertEquals((await porta.chamar(envio("r4", { project: "singu" }), LEGADO)).status, 200);
    assertEquals((await porta.chamar(envio("r5", { project: "promo_gifts" }), LEGADO)).status, 403);
    assertEquals((await porta.chamar(envio("r6", { project: "promo_supply" }), LEGADO)).status, 403);
    for (const action of ["sync_collaborators", "upsert_group", "list", "upsert_collaborator", "upsert_project_key"]) {
      assertEquals((await porta.chamar({ action, project: "singu" }, LEGADO)).status, 403, action);
    }
    assertEquals(porta.enviadas(), 1);
  }));

portaTest("porta: telefone e JID soltos sao recusados e a recusa fica registrada", () =>
  comPorta(async (porta) => {
    const pessoa = await porta.chamar(
      { action: "send", recipients: [{ phone: "5500000000000" }], text: "oi", request_id: "r7" },
      GIFTS,
    );
    assertEquals([pessoa.status, pessoa.body.failed], [400, 1]);
    assertEquals(pessoa.body.results, [{ ref: "phone", status: "failed", error_code: "telefone_nao_aceito" }]);
    const grupo = await porta.chamar(
      { action: "send", audience: "group", group_jids: ["1@g.us"], text: "oi", request_id: "r8" },
      GIFTS,
    );
    assertEquals(grupo.status, 400);
    assertEquals(porta.log.map((l) => l.error_code), ["telefone_nao_aceito", "group_jid_nao_aceito"]);
    assertEquals(porta.enviadas(), 0);
  }));

portaTest("porta: cadastro antigo de colaborador responde 200 sem gravar; espelho so com a chave do DP", () =>
  comPorta(async (porta) => {
    const antigo = await porta.chamar({ action: "upsert_collaborator", email: "a@example.com" }, GIFTS);
    assertEquals([antigo.status, antigo.body.ignored], [200, true]);
    const linhas = { action: "sync_collaborators", collaborators: [{ dp_colaborador_id: "1", email: "a@example.com" }] };
    assertEquals((await porta.chamar(linhas, GIFTS)).status, 403);
    assertEquals((await porta.chamar(linhas, DP)).status, 200);
  }));
