import { redactAiMessages, redactDocumentos, redactDocumentosValue, redactLogText, redactLogValue, redactSegredos } from "./redact-pii.ts";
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

Deno.test("redactSegredos mascara bearer, chave de provedor e JWT (IA-059)", () => {
  assertEquals(
    redactSegredos("req Authorization: Bearer abc123def456ghi789"),
    "req Authorization: Bearer ***",
  );
  assertEquals(redactSegredos("usou sk-proj-abcdefghij1234567890 no provider"), "usou *** no provider");
  assertEquals(redactSegredos("chave sk-abcdefghij1234567890abc"), "chave ***");
  assertEquals(
    redactSegredos("jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop fim"),
    "jwt *** fim",
  );
});

Deno.test("redactSegredos mascara chave=valor em query e corpo", () => {
  assertEquals(redactSegredos("?api_key=abcdef123456&x=1"), "?api_key=***&x=1");
  assertEquals(redactSegredos("password: hunter2secreto"), "password: ***");
  assertEquals(redactSegredos('{"token":"abc123def456"}'), '{"token":"***"}');
});

Deno.test("redactSegredos nao mexe em log comum", () => {
  const txt = "provider=openai status=502 rid=3f2c9a1e durou 1234ms";
  assertEquals(redactSegredos(txt), txt);
});

Deno.test("Logger nao imprime token nem chave do provedor (IA-059)", () => {
  const linhas: string[] = [];
  const orig = { log: console.log, warn: console.warn, error: console.error };
  console.log = (l: string) => linhas.push(l);
  console.warn = (l: string) => linhas.push(l);
  console.error = (l: string) => linhas.push(l);
  try {
    const log = new Logger("ai-generate");
    log.error("falha no provedor", {
      authorization: "Bearer abc123def456ghi789",
      api_key: "sk-proj-abcdefghij1234567890",
      prompt: "cliente informou cpf 123.456.789-09",
    });
  } finally {
    console.log = orig.log;
    console.warn = orig.warn;
    console.error = orig.error;
  }
  const linha = linhas.join("\n");
  if (linha.includes("abc123def456ghi789")) throw new Error("bearer vazou: " + linha);
  if (linha.includes("sk-proj-abcdefghij")) throw new Error("chave de provedor vazou: " + linha);
  if (linha.includes("123.456.789-09")) throw new Error("cpf vazou: " + linha);
});


// ── IA-059 (fechamento) — telefone e e-mail do contato também saem mascarados ──

Deno.test("redactLogText mascara telefone do contato e preserva o resto da linha", () => {
  assertEquals(
    redactLogText("[OPT-OUT] 5511999998888 adicionado a talkx_blacklist"),
    "[OPT-OUT] **********888 adicionado a talkx_blacklist",
  );
  assertEquals(
    redactLogText("contato (11) 99999-8888 pediu reembolso"),
    "contato (**) *****-888 pediu reembolso",
  );
});

Deno.test("redactLogText mascara e-mail preservando a inicial e o dominio", () => {
  assertEquals(
    redactLogText("falha ao notificar fulano.silva@promo.com.br"),
    "falha ao notificar f***@promo.com.br",
  );
});

Deno.test("redactLogText não mexe em log operacional comum", () => {
  const txt = "provider=openai status=502 rid=3f2c9a1e durou 1234ms instance=promo-01";
  assertEquals(redactLogText(txt), txt);
  // id externo curto e status não são telefone
  assertEquals(redactLogText("messages.set: synced 12, skipped 0"), "messages.set: synced 12, skipped 0");
});

Deno.test("redactLogValue mascara aninhado e Error sem perder a estrutura", () => {
  const ctx = {
    status: 500,
    contato: { telefone: "5511999998888", email: "fulano@promo.com.br" },
    lista: ["cpf 123.456.789-09"],
  };
  const saida = redactLogValue(ctx) as typeof ctx;
  assertEquals(saida.status, 500);
  assertEquals(saida.contato.telefone, "**********888");
  assertEquals(saida.contato.email, "f***@promo.com.br");
  assertEquals(saida.lista, ["cpf ***.***.***-09"]);
  assertEquals(saida.contato.telefone, (ctx.contato.telefone));

  assertEquals(redactLogValue(new Error("falhou para 5511999998888")), {
    name: "Error",
    message: "falhou para **********888",
  });
});

Deno.test("Logger imprime telefone e e-mail mascarados (IA-059)", () => {
  const linhas: string[] = [];
  const orig = { log: console.log, warn: console.warn, error: console.error };
  console.log = (l: string) => linhas.push(l);
  console.warn = (l: string) => linhas.push(l);
  console.error = (l: string) => linhas.push(l);
  try {
    new Logger("evolution-webhook").warn("falha", {
      telefone: "5511999998888",
      email: "fulano@promo.com.br",
      mensagem: "erro do provedor para 5511999998888",
    });
  } finally {
    console.log = orig.log;
    console.warn = orig.warn;
    console.error = orig.error;
  }
  const linha = linhas.join("\n");
  if (linha.includes("5511999998888")) throw new Error("telefone vazou: " + linha);
  if (linha.includes("fulano@promo.com.br")) throw new Error("e-mail vazou: " + linha);
});
