// IA-084 — consulta da base de conhecimento compartilhada pelas três funções.
import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { buildKbSearchQuery } from "./kb-search.ts";

Deno.test("IA-084: saudação e palavras de função saem, o resto vira OR", () => {
  assertEquals(
    buildKbSearchQuery("Oi, qual o prazo de entrega para São Paulo?"),
    "prazo or entrega or paulo",
  );
  assertEquals(buildKbSearchQuery("Oi, bom dia!"), "", "só saudação não gera consulta");
  assertEquals(buildKbSearchQuery("  "), "", "mensagem vazia não gera consulta");
  assertEquals(buildKbSearchQuery(""), "", "string vazia não gera consulta");
});

Deno.test("IA-084: pontuação, aspas, hífen solto e operador do usuário não vazam para o websearch", () => {
  assertEquals(
    buildKbSearchQuery('Entrega -expressa "grátis" OR entrega'),
    "entrega or expressa or grátis",
  );
});

Deno.test("IA-084: SKU com separador interno vai como frase, não fragmentado em OR", () => {
  // Antes: "CAM-001" virava "cam or 001" e o "-" era lido como negação.
  assertEquals(buildKbSearchQuery("Vocês têm o CAM-001 em estoque?"), '"cam-001" or estoque');
  assertEquals(buildKbSearchQuery("Preciso do SKU/4821"), '"sku/4821"');
  assertEquals(buildKbSearchQuery("versão v2.1 do painel"), 'versão or "v2.1" or painel');
  assertEquals(
    buildKbSearchQuery("custa 50 reais"),
    "custa or reais",
    "número puro de 2 dígitos segue a regra de tamanho mínimo (≥3), como antes",
  );
});

Deno.test("IA-084: sigla é preservada como termo", () => {
  assertEquals(buildKbSearchQuery("Qual o SLA de resposta?"), "sla or resposta");
});

Deno.test("IA-084: sem repetição e no máximo 12 termos", () => {
  assertEquals(buildKbSearchQuery("entrega entrega ENTREGA"), "entrega");
  const muitos = buildKbSearchQuery(
    "alfa bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa",
  );
  assertEquals(muitos.split(" or ").length, 12);
});
