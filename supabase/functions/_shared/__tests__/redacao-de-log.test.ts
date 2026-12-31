// IA-059 — o redator, caso a caso, com valores PLANTADOS.
//
// Regra do teste: cada caso planta um valor sensível realista e exige que ele não
// sobreviva. E, no fim, um caso exige o contrário: que a mensagem comum continue
// legível — senão a "solução" vira apagar tudo, a equipe não consegue depurar e
// volta a gravar o valor cru.

import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { redigirErro, redigirParaLog } from "../redacao-de-log.ts";

const SEGREDOS = {
  bearer: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123",
  jwt: "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.assinatura_longa",
  chaveIA: "sk-abcdef1234567890abcdef1234567890",
  chaveSupabase: "sbp_abcdef1234567890abcdef1234567890abcd",
  querystring: "https://api.exemplo/rota?access_token=segredo123&pagina=2",
  base64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  email: "cliente.teste@promobrindes.com.br",
  cpf: "123.456.789-09",
  cnpj: "12.345.678/0001-95",
  telefone: "(11) 98765-4321",
  telefoneIntl: "+55 11 98765-4321",
};

Deno.test("IA-059 — nenhum valor plantado sobrevive ao redator", () => {
  for (const [nome, valor] of Object.entries(SEGREDOS)) {
    const saida = redigirParaLog(`falha ao processar: ${valor} (fim)`);
    assert(
      !saida.includes(valor),
      `o segredo "${nome}" sobreviveu no log: ${saida}`,
    );
    assert(saida.includes("[REDACTED]"), `"${nome}" não foi redigido (saída: ${saida})`);
  }
});

Deno.test("IA-059 — chave em querystring: o nome do parâmetro sobrevive, o valor não", () => {
  const saida = redigirParaLog(SEGREDOS.querystring);
  assert(saida.includes("access_token="), "o parâmetro sumiu; o log perdeu utilidade");
  assert(!saida.includes("segredo123"), "o valor do token sobreviveu");
  assert(saida.includes("pagina=2"), "parâmetro não sensível foi apagado sem motivo");
});

Deno.test("IA-059 — o redator NÃO apaga demais (senão o log fica inútil)", () => {
  const mensagem = "talkx_recipient_completion_failed: sem permissão para completar o destinatario";
  const saida = redigirParaLog(mensagem);
  assertEquals(saida, mensagem, "mensagem comum foi alterada — log perdeu legibilidade");
});

Deno.test("IA-059 — erro do Postgres: o valor da linha não sai, o nome da coluna sim", () => {
  // Erro REAL de banco: é este formato que vaza o telefone do cliente.
  const erro = new Error(
    'duplicate key value violates unique constraint "contacts_phone_key" (phone)=(5511987654321)',
  );
  const saida = redigirErro(erro);
  assert(!saida.includes("5511987654321"), `o telefone sobreviveu: ${saida}`);
  assert(saida.includes("contacts_phone_key"), "o nome da constraint sumiu; perdeu a depuração");
});

Deno.test("IA-059 — exceção de rede com token na URL sai redigida", () => {
  const saida = redigirErro(new Error("fetch failed: https://gw.exemplo/v1?apikey=abc123def456&x=1"));
  assert(!saida.includes("abc123def456"), `a chave sobreviveu: ${saida}`);
});

Deno.test("IA-059 — corte é DECLARADO, não silencioso", () => {
  const longo = "erro ".repeat(200);
  const saida = redigirParaLog(longo, 50);
  assert(saida.startsWith("erro "), "perdeu o começo (que é o mais informativo)");
  assert(/\[\+\d+\]$/.test(saida), `o corte não foi declarado: ${saida.slice(-20)}`);
});

Deno.test("IA-059 — entrada não textual não vira 'undefined'", () => {
  assertEquals(redigirParaLog(undefined), "");
  assertEquals(redigirParaLog(null), "");
  assert(redigirParaLog({ erro: "falhou" }).includes("falhou"), "objeto deveria ser serializado");
  assert(!redigirParaLog({}).includes("undefined"), "objeto vazio gerou 'undefined'");
});
