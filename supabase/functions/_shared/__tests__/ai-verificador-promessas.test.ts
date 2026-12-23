/**
 * IA-074 — conferir promessas antes de sugerir.
 *
 * Prova que o verificador pega COMPROMISSO (afirmação) sem pegar PERGUNTA, e que
 * sem fonte autorizada para a finalidade nenhuma promessa sai como confirmada.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import {
  AI074_AVISO_NAO_CONFIRMADO,
  conferirSugestoes,
  detectarPromessas,
  fonteConfirma,
  temPromessaNaoConfirmada,
} from "../ai-verificador-promessas.ts";

Deno.test("detecta promessa de estoque, entrega e desconto", () => {
  assertEquals(detectarPromessas("Temos em estoque disponível para envio hoje.")[0].tipo, "estoque");
  assertEquals(detectarPromessas("O produto está disponível em estoque.")[0].tipo, "estoque");
  assertEquals(detectarPromessas("Entrego amanhã sem falta.")[0].tipo, "entrega");
  assertEquals(detectarPromessas("Faço 15% de desconto nesse pedido.")[0].tipo, "desconto");
  assertEquals(detectarPromessas("Consigo um desconto para você.")[0].tipo, "desconto");
  assertEquals(detectarPromessas("Vou ver se consigo um desconto e te aviso."), []);
});

Deno.test("pergunta e hipótese NÃO são promessa", () => {
  assertEquals(detectarPromessas("Vou verificar o estoque e te retorno hoje."), []);
  assertEquals(detectarPromessas("Vou confirmar com a logística se o estoque está disponível."), []);
  assertEquals(detectarPromessas("Preciso checar se consigo desconto com o gerente."), []);
  assertEquals(detectarPromessas("Oi Ana, tudo bem? Recebi seu pedido."), []);
});

Deno.test("texto vazio ou nulo não gera promessa", () => {
  assertEquals(detectarPromessas(""), []);
  assertEquals(detectarPromessas("   "), []);
  assertEquals(detectarPromessas(undefined as unknown as string), []);
});

Deno.test("sem fonte autorizada, promessa sai como não confirmada (fail-closed)", () => {
  assertEquals(fonteConfirma("suggest_reply", "estoque"), false);
  const conferidas = conferirSugestoes(
    [
      { type: "direct", text: "Ana, está disponível em estoque." },
      { type: "empathetic", text: "Ana, entendo a urgência do seu pedido." },
      { type: "followup", text: "Ana, consigo 10% de desconto. Posso fechar?" },
    ],
    "suggest_reply",
  );
  assertEquals(conferidas[0].unverified, ["estoque"]);
  assertEquals(conferidas[1].unverified, []);
  assertEquals(conferidas[2].unverified, ["desconto"]);
  assertEquals(temPromessaNaoConfirmada(conferidas), true);
});

Deno.test("cada promessa é anotada uma vez por sugestão, com o trecho de evidência", () => {
  const conferidas = conferirSugestoes(
    [{ type: "direct", text: "Temos em estoque e entrego amanhã. Pronta entrega!" }],
    "suggest_reply",
  );
  assertEquals(conferidas[0].unverified, ["estoque", "entrega"]);
  assertEquals(conferidas[0].promessas.map((p) => p.tipo), ["estoque", "entrega"]);
  assertEquals(conferidas[0].trecho.length > 0, true);
});

Deno.test("conferência não altera o texto da sugestão", () => {
  const texto = "Ana, entrego amanhã, combinado?";
  const conferidas = conferirSugestoes([{ type: "direct", text: texto }], "suggest_reply");
  assertEquals(conferidas[0].trecho, texto);
});

Deno.test("todo tipo de promessa tem aviso de interface", () => {
  assertEquals(typeof AI074_AVISO_NAO_CONFIRMADO.estoque, "string");
  assertEquals(typeof AI074_AVISO_NAO_CONFIRMADO.entrega, "string");
  assertEquals(typeof AI074_AVISO_NAO_CONFIRMADO.desconto, "string");
});
