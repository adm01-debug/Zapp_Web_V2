/**
 * "Pode fechar" do cliente -> evento do kit (cliente.sinalizou_fechamento@v1).
 *
 * Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/pode-fechar.test.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  type ChamarEventosPublicar,
  chaveDeNegocio,
  detectarPodeFechar,
  montarPublicacao,
  normalizarTexto,
  ORIGEM_EVENTO,
  publicarSinalPodeFechar,
  type SinalPodeFechar,
  TIPO_EVENTO,
  VERSAO_EVENTO,
} from "../pode-fechar.ts";

const sinal = (extra: Partial<SinalPodeFechar> = {}): SinalPodeFechar => ({
  telefone: "5511999998888",
  nome: "Cliente Teste",
  texto: "Podemos fechar?",
  externalId: "wamid.HBgN5511999998888",
  connectionId: "conn-1",
  recebidoEm: "2026-12-14T18:29:00.000Z",
  ...extra,
});

Deno.test("detecta os gatilhos que apareceram em producao", () => {
  const reais = [
    "Podemos fechar tbm Esse pedido?",
    "Pode fechar ou n\u00e3o ?",
    "Fico agradecido pela boa vontade em ajudar no pre\u00e7o, podemos fechar ent\u00e3o, 50 unidades do Pad mouse",
    "Mais pode fechar 120.00 blz",
    "Pode fechar nosso",
    "Me confirma se podemos fechar messe valoor",
  ];
  for (const texto of reais) {
    assertEquals(detectarPodeFechar(texto), "pode_fechar", texto);
  }
});

Deno.test("gatilhos secundarios: fecha pedido, emitir pedido, ja pode", () => {
  assertEquals(detectarPodeFechar("Fecha esse pedido pra mim"), "fecha_pedido");
  assertEquals(
    detectarPodeFechar("Pode emitir o pedido"),
    "pode_emitir_pedido",
  );
  assertEquals(detectarPodeFechar("Ja pode fechar"), "ja_pode_fechar");
});

Deno.test("negacao explicita nao vira sinal", () => {
  assertEquals(detectarPodeFechar("N\u00e3o pode fechar ainda"), null);
  assertEquals(detectarPodeFechar("N\u00e3o \u00e9 para fechar"), null);
  assertEquals(detectarPodeFechar("Ainda n\u00e3o"), null);
});

Deno.test("condicional nao vira sinal (falso positivo medido em 14/12/2026)", () => {
  assertEquals(
    detectarPodeFechar(
      "Se for sem grava\u00e7\u00e3o pode fechar o pedido direto aqui pelo site: https://x",
    ),
    null,
  );
});

Deno.test("contexto que nao e venda nao vira sinal", () => {
  const casos = [
    "pode fechar a conta",
    "pode fechar o chamado",
    "pode fechar esse ticket",
    "pode fechar o atendimento",
    "fecha o protocolo",
    "pode emitir a nota",
    "pode gerar o boleto",
  ];
  for (const frase of casos) {
    assertEquals(
      detectarPodeFechar(frase),
      null,
      `falso positivo de contexto: ${frase}`,
    );
  }
});

Deno.test("contexto de venda continua disparando ao lado do nao-venda", () => {
  assertEquals(
    detectarPodeFechar("pode fechar o pedido e o chamado"),
    "pode_fechar",
  );
  assertEquals(detectarPodeFechar("pode fechar o pedido"), "pode_fechar");
});

Deno.test("texto vazio ou sem texto (midia) nao vira sinal", () => {
  assertEquals(detectarPodeFechar(null), null);
  assertEquals(detectarPodeFechar(undefined), null);
  assertEquals(detectarPodeFechar("   "), null);
});

Deno.test("normalizacao tira acento, caixa e pontuacao", () => {
  assertEquals(
    normalizarTexto("  Podemos FECHAR, ent\u00e3o! "),
    "podemos fechar entao",
  );
});

Deno.test("montarPublicacao monta o envelope do kit com chave de negocio", () => {
  const p = montarPublicacao(sinal(), "pode_fechar");
  assertEquals(p.p_tipo, TIPO_EVENTO);
  assertEquals(p.p_origem, ORIGEM_EVENTO);
  assertEquals(p.p_versao, VERSAO_EVENTO);
  assertEquals(p.p_chave_unica, "mensagem:wamid.HBgN5511999998888");
  assertEquals(chaveDeNegocio(sinal()), p.p_chave_unica);
  assertEquals(p.p_dados.gatilho, "pode_fechar");
  assertEquals(p.p_dados.texto, "Podemos fechar?");
  assertEquals(p.p_ids.zapp_mensagem_external_id, "wamid.HBgN5511999998888");
  assertEquals(p.p_ids.zapp_telefone, "5511999998888");
  assertEquals(p.p_ids.zapp_conexao_id, "conn-1");
});

Deno.test("publicar devolve publicado com o evento_id", async () => {
  let recebido: unknown = null;
  const chamar: ChamarEventosPublicar = (p) => {
    recebido = p;
    return Promise.resolve({
      data: "9f1c2b34-0000-4000-8000-000000000000",
      error: null,
    });
  };
  const r = await publicarSinalPodeFechar(sinal(), "pode_fechar", chamar);
  assertEquals(r.status, "publicado");
  assertEquals(r.eventoId, "9f1c2b34-0000-4000-8000-000000000000");
  assertEquals((recebido as { p_tipo: string }).p_tipo, TIPO_EVENTO);
});

Deno.test("sem destino ativo: kit guarda o fato e a rotina reporta sem_destino", async () => {
  const chamar: ChamarEventosPublicar = () =>
    Promise.resolve({ data: null, error: null });
  const r = await publicarSinalPodeFechar(sinal(), "pode_fechar", chamar);
  assertEquals(r.status, "sem_destino");
  assertEquals(r.eventoId, null);
});

Deno.test("recusa do banco vira falhou, nunca excecao", async () => {
  const chamar: ChamarEventosPublicar = () =>
    Promise.resolve({
      data: null,
      error: { message: "chave_negocio_obrigatoria: x" },
    });
  const r = await publicarSinalPodeFechar(sinal(), "pode_fechar", chamar);
  assertEquals(r.status, "falhou");
  assertEquals(r.motivo, "chave_negocio_obrigatoria: x");
});

Deno.test("excecao no transporte tambem vira falhou", async () => {
  const chamar: ChamarEventosPublicar = () =>
    Promise.reject(new Error("network down"));
  const r = await publicarSinalPodeFechar(sinal(), "pode_fechar", chamar);
  assertEquals(r.status, "falhou");
  assertEquals(r.motivo, "network down");
});
