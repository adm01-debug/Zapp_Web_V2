/**
 * L-04 — contrato do motor de fluxos do Chatbot.
 *
 * Cobre o que o editor permite desenhar: mensagem, pergunta com opções, condição
 * com ramos, ação, espera, transferência e fim. Cada caso corresponde a um
 * caminho que antes simplesmente não existia (nada lia `chatbot_flows.nodes`).
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  advanceFlow,
  answerQuestion,
  evaluateCondition,
  findStartNode,
  interpolate,
  matchesMenuTrigger,
  matchesTrigger,
  parseAnswer,
  parseTriggerList,
  renderQuestion,
  type EngineFlow,
  type EngineState,
} from "../chatbot-engine.ts";

function fluxo(nodes: EngineFlow["nodes"], edges: EngineFlow["edges"]): EngineFlow {
  return {
    id: "f1",
    name: "teste",
    trigger_type: "keyword",
    trigger_value: null,
    nodes,
    edges,
    variables: {},
    whatsapp_connection_id: "c1",
  };
}

const estadoInicial: EngineState = { nodeId: null, variables: {}, steps: 0, warnings: [] };
const agora = () => Date.parse("2026-12-09T12:00:00.000Z");

Deno.test("trigger: termo casa como palavra e nao dentro de outra", () => {
  assertEquals(parseTriggerList("oi, preco\nmenu"), ["oi", "preco", "menu"]);
  assertEquals(matchesTrigger("Oi, tudo bem?", "oi"), true);
  assertEquals(matchesTrigger("foi o que eu disse", "oi"), false);
  assertEquals(matchesTrigger("quero ver o PREÇO", "preco"), false);
  assertEquals(matchesTrigger("quero ver o preço", "preço"), true);
  assertEquals(matchesTrigger("mensagem", null), false);
});

Deno.test("menu: valor vazio ou * casa qualquer mensagem", () => {
  assertEquals(matchesMenuTrigger("qualquer coisa", null), true);
  assertEquals(matchesMenuTrigger("qualquer coisa", "*"), true);
  assertEquals(matchesMenuTrigger("2", "iniciar"), false);
});

Deno.test("mensagem: percorre start -> message -> end", () => {
  const f = fluxo(
    [
      { id: "s", type: "start", data: {} },
      { id: "m", type: "message", data: { content: "Bem-vindo!" } },
      { id: "e", type: "end", data: {} },
    ],
    [{ source: "s", target: "m" }, { source: "m", target: "e" }],
  );
  const r = advanceFlow(f, estadoInicial, { message: "oi" });
  assertEquals(r.status, "completed");
  assertEquals(r.actions, [{ kind: "text", text: "Bem-vindo!" }, { kind: "done" }]);
});

Deno.test("mensagem: usa o primeiro no quando nao existe no Inicio", () => {
  const f = fluxo([{ id: "m", type: "message", data: { content: "Oi" } }], []);
  assertEquals(findStartNode(f)?.id, "m");
  assertEquals(advanceFlow(f, estadoInicial, { message: "" }).status, "completed");
});

Deno.test("pergunta: envia o menu numerado e pausa esperando resposta", () => {
  const f = fluxo(
    [
      { id: "s", type: "start", data: {} },
      { id: "q", type: "question", data: { content: "Como posso ajudar?", options: ["Comprar", "Suporte"] } },
      { id: "e", type: "end", data: {} },
    ],
    [{ source: "s", target: "q" }, { source: "q", target: "e" }],
  );
  const r = advanceFlow(f, estadoInicial, { message: "oi" });
  assertEquals(r.status, "paused");
  assertEquals(r.actions[0], {
    kind: "text",
    text: "Como posso ajudar?\n\n*1.* Comprar\n*2.* Suporte",
  });
  assertEquals(r.actions[1], { kind: "pause", nodeId: "q", resumeAt: null, awaitingReply: true });
});

Deno.test("pergunta: resposta por numero segue a aresta da opcao", () => {
  const f = fluxo(
    [
      { id: "q", type: "question", data: { content: "Escolha", options: ["Comprar", "Suporte"] } },
      { id: "vendas", type: "message", data: { content: "Vamos comprar!" } },
      { id: "suporte", type: "message", data: { content: "Vamos ao suporte" } },
    ],
    [{ source: "q", target: "vendas" }, { source: "q", target: "suporte" }],
  );
  const r = answerQuestion(f, { nodeId: "q", variables: {}, steps: 1, warnings: [] }, "2", { now: agora });
  assertEquals(r.status, "completed");
  assertEquals(r.state.variables.opcao, 2);
  assertEquals(r.state.variables.opcao_texto, "Suporte");
  assertEquals(r.actions[0], { kind: "text", text: "Vamos ao suporte" });
});

Deno.test("pergunta: texto da opcao tambem casa", () => {
  assertEquals(parseAnswer("suporte", ["Comprar", "Suporte"]), 1);
  assertEquals(parseAnswer("1", ["Comprar", "Suporte"]), 0);
  assertEquals(parseAnswer("opcao 2", ["Comprar", "Suporte"]), 1);
  assertEquals(parseAnswer("banana", ["Comprar", "Suporte"]), null);
});

Deno.test("pergunta: resposta invalida reenvia o menu e continua pausada", () => {
  const f = fluxo(
    [
      { id: "q", type: "question", data: { content: "Escolha", options: ["Comprar", "Suporte"] } },
      { id: "e", type: "end", data: {} },
    ],
    [{ source: "q", target: "e" }],
  );
  const r = answerQuestion(f, { nodeId: "q", variables: {}, steps: 1, warnings: [] }, "banana", {
    maxReprompts: 3,
    now: agora,
  });
  assertEquals(r.status, "paused");
  assertEquals(r.state.variables.__reprovados, 1);
  assertEquals(r.actions[1], { kind: "pause", nodeId: "q", resumeAt: null, awaitingReply: true });
});

Deno.test("pergunta: apos o limite de repeticoes segue a primeira aresta", () => {
  const f = fluxo(
    [
      { id: "q", type: "question", data: { content: "Escolha", options: ["A"] } },
      { id: "e", type: "end", data: {} },
    ],
    [{ source: "q", target: "e" }],
  );
  const r = answerQuestion(f, { nodeId: "q", variables: { __reprovados: 3 }, steps: 1, warnings: [] }, "z", {
    maxReprompts: 3,
    now: agora,
  });
  assertEquals(r.status, "completed");
  assertEquals(r.state.warnings.some((w) => w.startsWith("resposta_invalida")), true);
});

Deno.test("condicao: ramos true/false e operadores", () => {
  assertEquals(evaluateCondition("equals", "Sim", "sim"), true);
  assertEquals(evaluateCondition("not_equals", "sim", "sim"), false);
  assertEquals(evaluateCondition("contains", "quero comprar agora", "comprar"), true);
  assertEquals(evaluateCondition("not_contains", "quero comprar", "suporte"), true);
  assertEquals(evaluateCondition("greater_than", "10", "5"), true);
  assertEquals(evaluateCondition("less_than", "10", "5"), false);
  assertEquals(evaluateCondition("desconhecido", "a", "a"), false);
});

Deno.test("condicao: escolhe o ramo marcado na aresta", () => {
  const f = fluxo(
    [
      { id: "c", type: "condition", data: { condition: { field: "mensagem", operator: "contains", value: "preco" } } },
      { id: "sim", type: "message", data: { content: "Tabela de precos" } },
      { id: "nao", type: "message", data: { content: "Fale com um atendente" } },
    ],
    [{ source: "c", target: "sim", condition: "true" }, { source: "c", target: "nao", condition: "false" }],
  );
  const sim = advanceFlow(f, { nodeId: "c", variables: {}, steps: 0, warnings: [] }, { message: "qual o preco?" });
  assertEquals(sim.actions[0], { kind: "text", text: "Tabela de precos" });
  const nao = advanceFlow(f, { nodeId: "c", variables: {}, steps: 0, warnings: [] }, { message: "bom dia" });
  assertEquals(nao.actions[0], { kind: "text", text: "Fale com um atendente" });
});

Deno.test("condicao: sem rotulo, true = primeira aresta e false = segunda", () => {
  const f = fluxo(
    [
      { id: "c", type: "condition", data: { condition: { field: "mensagem", operator: "equals", value: "a" } } },
      { id: "x", type: "message", data: { content: "X" } },
      { id: "y", type: "message", data: { content: "Y" } },
    ],
    [{ source: "c", target: "x" }, { source: "c", target: "y" }],
  );
  assertEquals(advanceFlow(f, { nodeId: "c", variables: {}, steps: 0, warnings: [] }, { message: "a" }).actions[0],
    { kind: "text", text: "X" });
  assertEquals(advanceFlow(f, { nodeId: "c", variables: {}, steps: 0, warnings: [] }, { message: "b" }).actions[0],
    { kind: "text", text: "Y" });
});

Deno.test("acao: grava variavel e interpola no texto seguinte", () => {
  const f = fluxo(
    [
      { id: "a", type: "action", data: { action: "set_variable:nome=Maria" } },
      { id: "m", type: "message", data: { content: "Ola {{nome}}!" } },
    ],
    [{ source: "a", target: "m" }],
  );
  const r = advanceFlow(f, { nodeId: "a", variables: {}, steps: 0, warnings: [] }, { message: "" });
  assertEquals(r.state.variables.nome, "Maria");
  assertEquals(r.actions[0], { kind: "text", text: "Ola Maria!" });
  assertEquals(interpolate("{{ausente}} fim", {}), " fim");
});

Deno.test("acao: desconhecida vira aviso, nao falha", () => {
  const f = fluxo([{ id: "a", type: "action", data: { action: "tag:cliente-vip" } }], []);
  const r = advanceFlow(f, { nodeId: "a", variables: {}, steps: 0, warnings: [] }, { message: "" });
  assertEquals(r.status, "completed");
  assertEquals(r.state.warnings, ["acao_desconhecida:tag"]);
});

Deno.test("espera: pausa com prazo calculado", () => {
  const f = fluxo(
    [
      { id: "d", type: "delay", data: { delaySeconds: 30 } },
      { id: "m", type: "message", data: { content: "Passaram 30s" } },
    ],
    [{ source: "d", target: "m" }],
  );
  const r = advanceFlow(f, estadoInicial, { message: "", now: agora });
  assertEquals(r.actions[0], {
    kind: "pause",
    nodeId: "d",
    resumeAt: "2026-12-09T12:00:30.000Z",
    awaitingReply: false,
  });
  assertEquals(r.state.nodeId, "d");
});

Deno.test("espera: valor invalido cai no padrao de 5 segundos", () => {
  const f = fluxo([{ id: "d", type: "delay", data: { delaySeconds: 0 } }], []);
  const r = advanceFlow(f, estadoInicial, { message: "", now: agora });
  assertEquals(r.actions[0], {
    kind: "pause",
    nodeId: "d",
    resumeAt: "2026-12-09T12:00:05.000Z",
    awaitingReply: false,
  });
});

Deno.test("transferir: emite a transferencia com motivo e encerra", () => {
  const f = fluxo([{ id: "t", type: "transfer", data: { transferTo: "Financeiro" } }], []);
  const r = advanceFlow(f, estadoInicial, { message: "" });
  assertEquals(r.status, "completed");
  assertEquals(r.actions[0], { kind: "transfer", reason: "Financeiro" });
});

Deno.test("grafo em laco nao gira para sempre", () => {
  const f = fluxo(
    [
      { id: "a", type: "message", data: { content: "de novo" } },
      { id: "b", type: "message", data: { content: "outra vez" } },
    ],
    [{ source: "a", target: "b" }, { source: "b", target: "a" }],
  );
  const r = advanceFlow(f, estadoInicial, { message: "" }, );
  assertEquals(r.status, "failed");
  assertEquals(r.error, "passos_demais:60");
  assertEquals(r.actions.length, 60);
});

Deno.test("no inexistente e tipo desconhecido falham com motivo", () => {
  const solto = fluxo([{ id: "a", type: "message", data: { content: "x" } }], [{ source: "a", target: "fantasma" }]);
  const r1 = advanceFlow(solto, estadoInicial, { message: "" });
  assertEquals(r1.error, "no_inexistente:fantasma");

  const estranho = fluxo([{ id: "z", type: "video", data: {} }], []);
  const r2 = advanceFlow(estranho, estadoInicial, { message: "" });
  assertEquals(r2.error, "tipo_de_no_desconhecido:video");
});

Deno.test("renderQuestion sem opcoes devolve so o conteudo", () => {
  assertEquals(renderQuestion("Ola {{nome}}", undefined, { nome: "Ana" }), "Ola Ana");
  assertEquals(renderQuestion("", ["A"], {}), "*1.* A");
});
