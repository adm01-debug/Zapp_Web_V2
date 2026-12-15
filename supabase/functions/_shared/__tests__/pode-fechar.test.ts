import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  avisarFormalizacao,
  detectarPodeFechar,
  EVENTO_PODE_FECHAR,
  HEADER_SEGREDO,
  JANELA_DEDUPE_MS,
  limparDedupe,
  montarCorpo,
  normalizarTexto,
  type SinalPodeFechar,
} from "../pode-fechar.ts";

const sinal = (over: Partial<SinalPodeFechar> = {}): SinalPodeFechar => ({
  telefone: "5511999998888",
  nome: "Maria",
  texto: "pode fechar",
  externalId: "wamid.TESTE",
  connectionId: "c0ffee00-0000-4000-8000-000000000000",
  recebidoEm: "2026-12-15T00:00:00.000Z",
  ...over,
});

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
    "já podemos fechar",
    "beleza, pode fechar, obrigado",
  ];
  for (const frase of casos) {
    assertEquals(detectarPodeFechar(frase) !== null, true, `nao detectou: ${frase}`);
  }
});

Deno.test("nao dispara em negacao explicita", () => {
  const casos = [
    "nao pode fechar ainda",
    "não pode fechar",
    "ainda nao pode fechar",
    "nao quero fechar agora",
    "nao fecha esse pedido",
    "nao e para fechar",
  ];
  for (const frase of casos) {
    assertEquals(detectarPodeFechar(frase), null, `disparou indevidamente: ${frase}`);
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
  assertEquals(normalizarTexto("  Já   POSSO? fechar!! "), "ja posso fechar");
  assertEquals(normalizarTexto("PODE-FECHAR"), "pode fechar");
});

// --- envio ----------------------------------------------------------------

Deno.test("chama o endpoint configurado com o segredo e o corpo do contrato", async () => {
  limparDedupe();
  const chamadas: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl = ((url: string, init?: RequestInit) => {
    chamadas.push({ url, init });
    return Promise.resolve(new Response(null, { status: 202 }));
  }) as unknown as typeof fetch;

  const r = await avisarFormalizacao(sinal(), {
    url: "https://champions.example/pode-fechar",
    segredo: "s3gr3d0",
    fetchImpl,
    agora: () => 1_000,
  });

  assertEquals(r.status, "enviado");
  assertEquals(r.http, 202);
  assertEquals(chamadas.length, 1);
  assertEquals(chamadas[0].url, "https://champions.example/pode-fechar");
  assertEquals(chamadas[0].init?.method, "POST");
  const headers = chamadas[0].init?.headers as Record<string, string>;
  assertEquals(headers[HEADER_SEGREDO], "s3gr3d0");
  assertEquals(headers["content-type"], "application/json");
  assertEquals(JSON.parse(String(chamadas[0].init?.body)), {
    evento: EVENTO_PODE_FECHAR,
    telefone: "5511999998888",
    nome: "Maria",
    texto: "pode fechar",
    externalId: "wamid.TESTE",
    connectionId: "c0ffee00-0000-4000-8000-000000000000",
    recebidoEm: "2026-12-15T00:00:00.000Z",
  });
});

Deno.test("sem URL ou sem segredo nao chama ninguem e nao quebra", async () => {
  limparDedupe();
  let chamou = 0;
  const fetchImpl = (() => {
    chamou += 1;
    return Promise.resolve(new Response(null, { status: 202 }));
  }) as unknown as typeof fetch;

  assertEquals((await avisarFormalizacao(sinal(), { url: null, segredo: "x", fetchImpl })).status, "desligado");
  assertEquals((await avisarFormalizacao(sinal(), { url: "https://x", segredo: null, fetchImpl })).status, "desligado");
  assertEquals((await avisarFormalizacao(sinal(), { url: "https://x", segredo: "", fetchImpl })).status, "desligado");
  assertEquals(chamou, 0);
});

Deno.test("HTTP de erro nao cria aviso: proxima mensagem tenta de novo", async () => {
  limparDedupe();
  let chamou = 0;
  const fetchImpl = (() => {
    chamou += 1;
    return Promise.resolve(new Response("nope", { status: 500 }));
  }) as unknown as typeof fetch;

  const primeira = await avisarFormalizacao(sinal(), { url: "https://x", segredo: "s", fetchImpl, agora: () => 1_000 });
  assertEquals(primeira.status, "falhou");
  assertEquals(primeira.http, 500);

  const segunda = await avisarFormalizacao(sinal(), { url: "https://x", segredo: "s", fetchImpl, agora: () => 2_000 });
  assertEquals(segunda.status, "falhou");
  assertEquals(chamou, 2);
});

Deno.test("erro de rede vira resultado, nao excecao", async () => {
  limparDedupe();
  const fetchImpl = (() => Promise.reject(new Error("ECONNREFUSED"))) as unknown as typeof fetch;
  const r = await avisarFormalizacao(sinal(), { url: "https://x", segredo: "s", fetchImpl, agora: () => 1_000 });
  assertEquals(r.status, "falhou");
  assertEquals(r.motivo, "ECONNREFUSED");
});

Deno.test("cliente que repete a frase nao gera segundo aviso dentro de 30 min", async () => {
  limparDedupe();
  let chamou = 0;
  const fetchImpl = (() => {
    chamou += 1;
    return Promise.resolve(new Response(null, { status: 202 }));
  }) as unknown as typeof fetch;
  const base = { url: "https://x", segredo: "s", fetchImpl };

  assertEquals((await avisarFormalizacao(sinal(), { ...base, agora: () => 10_000 })).status, "enviado");
  assertEquals((await avisarFormalizacao(sinal(), { ...base, agora: () => 10_000 + JANELA_DEDUPE_MS - 1 })).status, "duplicado");
  assertEquals(chamou, 1);
  assertEquals((await avisarFormalizacao(sinal(), { ...base, agora: () => 10_000 + JANELA_DEDUPE_MS })).status, "enviado");
  assertEquals(chamou, 2);
});

Deno.test("dedupe e por telefone: outro cliente avisa na hora", async () => {
  limparDedupe();
  let chamou = 0;
  const fetchImpl = (() => {
    chamou += 1;
    return Promise.resolve(new Response(null, { status: 202 }));
  }) as unknown as typeof fetch;
  const base = { url: "https://x", segredo: "s", fetchImpl, agora: () => 10_000 };

  assertEquals((await avisarFormalizacao(sinal(), base)).status, "enviado");
  assertEquals((await avisarFormalizacao(sinal({ telefone: "5521988887777" }), base)).status, "enviado");
  assertEquals(chamou, 2);
});

Deno.test("corpo do aviso carrega exatamente os 7 campos do contrato", () => {
  assertEquals(Object.keys(montarCorpo(sinal())).sort(), [
    "connectionId",
    "evento",
    "externalId",
    "nome",
    "recebidoEm",
    "telefone",
    "texto",
  ]);
});
