/**
 * X119/X130 — campanha interativa: botoes/enquete persistidos na campanha e
 * envio pela rota propria do provedor, com fallback de texto.
 *
 * Estas provas fixam o contrato do helper compartilhado entre a Edge e o front:
 * a mesma regra que o banco aplica no CHECK (`talkx_interactive_is_valid`) e a
 * mesma numeracao do texto reserva usado quando o provedor recusa o interativo.
 *
 * Run with: deno test --config scripts/ci/deno.json --frozen \
 *   supabase/functions/talkx-send/x119-interactive-send.test.ts
 */
import {
  isInteractiveRejection,
  isTalkxInteractive,
  talkxInteractiveEndpoint,
  talkxInteractiveOutcome,
  talkxInteractivePayload,
  talkxInteractiveReserveText,
} from "../_shared/talkx-interactive-send.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("reconhece botoes e enquete validos", () => {
  assert(isTalkxInteractive({ buttons: [{ type: "reply", label: "Quero" }, { type: "link", label: "Site", url: "https://x.com" }] }), "botoes validos recusados");
  assert(isTalkxInteractive({ poll: { question: "Como foi?", options: ["Bom", "Ruim"] } }), "enquete valida recusada");
});

Deno.test("recusa os dois juntos e formatos invalidos", () => {
  const both = { buttons: [{ type: "reply", label: "Quero" }], poll: { question: "Como foi?", options: ["Bom", "Ruim"] } };
  assert(!isTalkxInteractive(both), "botoes + enquete aceitos");
  assert(!isTalkxInteractive(null), "null aceito");
  assert(!isTalkxInteractive({}), "objeto vazio aceito");
  // Forma incompleta (sem botao, sem opcao, os dois tipos ao mesmo tempo) nao
  // entra no caminho interativo; os tetos de tamanho ficam no validador do
  // banco/front, que recusa o rascunho antes de chegar aqui.
  assert(!isTalkxInteractive({ buttons: [], poll: undefined }), "interativo vazio aceito");
  assert(!isTalkxInteractive({ poll: { question: "Q", options: [] } }), "enquete sem opcao aceita");
});

Deno.test("escolhe o endpoint certo", () => {
  assert(talkxInteractiveEndpoint({ poll: { question: "Q", options: ["a", "b"] } }) === "/message/sendPoll", "enquete nao foi para sendPoll");
  assert(talkxInteractiveEndpoint({ buttons: [{ type: "reply", label: "ok" }] }) === "/message/sendButtons", "botoes nao foram para sendButtons");
});

Deno.test("texto reserva numera so o que entra na lista", () => {
  const texto = talkxInteractiveReserveText(
    { buttons: [{ type: "reply", label: "Quero" }, { type: "link", label: "Site", url: "https://x.com/a" }] },
    "Oi Ana",
  );
  assert(texto === "Oi Ana\n1. Site: https://x.com/a", `texto de botoes inesperado: ${JSON.stringify(texto)}`);
  const enquete = talkxInteractiveReserveText({ poll: { question: "Como foi?", options: ["Bom", "Ruim"] } }, "Oi");
  assert(enquete === "Oi\nEnquete: Como foi?\n1. Bom\n2. Ruim", `texto de enquete inesperado: ${JSON.stringify(enquete)}`);
});

Deno.test("monta o payload do provedor", () => {
  const link = talkxInteractivePayload(
    { buttons: [{ type: "link", label: "Site", url: "https://x.com/a" }] },
    { number: "5521999999999", text: "Oi" },
  );
  assert(link.number === "5521999999999", "numero nao foi para o payload");
  assert(link.title === "Oi", "texto nao virou titulo");
  const botoes = link.buttons as Array<Record<string, unknown>>;
  assert(botoes[0].type === "URL" && botoes[0].displayText === "Site" && botoes[0].url === "https://x.com/a", `botao inesperado: ${JSON.stringify(botoes)}`);

  const poll = talkxInteractivePayload({ poll: { question: "Como foi?", options: ["Bom", "Ruim"] } }, { number: "5521999999999", text: "Oi" });
  assert(poll.question === "Como foi?" && poll.maxAnswer === 1, `enquete inesperada: ${JSON.stringify(poll)}`);
});

Deno.test("4xx do provedor e recusa; 5xx e desconhecido", () => {
  assert(isInteractiveRejection(400), "400 deveria ser recusa");
  assert(isInteractiveRejection(404), "404 deveria ser recusa");
  assert(!isInteractiveRejection(429), "429 nao pode ser recusa (fila/cota)");
  assert(!isInteractiveRejection(500), "500 nao pode ser recusa (evita duplicidade)");
  const botoes = { buttons: [{ type: "reply" as const, label: "ok" }] };
  assert(talkxInteractiveOutcome(botoes, true) === "fallback_text", "fallback nao registrado");
  assert(talkxInteractiveOutcome(botoes, false) === "interactive", "envio interativo nao registrado");
  assert(talkxInteractiveOutcome(null, false) === "simple_text", "texto simples nao registrado");
});
