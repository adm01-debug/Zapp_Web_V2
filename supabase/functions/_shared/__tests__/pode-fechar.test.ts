import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  avisarFormalizacao,
  chaveDoEvento,
  detectarPodeFechar,
  JANELA_DEDUPE_MS,
  limparDedupe,
  montarEnvelope,
  montarLinhaDaOutbox,
  normalizarTexto,
  type SinalPodeFechar,
  TIPO_EVENTO,
} from "../pode-fechar.ts";
import { verifyHmacSignature } from "../hmac-validation.ts";

const SEGREDO = "segredo-do-canal-de-eventos";
const sinal = (over: Partial<SinalPodeFechar> = {}): SinalPodeFechar => ({
  telefone: "5511999998888",
  nome: "Maria",
  texto: "pode fechar",
  externalId: "wamid.TESTE",
  connectionId: "c0ffee00-0000-4000-8000-000000000000",
  recebidoEm: "2026-12-15T00:00:00.000Z",
  ...over,
});

/** PostgREST falso: roteia outbox e dead-letter e guarda o corpo de cada POST. */
function fakeRest(
  opts: { outboxStatus?: number; falhaDeadLetter?: boolean } = {},
) {
  const posts: Array<
    {
      path: string;
      body: Record<string, unknown>;
      headers: Record<string, string>;
    }
  > = [];
  const fetchImpl = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string"
      ? input
      : input instanceof URL
      ? input.toString()
      : input.url;
    const path = new URL(url).pathname;
    const body = init?.body
      ? JSON.parse(String(init.body)) as Record<string, unknown>
      : {};
    posts.push({
      path,
      body,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    if (path === "/rest/v1/outbox_events") {
      const status = opts.outboxStatus ?? 201;
      return Promise.resolve(
        new Response(status >= 400 ? '{"message":"recusou"}' : "", { status }),
      );
    }
    if (path === "/rest/v1/webhook_failures") {
      return Promise.resolve(
        new Response("", { status: opts.falhaDeadLetter ? 500 : 201 }),
      );
    }
    return Promise.resolve(new Response("rota nao stubada", { status: 599 }));
  }) as unknown as typeof fetch;
  return { posts, fetchImpl };
}

// --- deteccao -------------------------------------------------------------

Deno.test("detecta as frases que o cliente realmente manda", () => {
  const casos = [
    "pode fechar",
    "Pode fechar!",
    "ok, pode fechar o pedido",
    "podemos fechar",
    "PODE FECHAR TUDO",
    "fecha esse pedido",
    "pode emitir o pedido",
    "pode gerar pedido",
    "ja pode fechar",
    "j? podemos fechar",
    "beleza, pode fechar, obrigado",
  ];
  for (const frase of casos) {
    assertEquals(
      detectarPodeFechar(frase) !== null,
      true,
      `nao detectou: ${frase}`,
    );
  }
});

Deno.test("nao dispara em negacao explicita", () => {
  const casos = [
    "nao pode fechar ainda",
    "nao pode fechar",
    "ainda nao pode fechar",
    "nao quero fechar agora",
    "nao fecha esse pedido",
    "nao e para fechar",
  ];
  for (const frase of casos) {
    assertEquals(
      detectarPodeFechar(frase),
      null,
      `disparou indevidamente: ${frase}`,
    );
  }
});

Deno.test("nao dispara quando o contexto nao e venda", () => {
  const casos = [
    "pode fechar a conta",
    "pode fechar o chamado",
    "pode fechar esse ticket",
    "pode fechar o atendimento",
    "pode fechar o protocolo",
  ];
  for (const frase of casos) {
    assertEquals(
      detectarPodeFechar(frase),
      null,
      `falso positivo de contexto: ${frase}`,
    );
  }
});

Deno.test("nao dispara em conversa comum nem em midia", () => {
  const casos = [
    "",
    "   ",
    "bom dia",
    "pode me mandar o catalogo?",
    "quanto custa a caneca?",
    "vou fechar com outro fornecedor",
    "recebi, obrigado",
  ];
  for (const frase of casos) {
    assertEquals(detectarPodeFechar(frase), null, `falso positivo: ${frase}`);
  }
  assertEquals(detectarPodeFechar(null), null);
  assertEquals(detectarPodeFechar(undefined), null);
});

Deno.test("normalizacao remove acento, pontuacao e espaco duplo", () => {
  assertEquals(normalizarTexto("  JÁ   POSSO fechar!! "), "ja posso fechar");
  assertEquals(normalizarTexto("PODE-FECHAR"), "pode fechar");
});

// --- evento e idempotencia ------------------------------------------------

Deno.test("event_id e uuid v5 estavel por mensagem: o mesmo wamid nao vira dois eventos", async () => {
  const a = await chaveDoEvento(sinal());
  const b = await chaveDoEvento(sinal());
  assertEquals(a, b);
  assertEquals(
    /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
      .test(a),
    true,
    a,
  );
  const outraMensagem = await chaveDoEvento(
    sinal({ externalId: "wamid.OUTRO" }),
  );
  assertEquals(outraMensagem === a, false);
  const outraConexao = await chaveDoEvento(
    sinal({ connectionId: "c0ffee00-0000-4000-8000-000000000009" }),
  );
  assertEquals(outraConexao === a, false);
});

Deno.test("envelope carrega o tipo do kit e os dados do sinal", async () => {
  const eventoId = await chaveDoEvento(sinal());
  const envelope = montarEnvelope(sinal(), eventoId, "pode_fechar");
  assertEquals(envelope.evento_id, eventoId);
  assertEquals(envelope.tipo, TIPO_EVENTO);
  assertEquals(envelope.versao, 1);
  assertEquals(envelope.origem, "whatsapp-webhook");
  assertEquals(envelope.ids, {});
  assertEquals(envelope.dados, {
    telefone: "5511999998888",
    nome: "Maria",
    texto: "pode fechar",
    gatilho: "pode_fechar",
    external_id: "wamid.TESTE",
    connection_id: "c0ffee00-0000-4000-8000-000000000000",
  });
});

Deno.test("linha da outbox: tipo, assinatura hex e corpo canonico verificavel", async () => {
  const { linha, corpo } = await montarLinhaDaOutbox(
    sinal(),
    "pode_fechar",
    SEGREDO,
  );
  assertEquals(linha.origem, "whatsapp-webhook");
  assertEquals(linha.tipo, TIPO_EVENTO);
  assertEquals(linha.algoritmo, "sha256");
  assertEquals(linha.tentativas, 0);
  assertEquals(/^[0-9a-f]{64}$/.test(String(linha.assinatura)), true);
  assertEquals(
    await verifyHmacSignature(corpo, String(linha.assinatura), SEGREDO),
    true,
  );
  assertEquals((linha.payload as { corpo: string }).corpo, corpo);
  // canonico = chaves ordenadas: o mesmo objeto montado em outra ordem assina igual
  const outraOrdem = JSON.parse(corpo) as Record<string, unknown>;
  const reordenado = Object.fromEntries(
    Object.keys(outraOrdem).reverse().map((k) => [k, outraOrdem[k]]),
  );
  assertEquals(JSON.stringify(reordenado) === corpo, false);
  assertEquals(JSON.stringify(outraOrdem), corpo);
});

// --- envio ----------------------------------------------------------------

Deno.test("grava o evento na outbox com conflito ignorado (idempotencia no banco)", async () => {
  limparDedupe();
  const { posts, fetchImpl } = fakeRest();
  const r = await avisarFormalizacao(sinal(), {
    supabaseUrl: "https://stub.supabase.co",
    serviceRoleKey: "fake-service-role",
    segredo: SEGREDO,
    fetchImpl,
    agora: () => 1_000,
  });
  assertEquals(r.status, "enfileirado");
  assertEquals(posts.length, 1);
  assertEquals(posts[0].path, "/rest/v1/outbox_events");
  assertEquals(
    posts[0].headers.Prefer,
    "return=minimal,resolution=ignore-duplicates",
  );
  assertEquals(posts[0].body.tipo, TIPO_EVENTO);
  assertEquals(typeof posts[0].body.event_id, "string");
});

Deno.test("sem segredo nada e gravado e a falha fica visivel na dead-letter", async () => {
  limparDedupe();
  const { posts, fetchImpl } = fakeRest();
  const r = await avisarFormalizacao(sinal(), {
    supabaseUrl: "https://stub.supabase.co",
    serviceRoleKey: "fake-service-role",
    segredo: "",
    fetchImpl,
    agora: () => 1_000,
  });
  assertEquals(r.status, "sem_segredo");
  assertEquals(r.visivel, true);
  assertEquals(
    posts.filter((p) => p.path === "/rest/v1/outbox_events").length,
    0,
  );
  const falhas = posts.filter((p) => p.path === "/rest/v1/webhook_failures");
  assertEquals(falhas.length, 1);
  assertEquals(falhas[0].body.endpoint, "pode-fechar");
  assertEquals(falhas[0].body.event_type, TIPO_EVENTO);
});

Deno.test("outbox com erro grava dead-letter e nao marca dedupe: proxima mensagem tenta de novo", async () => {
  limparDedupe();
  const { posts, fetchImpl } = fakeRest({ outboxStatus: 500 });
  const base = {
    supabaseUrl: "https://stub.supabase.co",
    serviceRoleKey: "fake-service-role",
    segredo: SEGREDO,
    fetchImpl,
  };

  const primeira = await avisarFormalizacao(sinal(), {
    ...base,
    agora: () => 1_000,
  });
  assertEquals(primeira.status, "falhou");
  assertEquals(primeira.visivel, true);
  assertEquals(String(primeira.motivo).includes("HTTP 500"), true);

  const segunda = await avisarFormalizacao(sinal(), {
    ...base,
    agora: () => 2_000,
  });
  assertEquals(segunda.status, "falhou");
  assertEquals(
    posts.filter((p) => p.path === "/rest/v1/outbox_events").length,
    2,
  );
  assertEquals(
    posts.filter((p) => p.path === "/rest/v1/webhook_failures").length,
    2,
  );
});

Deno.test("erro de rede vira resultado com dead-letter, nao excecao", async () => {
  limparDedupe();
  const vistos: string[] = [];
  const fetchImpl = ((input: RequestInfo | URL) => {
    const path =
      new URL(typeof input === "string" ? input : String(input)).pathname;
    vistos.push(path);
    if (path === "/rest/v1/outbox_events") {
      return Promise.reject(new Error("ECONNREFUSED"));
    }
    return Promise.resolve(new Response("", { status: 201 }));
  }) as unknown as typeof fetch;
  const r = await avisarFormalizacao(sinal(), {
    supabaseUrl: "https://stub.supabase.co",
    serviceRoleKey: "fake-service-role",
    segredo: SEGREDO,
    fetchImpl,
    agora: () => 1_000,
  });
  assertEquals(r.status, "falhou");
  assertEquals(r.motivo, "ECONNREFUSED");
  assertEquals(vistos.includes("/rest/v1/webhook_failures"), true);
});

Deno.test("sem SUPABASE_URL/KEY nao chama nada e reporta falha", async () => {
  limparDedupe();
  const { posts, fetchImpl } = fakeRest();
  const r = await avisarFormalizacao(sinal(), {
    supabaseUrl: null,
    serviceRoleKey: null,
    segredo: SEGREDO,
    fetchImpl,
  });
  assertEquals(r.status, "falhou");
  assertEquals(posts.length, 0);
});

Deno.test("cliente que repete a frase nao gera segundo evento dentro de 30 min", async () => {
  limparDedupe();
  const { posts, fetchImpl } = fakeRest();
  const base = {
    supabaseUrl: "https://stub.supabase.co",
    serviceRoleKey: "fake-service-role",
    segredo: SEGREDO,
    fetchImpl,
  };

  assertEquals(
    (await avisarFormalizacao(sinal(), { ...base, agora: () => 10_000 }))
      .status,
    "enfileirado",
  );
  assertEquals(
    (await avisarFormalizacao(sinal(), {
      ...base,
      agora: () => 10_000 + JANELA_DEDUPE_MS - 1,
    })).status,
    "duplicado",
  );
  assertEquals(
    posts.filter((p) => p.path === "/rest/v1/outbox_events").length,
    1,
  );
  assertEquals(
    (await avisarFormalizacao(sinal(), {
      ...base,
      agora: () => 10_000 + JANELA_DEDUPE_MS,
    })).status,
    "enfileirado",
  );
  assertEquals(
    posts.filter((p) => p.path === "/rest/v1/outbox_events").length,
    2,
  );
});

Deno.test("dedupe e por telefone: outro cliente emite na hora", async () => {
  limparDedupe();
  const { posts, fetchImpl } = fakeRest();
  const base = {
    supabaseUrl: "https://stub.supabase.co",
    serviceRoleKey: "fake-service-role",
    segredo: SEGREDO,
    fetchImpl,
    agora: () => 10_000,
  };

  assertEquals((await avisarFormalizacao(sinal(), base)).status, "enfileirado");
  assertEquals(
    (await avisarFormalizacao(sinal({ telefone: "5521988887777" }), base))
      .status,
    "enfileirado",
  );
  assertEquals(
    posts.filter((p) => p.path === "/rest/v1/outbox_events").length,
    2,
  );
});
