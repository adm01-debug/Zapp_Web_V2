/**
 * Contrato da edge `zapp-send`: validação de payload, autenticação e o caminho
 * completo fila → claim → provedor → complete. O client é falso (mesma forma do
 * supabase-js, encadeável) e o fetch é injetado: nenhum teste toca banco ou rede.
 */
import { assert, assertEquals, assertFalse } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { normalizeDestinationPhone, parseZappSendPayload } from "./index.ts";

const SERVICE_KEY = "service-key-de-teste";

type Chamada = { tipo: "rpc" | "insert" | "select"; nome: string; args?: unknown; valores?: unknown };

interface Cenario {
  chave?: string;
  conexao?: Record<string, unknown> | null;
  contatoExistente?: string | null;
  grupo?: Record<string, unknown> | null;
  enqueueErro?: { code: string; message: string } | null;
  mensagemExistente?: Record<string, unknown> | null;
  claim?: Record<string, unknown> | null;
  claimErro?: { message: string } | null;
  completa?: boolean;
}

/** Client falso: cada chamada é registrada e responde pelo cenário. */
function fakeClient(cfg: Cenario, chamadas: Chamada[]) {
  const selectResult = (tabela: string) => {
    if (tabela === "whatsapp_connections") return { data: cfg.conexao ?? null, error: null };
    if (tabela === "profiles") return { data: { id: "perfil-1" }, error: null };
    if (tabela === "contacts") return { data: cfg.contatoExistente ? { id: cfg.contatoExistente } : null, error: null };
    if (tabela === "whatsapp_groups") return { data: cfg.grupo ?? null, error: null };
    if (tabela === "messages") return { data: cfg.mensagemExistente ?? null, error: null };
    return { data: null, error: null };
  };

  return {
    from(tabela: string) {
      chamadas.push({ tipo: "select", nome: tabela });
      const thenable = {
        eq: () => thenable,
        not: () => thenable,
        ilike: () => thenable,
        order: () => thenable,
        limit: () => thenable,
        maybeSingle: async () => selectResult(tabela),
      };
      return {
        select: () => thenable,
        insert: (valores: unknown) => {
          chamadas.push({ tipo: "insert", nome: tabela, valores });
          return {
            select: () => ({
              maybeSingle: async () => (cfg.enqueueErro
                ? { data: null, error: cfg.enqueueErro }
                : { data: { id: "msg-99" }, error: null }),
            }),
          };
        },
      };
    },
    rpc(fn: string, args?: Record<string, unknown>) {
      chamadas.push({ tipo: "rpc", nome: fn, args });
      if (fn === "claim_outbound_message") {
        return Promise.resolve({ data: cfg.claimErro ? null : [cfg.claim ?? {}], error: cfg.claimErro ?? null });
      }
      // O envio real exige token da instância (fail-closed em evoFetch): sem esta
      // resposta o teste provaria só o caminho de erro, nunca o envio.
      if (fn === "get_instance_token") {
        return Promise.resolve({ data: "token-inst", error: null });
      }
      if (fn === "complete_outbound_message") {
        return Promise.resolve({
          data: cfg.completa === false ? null : [{ id: "msg-99", status: "sent" }],
          error: cfg.completa === false ? { message: "conflito" } : null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    },
  };
}

const CLAIM_OK = {
  message_id: "msg-99",
  content: "Bom dia, seu pedido saiu",
  whatsapp_instance_name: "PRINCIPAL",
  contact_phone: "5511999999999",
  claim_token: "claim-1",
};

function request(corpo: unknown, headers: Record<string, string> = { "x-cron-secret": "segredo" }): Request {
  return new Request("https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/zapp-send", {
    method: "POST",
    headers,
    body: JSON.stringify(corpo),
  });
}

const CORPO_CONTATO = {
  canal: "contato",
  telefone: "(11) 99999-9999",
  texto: "Bom dia, seu pedido saiu",
  chave_idempotencia: "5d4c3b2a-1111-4111-8111-111111111111",
};

const CORPO_GRUPO = {
  canal: "grupo",
  grupo_nome: "Promo Brindes",
  texto: "Reuniao as 9h",
  chave_idempotencia: "6d4c3b2a-2222-4222-8222-222222222222",
};

// ── payload ────────────────────────────────────────────────────────────────

Deno.test("payload: telefone nacional ganha 55 e número completo passa intacto", () => {
  assertEquals(normalizeDestinationPhone("(11) 99999-9999"), "5511999999999");
  assertEquals(normalizeDestinationPhone("5511999999999"), "5511999999999");
  assertEquals(normalizeDestinationPhone("123"), null);
  assertEquals(normalizeDestinationPhone(""), null);
});

Deno.test("payload: canal de contato sem telefone válido falha com invalid_phone antes da fila", () => {
  const r = parseZappSendPayload({ ...CORPO_CONTATO, telefone: "abc" });
  assertFalse(r.ok);
  if (!r.ok) assertEquals(r.code, "invalid_phone");
});

Deno.test("payload: grupo exige group_id em JID ou grupo_nome", () => {
  const semDestino = parseZappSendPayload({ ...CORPO_GRUPO, grupo_nome: "" });
  assertFalse(semDestino.ok);
  const jidInvalido = parseZappSendPayload({ ...CORPO_GRUPO, group_id: "5511999999999", grupo_nome: "" });
  assertFalse(jidInvalido.ok);
  const ok = parseZappSendPayload({ ...CORPO_GRUPO, group_id: "120363219129686009@g.us", grupo_nome: "" });
  assert(ok.ok);
});

Deno.test("payload: texto vazio e chave sem UUID são recusados", () => {
  assertFalse(parseZappSendPayload({ ...CORPO_CONTATO, texto: "   " }).ok);
  assertFalse(parseZappSendPayload({ ...CORPO_CONTATO, chave_idempotencia: "abc" }).ok);
  assertFalse(parseZappSendPayload("nao-e-objeto").ok);
});

// ── autenticação ──────────────────────────────────────────────────────────

Deno.test("auth: sem credencial devolve 401 e não toca na fila", async () => {
  const chamadas: Chamada[] = [];
  const { handleZappSend } = await import("./index.ts");
  const res = await handleZappSend(request(CORPO_CONTATO, {}), {
    supabase: fakeClient({}, chamadas) as never,
    serviceKey: SERVICE_KEY,
    readVaultSecret: async () => "segredo",
  });
  assertEquals(res.status, 401);
  assertEquals(chamadas.filter((c) => c.tipo === "insert").length, 0);
});

Deno.test("auth: segredo de cron errado devolve 401 mesmo com Bearer de usuário", async () => {
  const { handleZappSend } = await import("./index.ts");
  const res = await handleZappSend(request(CORPO_CONTATO, { "x-cron-secret": "errado", Authorization: "Bearer usuario" }), {
    supabase: fakeClient({}, []) as never,
    serviceKey: SERVICE_KEY,
    readVaultSecret: async () => "segredo",
  });
  assertEquals(res.status, 401);
});

Deno.test("auth: segredo do Vault indisponível falha fechado (401)", async () => {
  const { handleZappSend } = await import("./index.ts");
  const res = await handleZappSend(request(CORPO_CONTATO), {
    supabase: fakeClient({}, []) as never,
    serviceKey: SERVICE_KEY,
    readVaultSecret: async () => null,
  });
  assertEquals(res.status, 401);
});

// ── envio ─────────────────────────────────────────────────────────────────

Deno.test("contato: enfileira, claima, envia pela instância da conexão e completa", async () => {
  // O flavor é estado GLOBAL do processo: outro arquivo de teste da mesma suíte
  // pode ter ligado `v2` e o tradutor deixaria de converter para a rota GO.
  const flavorAnterior = Deno.env.get("EVOLUTION_API_FLAVOR");
  Deno.env.delete("EVOLUTION_API_FLAVOR");
  try {
    const chamadas: Chamada[] = [];
    const pedidos: { url: string; init: RequestInit }[] = [];
    const { handleZappSend } = await import("./index.ts");
    const res = await handleZappSend(request(CORPO_CONTATO), {
      supabase: fakeClient({
        conexao: { id: "conn-1", instance_id: "PRINCIPAL", created_by: "user-1" },
        contatoExistente: "contato-1",
        claim: CLAIM_OK,
      }, chamadas) as never,
      serviceKey: SERVICE_KEY,
      readVaultSecret: async () => "segredo",
      env: { evolutionUrl: "https://evo.teste", evolutionKey: "key" },
      fetch: async (url, init) => {
        pedidos.push({ url, init });
        return new Response(JSON.stringify({ key: { id: "EXT-1" } }), { status: 201 });
      },
    });

    const corpo = await res.json();
    assertEquals(res.status, 200);
    assertEquals(corpo.ok, true);
    assertEquals(corpo.message_id, "msg-99");
    assertEquals(corpo.external_id, "EXT-1");

    const insert = chamadas.find((c) => c.tipo === "insert" && c.nome === "messages");
    assert(insert);
    const linha = insert.valores as Record<string, unknown>;
    assertEquals(linha.client_message_id, CORPO_CONTATO.chave_idempotencia);
    assertEquals(linha.contact_id, "contato-1");
    assertEquals(linha.sender, "agent");
    assertEquals(linha.status, "sending");

    assertEquals(chamadas.some((c) => c.nome === "complete_outbound_message"), true);
    assertEquals(chamadas.some((c) => c.nome === "fail_outbound_message"), false);
    // Sem `EVOLUTION_API_FLAVOR=v2` o evoFetch traduz a rota v2 para a GO
    // (`/message/sendText/{instancia}` → `/send/text`, instância escolhida pelo
    // token): o mesmo caminho que o message-delivery usa em produção.
    assertEquals(pedidos[0].url, "https://evo.teste/send/text");
  } finally {
    if (flavorAnterior === undefined) Deno.env.delete("EVOLUTION_API_FLAVOR");
    else Deno.env.set("EVOLUTION_API_FLAVOR", flavorAnterior);
  }
});

Deno.test("grupo: envia para o JID do grupo resolvido pelo nome", async () => {
  const chamadas: Chamada[] = [];
  let numeroEnviado = "";
  const { handleZappSend } = await import("./index.ts");
  const res = await handleZappSend(request(CORPO_GRUPO), {
    supabase: fakeClient({
      conexao: { id: "conn-1", instance_id: "PRINCIPAL", created_by: "user-1" },
      grupo: { id: "grupo-1", group_id: "120363219129686009@g.us" },
      claim: { ...CLAIM_OK, contact_phone: "120363219129686009@g.us" },
    }, chamadas) as never,
    serviceKey: SERVICE_KEY,
    readVaultSecret: async () => "segredo",
    env: { evolutionUrl: "https://evo.teste", evolutionKey: "key" },
    fetch: async (_url, init) => {
      numeroEnviado = JSON.parse(String(init.body)).number;
      return new Response(JSON.stringify({ key: { id: "EXT-GRUPO" } }), { status: 201 });
    },
  });

  assertEquals(res.status, 200);
  assertEquals(numeroEnviado, "120363219129686009@g.us");
  const insert = chamadas.find((c) => c.tipo === "insert" && c.nome === "messages");
  assert(insert);
  assertEquals((insert.valores as Record<string, unknown>).whatsapp_group_id, "grupo-1");
  assertEquals((insert.valores as Record<string, unknown>).contact_id, null);
});

Deno.test("idempotência: chave repetida devolve a mensagem original sem reenviar", async () => {
  const chamadas: Chamada[] = [];
  let pedidos = 0;
  const { handleZappSend } = await import("./index.ts");
  const res = await handleZappSend(request(CORPO_CONTATO), {
    supabase: fakeClient({
      conexao: { id: "conn-1", instance_id: "PRINCIPAL", created_by: "user-1" },
      contatoExistente: "contato-1",
      enqueueErro: { code: "23505", message: "duplicate key" },
      mensagemExistente: { id: "msg-original", status: "sent", external_id: "EXT-ORIGINAL" },
    }, chamadas) as never,
    serviceKey: SERVICE_KEY,
    readVaultSecret: async () => "segredo",
    env: { evolutionUrl: "https://evo.teste", evolutionKey: "key" },
    fetch: async () => {
      pedidos += 1;
      return new Response("{}", { status: 201 });
    },
  });

  const corpo = await res.json();
  assertEquals(res.status, 200);
  assertEquals(corpo.dedupe, true);
  assertEquals(corpo.message_id, "msg-original");
  assertEquals(pedidos, 0);
});

Deno.test("sem conexão conectada: 503 connection_unavailable e nada enfileirado", async () => {
  const chamadas: Chamada[] = [];
  const { handleZappSend } = await import("./index.ts");
  const res = await handleZappSend(request(CORPO_CONTATO), {
    supabase: fakeClient({ conexao: null }, chamadas) as never,
    serviceKey: SERVICE_KEY,
    readVaultSecret: async () => "segredo",
  });
  const corpo = await res.json();
  assertEquals(res.status, 503);
  assertEquals(corpo.code, "connection_unavailable");
  assertEquals(chamadas.some((c) => c.tipo === "insert"), false);
});

Deno.test("grupo inexistente: 404 group_not_found", async () => {
  const { handleZappSend } = await import("./index.ts");
  const res = await handleZappSend(request(CORPO_GRUPO), {
    supabase: fakeClient({
      conexao: { id: "conn-1", instance_id: "PRINCIPAL", created_by: "user-1" },
      grupo: null,
    }, []) as never,
    serviceKey: SERVICE_KEY,
    readVaultSecret: async () => "segredo",
  });
  const corpo = await res.json();
  assertEquals(res.status, 404);
  assertEquals(corpo.code, "group_not_found");
});

Deno.test("provedor 5xx: marca retentável e devolve 503 provider_rejected", async () => {
  const chamadas: Chamada[] = [];
  const { handleZappSend } = await import("./index.ts");
  const res = await handleZappSend(request(CORPO_CONTATO), {
    supabase: fakeClient({
      conexao: { id: "conn-1", instance_id: "PRINCIPAL", created_by: "user-1" },
      contatoExistente: "contato-1",
      claim: CLAIM_OK,
    }, chamadas) as never,
    serviceKey: SERVICE_KEY,
    readVaultSecret: async () => "segredo",
    env: { evolutionUrl: "https://evo.teste", evolutionKey: "key" },
    fetch: async () => new Response(JSON.stringify({ error: "boom" }), { status: 500 }),
  });

  const corpo = await res.json();
  assertEquals(res.status, 503);
  assertEquals(corpo.code, "provider_rejected");
  const falha = chamadas.find((c) => c.nome === "fail_outbound_message");
  assert(falha);
  assertEquals((falha.args as Record<string, unknown>).p_retryable, true);
});

Deno.test("claim recusado: 503 not_claimable", async () => {
  const { handleZappSend } = await import("./index.ts");
  const res = await handleZappSend(request(CORPO_CONTATO), {
    supabase: fakeClient({
      conexao: { id: "conn-1", instance_id: "PRINCIPAL", created_by: "user-1" },
      contatoExistente: "contato-1",
      claimErro: { message: "sem linha clamável" },
    }, []) as never,
    serviceKey: SERVICE_KEY,
    readVaultSecret: async () => "segredo",
  });
  const corpo = await res.json();
  assertEquals(res.status, 503);
  assertEquals(corpo.code, "not_claimable");
});