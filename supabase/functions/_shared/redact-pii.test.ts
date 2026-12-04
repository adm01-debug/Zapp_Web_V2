import { redactAiMessages, redactDocumentos, redactDocumentosValue } from "./redact-pii.ts";
import { Logger } from "./validation.ts";

function assertEquals(actual: unknown, expected: unknown, msg = "") {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${msg}\nesperado: ${e}\nrecebido: ${a}`);
}

Deno.test("redactDocumentos mascara CPF, CNPJ e cartão como o front (mascararParaIA)", () => {
  assertEquals(redactDocumentos("cpf 123.456.789-09 ok"), "cpf ***.***.***-09 ok");
  assertEquals(redactDocumentos("cpf 12345678909"), "cpf *********09");
  assertEquals(redactDocumentos("cnpj 12.345.678/0001-95"), "cnpj **.***.***/**01-95");
  assertEquals(redactDocumentos("cartão 4111 1111 1111 1111"), "cartão **** **** **** ****");
  assertEquals(redactDocumentos("cartão 4111111111111111"), "cartão **** **** **** ****");
});

Deno.test("redactDocumentos não mexe em texto sem documento", () => {
  const txt = "provider=openai status=502 id=3f2c9a1e-1b2c-4d5e-8f90-123456789abc durou 1234ms";
  assertEquals(redactDocumentos(txt), txt);
});

Deno.test("redactDocumentosValue preserva números e estrutura", () => {
  assertEquals(
    redactDocumentosValue({ status: 500, tokens: 12345678909, ok: true, nested: ["cpf 123.456.789-09"] }),
    { status: 500, tokens: 12345678909, ok: true, nested: ["cpf ***.***.***-09"] },
  );
});

Deno.test("redactAiMessages mascara o texto enviado mantendo papel e partes (L-40)", () => {
  const entrada = [
    { role: "user", content: "meu cpf é 123.456.789-09" },
    { role: "assistant", content: [{ type: "text", text: "cartão 4111 1111 1111 1111" }, { type: "image_url", image_url: { url: "x" } }] },
    { role: "user", content: 42 },
  ];
  const saida = redactAiMessages(entrada) as typeof entrada;

  assertEquals(saida[0], { role: "user", content: "meu cpf é ***.***.***-09" });
  assertEquals(saida[1].role, "assistant");
  assertEquals(saida[1].content, [
    { type: "text", text: "cartão **** **** **** ****" },
    { type: "image_url", image_url: { url: "x" } },
  ]);
  assertEquals(saida[2], { role: "user", content: 42 });
  // A entrada NÃO é mutada: quem chamou continua com o texto original.
  assertEquals(entrada[0].content, "meu cpf é 123.456.789-09");
});

Deno.test("redactAiMessages mantém conversa sem documento intacta", () => {
  const entrada = [
    { role: "system", content: "Voce e o atendente da Promo." },
    { role: "user", content: "quando chega meu pedido 12345?" },
  ];
  assertEquals(redactAiMessages(entrada), entrada);
});

Deno.test("Logger não imprime CPF/cartão vindos do texto de erro do provedor (IA-059)", () => {
  const captured: string[] = [];
  const original = console.error;
  console.error = ((msg?: unknown) => { captured.push(String(msg)); }) as typeof console.error;
  try {
    new Logger("ai-proxy").error("Final provider error", {
      status: 400,
      error: "invalid input near 'meu cpf é 123.456.789-09 e cartão 4111 1111 1111 1111'",
    });
  } finally {
    console.error = original;
  }
  const linha = captured.join("\n");
  if (linha.includes("123.456.789-09") || linha.includes("4111 1111 1111 1111")) {
    throw new Error(`log vazou documento: ${linha}`);
  }
  const parsed = JSON.parse(linha);
  assertEquals(parsed.status, 400);
  assertEquals(parsed.fn, "ai-proxy");
});
