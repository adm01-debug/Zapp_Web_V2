// IA-CHATBOT-001 (P1) — o chatbot L1 precisa usar o `connectionId` DA MENSAGEM
// para escolher o flow e montar o histórico.
//
// Defeito medido: o handler recebia `connectionId` no corpo e o DESCARTAVA — a
// consulta de `chatbot_flows` não filtrava por conexão (`.limit(1)` pegava um flow
// ativo qualquer) e o histórico de `messages` era só por contato. Consequência
// real: um flow e um histórico de OUTRO número respondiam por esta conexão.
//
// Estes testes exercitam o handler de verdade (importado, sem abrir porta) contra
// um PostgREST e um provedor de IA falsos, servidos em 127.0.0.1. O que se mede:
//   1. requisição SEM `connectionId` (ausente, nulo ou inválido) é REJEITADA na
//      entrada, sem consultar flow, histórico nem chamar a IA;
//   2. flow de OUTRA conexão não atende esta conexão (e nada é respondido);
//   3. o histórico do prompt carrega só as mensagens da conexão da mensagem;
//   4. as consultas emitidas SEMPRE carregam o filtro `whatsapp_connection_id`.
//
// IA-106 (SL-086 — Bloco 11): a mensagem de entrada não pode ir DUAS vezes ao
// modelo. O webhook grava a fala do cliente em `messages` antes de acionar o
// bot, então ela já é a linha mais recente do histórico; o handler, porém,
// anexava a mesma fala outra vez. O que se mede aqui: com a mensagem JÁ
// persistida ela entra no prompt UMA vez (e o histórico anterior fica); sem
// persistência ela é anexada como sempre, uma vez; e a fala do ATENDENTE com o
// mesmo texto não é comida pelo dedupe.
//
// Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1

import { buildKbSearchQuery, handleChatbotL1Request } from "./index.ts";
import { setAiHostResolverForContracts } from "../_shared/ai-provider-egress.ts";

// IA-016 — o adaptador do provedor sai por `validatedAiFetch`, que resolve o DNS do
// endpoint (anti-rebinding). Este contrato roda com `--allow-net=127.0.0.1` (sem DNS
// público) e o endpoint do provedor aqui é dublado, então a resolução é FIXADA num IP
// público. A política de egress continua aplicada: o endereço ainda passa por
// `isBlockedIpAddress`; só a consulta DNS deixa de depender da rede do CI.
setAiHostResolverForContracts(() => Promise.resolve(["93.184.216.34"] as const));

// ── fixtures ────────────────────────────────────────────────────────────────

const CONEXAO_A = "11111111-1111-4111-8111-111111111111";
const CONEXAO_B = "22222222-2222-4222-8222-222222222222";
const CONTATO = "33333333-3333-4333-8333-333333333333";
const SEGREDO_WEBHOOK = "segredo-do-webhook-do-chatbot";

type Linha = Record<string, unknown>;

function flow(id: string, conexao: string): Linha {
  return { id, name: `Flow ${id}`, is_active: true, trigger_type: "ai_l1", whatsapp_connection_id: conexao };
}

function mensagem(conteudo: string, conexao: string, criadaEm: string): Linha {
  return {
    content: conteudo,
    sender: "contact",
    message_type: "text",
    contact_id: CONTATO,
    whatsapp_connection_id: conexao,
    created_at: criadaEm,
  };
}

/** Perde a corrida para a deadlock de `console.log`? Não: silencia o logger das edges. */
function silenciarLogs() {
  const original = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  console.log = () => {};
  console.warn = () => {};
  console.error = () => {};
  console.info = () => {};
  return () => Object.assign(console, original);
}

// ── asserções locais (sem import remoto novo) ───────────────────────────────

function afirma(condicao: unknown, mensagem: string): asserts condicao {
  if (!condicao) throw new Error(mensagem);
}

function igual(recebido: unknown, esperado: unknown, mensagem: string) {
  if (recebido !== esperado) {
    throw new Error(`${mensagem} — recebi ${JSON.stringify(recebido)}, esperava ${JSON.stringify(esperado)}`);
  }
}

function afirmaErroConnectionId(status: number, corpo: Record<string, unknown>) {
  igual(status, 422, "falha de connectionId precisa usar HTTP 422");

  const erro = corpo.error as Record<string, unknown> | undefined;
  afirma(erro, "resposta precisa conter o objeto error");
  igual(erro.code, "VALIDATION_ERROR", "falha precisa usar o código canônico de validação");

  const campos = erro.fields as Array<Record<string, unknown>> | undefined;
  afirma(Array.isArray(campos), "erro de validação precisa listar os campos inválidos");
  afirma(
    campos.some((campo) => campo.path === "connectionId"),
    "erro de validação precisa identificar o campo connectionId",
  );
}

// ── infraestrutura falsa ────────────────────────────────────────────────────

interface Chamada {
  metodo: string;
  caminho: string;
  params: URLSearchParams;
  corpo: string;
  /** true quando o filtro `whatsapp_connection_id=eq.<valor>` está na query. */
  filtraConexao: boolean;
  conexao: string | null;
}

interface Cenario {
  fluxos: Linha[];
  mensagens: Linha[];
  artigos?: Linha[];
  /** IA-108: quem tem a posse da conversa ('agent' | 'bot' | null). */
  dono?: "agent" | "bot" | null;
  /** IA-089: resultado da RPC search_knowledge_base (padrão: um artigo relevante). */
  kbHits?: Linha[];
  /** IA-089: a RPC search_knowledge_base falha (erro do PostgREST). */
  kbErro?: boolean;
  /** IA-089: troca a saída do modelo falso (JSON cru). */
  saidaModelo?: string;
}

interface CenarioVivo {
  chamadas: Chamada[];
  prompts: string[];
  encerrar: () => Promise<void>;
  restauraEnv: () => void;
}

const IGNORADOS = new Set(["select", "limit", "order", "columns", "on_conflict"]);

function casaFiltros(linha: Linha, params: URLSearchParams): boolean {
  for (const [chave, valor] of params) {
    if (IGNORADOS.has(chave)) continue;
    if (!valor.startsWith("eq.")) continue;
    if (String(linha[chave] ?? "") !== valor.slice(3)) return false;
  }
  return true;
}

function aplicaOrdem(linhas: Linha[], params: URLSearchParams): Linha[] {
  const ordem = params.get("order");
  if (!ordem) return linhas;
  const [coluna, direcao] = ordem.split(".");
  return [...linhas].sort((a, b) => {
    const va = String(a[coluna] ?? "");
    const vb = String(b[coluna] ?? "");
    return va < vb ? (direcao === "desc" ? 1 : -1) : va > vb ? (direcao === "desc" ? -1 : 1) : 0;
  });
}

async function hmacHex(payload: string, segredo: string): Promise<string> {
  const chave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(segredo),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const buf = await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const ARTIGO_PADRAO: Linha = {
  id: "artigo-1",
  title: "Prazo de entrega",
  content: "Entregamos em 5 dias úteis",
  category: "Logística",
  tags: [],
  rank: 0.8,
};

/** Endpoint cadastrado do provedor (host vinculado ao OPENAI_API_KEY). */
const ENDPOINT_PROVEDOR_IA = "https://api.openai.com/v1/chat/completions";

const SAIDA_DO_MODELO = JSON.stringify({
  handled: true,
  response: "Resposta do bot",
  transfer_to_human: false,
  confidence: 0.9,
  detected_sentiment: "neutro",
});

/**
 * Sobe o PostgREST falso + o provedor de IA falso, aponta as envs para eles e
 * devolve os registros. O cenário é isolado por teste (portas efêmeras).
 */
async function abrirCenario(cenario: Cenario): Promise<CenarioVivo> {
  const prompts: string[] = [];

  // 1) provedor de IA falso (recebe o prompt montado pelo handler)
  const ia = Deno.serve({ port: 0, hostname: "127.0.0.1" }, async (req) => {
    prompts.push(await req.text());
    return new Response(JSON.stringify({
      choices: [{ message: { content: cenario.saidaModelo ?? SAIDA_DO_MODELO } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    }), { headers: { "content-type": "application/json" } });
  });
  const urlIA = `http://127.0.0.1:${(ia.addr as Deno.NetAddr).port}/v1/chat`;
  // IA-016/IA-017: o dispatch só aceita https público no host vinculado ao
  // OPENAI_API_KEY. O provedor cadastrado aponta para esse host e o fetch do
  // teste desvia só essas chamadas para o provedor falso local.
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = ((entrada: string | URL | Request, init?: RequestInit) => {
    const alvo = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    return fetchOriginal(alvo.startsWith(ENDPOINT_PROVEDOR_IA) ? urlIA : entrada, init);
  }) as typeof fetch;

  const tabelas: Record<string, Linha[]> = {
    chatbot_flows: cenario.fluxos,
    messages: cenario.mensagens,
    contacts: [{
      id: CONTATO,
      name: "Cliente Teste",
      company: "ACME",
      tags: ["vip"],
      ai_priority: null,
      ai_sentiment: null,
    }],
    ai_providers: [{
      id: "prov-1",
      name: "Provedor Falso",
      provider_type: "openai_compatible",
      api_endpoint: ENDPOINT_PROVEDOR_IA,
      api_key_secret_name: "OPENAI_API_KEY",
      model: "modelo-falso",
      is_active: true,
      is_default: true,
      use_for: ["auto_reply"],
      config: {},
    }],
    knowledge_base_articles: cenario.artigos ?? [],
    ai_usage_logs: [],
  };

  const chamadas: Chamada[] = [];
  const db = Deno.serve({ port: 0, hostname: "127.0.0.1" }, async (req) => {
    const url = new URL(req.url);
    const corpo = req.method === "GET" || req.method === "HEAD" ? "" : await req.text();
    const caminho = url.pathname.replace(/^\/rest\/v1\//, "");
    const responde = (valor: unknown, status = 200) =>
      new Response(JSON.stringify(valor), { status, headers: { "content-type": "application/json" } });

    if (!url.pathname.startsWith("/rest/v1/")) {
      return responde({ erro: `nao stubado: ${req.method} ${url.pathname}` }, 404);
    }

    chamadas.push({
      metodo: req.method,
      caminho,
      params: url.searchParams,
      corpo,
      filtraConexao: url.searchParams.has("whatsapp_connection_id"),
      conexao: url.searchParams.get("whatsapp_connection_id")?.replace(/^eq\./, "") ?? null,
    });

    if (caminho.startsWith("rpc/")) {
      const fn = caminho.slice(4);
      if (fn === "search_knowledge_base") {
        if (cenario.kbErro) return responde({ message: "boom", code: "XX000" }, 500);
        return responde(cenario.kbHits ?? [ARTIGO_PADRAO]);
      }
      if (fn === "conversation_owner") return responde(cenario.dono ?? null);
      if (fn === "ai_budget_reserve") {
        return responde([{ id: "res-1", allowed: true, used_tokens: 0, limit_tokens: 200000 }]);
      }
      return responde(null);
    }

    if (req.method === "POST" || req.method === "PATCH") {
      // inserts/updates: corpo vazio de representação basta para o handler
      return responde([], req.method === "POST" ? 201 : 200);
    }

    const linhas = tabelas[caminho] ?? [];
    const filtradas = aplicaOrdem(linhas.filter((l) => casaFiltros(l, url.searchParams)), url.searchParams);
    const limite = url.searchParams.get("limit");
    return responde(limite ? filtradas.slice(0, Number(limite)) : filtradas);
  });
  const urlDB = `http://127.0.0.1:${(db.addr as Deno.NetAddr).port}`;

  const anteriores = new Map<string, string | undefined>();
  const novas: Record<string, string> = {
    SUPABASE_URL: urlDB,
    SUPABASE_SERVICE_ROLE_KEY: "service-role-falso",
    CHATBOT_L1_WEBHOOK_SECRET: SEGREDO_WEBHOOK,
    OPENAI_API_KEY: "chave-falsa",
  };
  for (const [chave, valor] of Object.entries(novas)) {
    anteriores.set(chave, Deno.env.get(chave));
    Deno.env.set(chave, valor);
  }

  return {
    chamadas,
    prompts,
    encerrar: async () => {
      globalThis.fetch = fetchOriginal;
      for (const [chave, valor] of anteriores) {
        if (valor === undefined) Deno.env.delete(chave); else Deno.env.set(chave, valor);
      }
      await db.shutdown();
      await ia.shutdown();
    },
    restauraEnv: () => {
      for (const [chave, valor] of anteriores) {
        if (valor === undefined) Deno.env.delete(chave); else Deno.env.set(chave, valor);
      }
    },
  };
}

/** Envia um corpo CRU (assinado como o webhook real) e devolve status + JSON. */
async function enviarCorpo(corpo: string) {
  const requisicao = new Request("http://localhost/functions/v1/chatbot-l1", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-webhook-signature": `sha256=${await hmacHex(corpo, SEGREDO_WEBHOOK)}`,
    },
    body: corpo,
  });
  const resposta = await handleChatbotL1Request(requisicao);
  return { status: resposta.status, corpo: await resposta.json() as Record<string, unknown> };
}

/** Chama o handler como o webhook real. `null` OMITE o campo `connectionId`. */
async function chamarChatbot(conexao: string | null, mensagemTexto = "Qual e o prazo de entrega?") {
  return enviarCorpo(JSON.stringify({
    contactId: CONTATO,
    message: mensagemTexto,
    ...(conexao === null ? {} : { connectionId: conexao }),
  }));
}

/** Roda um cenário com o logger silenciado e o ambiente restaurado ao final. */
async function comCenario(cenario: Cenario, fn: (vivo: CenarioVivo) => Promise<void>) {
  const devolverLogs = silenciarLogs();
  const vivo = await abrirCenario(cenario);
  try {
    await fn(vivo);
  } finally {
    await vivo.encerrar();
    devolverLogs();
  }
}

const consulta = (vivo: CenarioVivo, caminho: string) => vivo.chamadas.filter((c) => c.caminho === caminho);

// ── testes ──────────────────────────────────────────────────────────────────

Deno.test("IA-CHATBOT-001: flow de OUTRA conexão não atende esta conexão (nada é respondido)", async () => {
  // A conexão da mensagem (A) NÃO tem flow; existe só o flow da conexão B.
  await comCenario(
    { fluxos: [flow("flow-b", CONEXAO_B)], mensagens: [] },
    async (vivo) => {
      const { status, corpo } = await chamarChatbot(CONEXAO_A);

      igual(status, 200, "resposta do handler");
      igual(corpo.reason, "no_active_flow", "flow de outra conexão não pode ser usado");
      igual(corpo.handled, false, "não pode atender com flow alheio");
      igual(vivo.prompts.length, 0, "nenhuma chamada de IA pode acontecer sem flow da conexão");
      igual(consulta(vivo, "rpc/search_knowledge_base").length, 0, "nem consultar a base de conhecimento");

      const queryFlow = consulta(vivo, "chatbot_flows")[0];
      afirma(queryFlow, "o handler precisa consultar chatbot_flows");
      igual(queryFlow.conexao, CONEXAO_A, "a consulta de flow precisa filtrar a conexão da mensagem");
    },
  );
});

Deno.test("IA-CHATBOT-001: histórico do prompt traz só as mensagens da conexão da mensagem", async () => {
  await comCenario(
    {
      fluxos: [flow("flow-b", CONEXAO_B), flow("flow-a", CONEXAO_A)],
      mensagens: [
        mensagem("HISTORICO-DA-CONEXAO-B", CONEXAO_B, "2026-01-01T00:00:10Z"),
        mensagem("HISTORICO-DA-CONEXAO-A", CONEXAO_A, "2026-01-01T00:00:20Z"),
      ],
    },
    async (vivo) => {
      const { status, corpo } = await chamarChatbot(CONEXAO_A);

      igual(status, 200, "resposta do handler");
      igual(corpo.handled, true, "com flow da conexão, o bot atende");
      igual(vivo.prompts.length, 1, "uma chamada de IA");

      const prompt = vivo.prompts[0];
      afirma(prompt.includes("HISTORICO-DA-CONEXAO-A"), "o histórico da conexão precisa entrar no prompt");
      afirma(
        !prompt.includes("HISTORICO-DA-CONEXAO-B"),
        "mensagem de OUTRA conexão não pode vazar para o prompt",
      );

      const queryHistorico = consulta(vivo, "messages")[0];
      afirma(queryHistorico, "o handler precisa consultar messages");
      igual(queryHistorico.conexao, CONEXAO_A, "a consulta de histórico precisa filtrar a conexão da mensagem");
      igual(queryHistorico.filtraConexao, true, "sem o filtro de conexão o histórico de outro canal vazaria para o prompt");
    },
  );
});

Deno.test("IA-CHATBOT-001: com dois flows ativos, o escolhido é o da conexão da mensagem", async () => {
  // flow-B vem PRIMEIRO de propósito: sem filtro, `.limit(1)` pegaria o de B.
  await comCenario(
    {
      fluxos: [flow("flow-b", CONEXAO_B), flow("flow-a", CONEXAO_A)],
      mensagens: [mensagem("HISTORICO-A", CONEXAO_A, "2026-01-01T00:00:20Z")],
    },
    async (vivo) => {
      const { status, corpo } = await chamarChatbot(CONEXAO_B);

      igual(status, 200, "resposta do handler");
      igual(corpo.handled, true, "a conexão B tem flow ativo");
      const queryFlow = consulta(vivo, "chatbot_flows")[0];
      igual(queryFlow.conexao, CONEXAO_B, "filtro de flow pela conexão que recebeu a mensagem");
      igual(queryFlow.filtraConexao, true, "sem o filtro de conexão o flow de outro número seria usado");
    },
  );
});

Deno.test("IA-CHATBOT-001: requisição SEM connectionId é rejeitada sem tocar flow, histórico nem IA", async () => {
  await comCenario(
    {
      fluxos: [flow("flow-b", CONEXAO_B), flow("flow-a", CONEXAO_A)],
      mensagens: [mensagem("HISTORICO-A", CONEXAO_A, "2026-01-01T00:00:20Z")],
    },
    async (vivo) => {
      // Corpo do chamador legado: sem o campo `connectionId`.
      const { status, corpo } = await enviarCorpo(JSON.stringify({
        contactId: CONTATO,
        message: "Qual e o prazo de entrega?",
      }));

      afirmaErroConnectionId(status, corpo);
      igual(corpo.handled, undefined, "não pode atender sem a conexão da mensagem");
      igual(vivo.chamadas.length, 0, "nenhuma consulta ao banco pode acontecer sem a conexão");
      igual(vivo.prompts.length, 0, "nenhuma chamada à IA pode acontecer sem a conexão");
    },
  );
});

Deno.test("IA-CHATBOT-001: connectionId NULO é rejeitado como ausente", async () => {
  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [] },
    async (vivo) => {
      const { status, corpo } = await enviarCorpo(JSON.stringify({
        contactId: CONTATO,
        message: "qualquer",
        connectionId: null,
      }));

      afirmaErroConnectionId(status, corpo);
      igual(corpo.handled, undefined, "não pode atender sem a conexão da mensagem");
      igual(vivo.chamadas.length, 0, "nenhuma consulta ao banco pode acontecer sem a conexão");
      igual(vivo.prompts.length, 0, "nenhuma chamada à IA pode acontecer sem a conexão");
    },
  );
});

Deno.test("IA-CHATBOT-001: connectionId INVÁLIDO (não-UUID) é rejeitado na entrada", async () => {
  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [] },
    async (vivo) => {
      const { status, corpo } = await enviarCorpo(JSON.stringify({
        contactId: CONTATO,
        message: "qualquer",
        connectionId: "nao-e-um-uuid",
      }));

      afirmaErroConnectionId(status, corpo);
      igual(vivo.chamadas.length, 0, "nenhuma consulta ao banco pode acontecer com conexão inválida");
      igual(vivo.prompts.length, 0, "nenhuma chamada à IA pode acontecer com conexão inválida");
    },
  );
});

Deno.test("IA-CHATBOT-001: connectionId de TIPO ERRADO (não-string) é rejeitado na entrada", async () => {
  // Número, booleano e objeto NÃO são string: se o campo passasse sem
  // validação de tipo, qualquer um deles poderia virar filtro solto ou
  // derrubar a consulta — a proteção é rejeitar na ENTRADA, como os demais
  // caminhos do defeito (ausente, nulo, não-UUID).
  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [] },
    async (vivo) => {
      for (const conexaoErrada of [12345, true, { id: CONEXAO_A }, [CONEXAO_A]]) {
        const { status, corpo } = await enviarCorpo(JSON.stringify({
          contactId: CONTATO,
          message: "qualquer",
          connectionId: conexaoErrada,
        }));

        afirmaErroConnectionId(status, corpo);
      }
      igual(vivo.chamadas.length, 0, "nenhuma consulta ao banco pode acontecer com conexão de tipo errado");
      igual(vivo.prompts.length, 0, "nenhuma chamada à IA pode acontecer com conexão de tipo errado");
    },
  );
});

// ── IA-106: a fala do cliente não pode ir duas vezes ao modelo ───────────────

/** Conta quantas vezes `alvo` aparece no corpo enviado ao provedor. */
function ocorrencias(texto: string, alvo: string): number {
  return texto.split(alvo).length - 1;
}

Deno.test("IA-106: mensagem de entrada JÁ persistida entra no prompt uma única vez", async () => {
  // O webhook grava a mensagem do cliente em `messages` ANTES de acionar o bot:
  // ela é a linha mais recente do histórico e o handler a anexava de novo.
  const ENTRADA = "PRAZO-DE-ENTREGA-DO-PEDIDO-123";
  await comCenario(
    {
      fluxos: [flow("flow-a", CONEXAO_A)],
      mensagens: [
        mensagem("FALA-ANTERIOR-DO-CLIENTE", CONEXAO_A, "2026-01-01T00:00:10Z"),
        mensagem(ENTRADA, CONEXAO_A, "2026-01-01T00:00:20Z"),
      ],
    },
    async (vivo) => {
      const { status, corpo } = await chamarChatbot(CONEXAO_A, ENTRADA);

      igual(status, 200, "resposta do handler");
      igual(corpo.handled, true, "com flow da conexão, o bot atende");
      igual(vivo.prompts.length, 1, "uma chamada de IA");

      const prompt = vivo.prompts[0];
      igual(
        ocorrencias(prompt, ENTRADA),
        1,
        "a fala do cliente já persistida não pode ser enviada duas vezes ao modelo",
      );
      afirma(prompt.includes("FALA-ANTERIOR-DO-CLIENTE"), "a fala anterior do histórico continua no prompt");
      igual(consulta(vivo, "messages").length, 1, "o histórico continua sendo consultado uma vez");
    },
  );
});

Deno.test("IA-106: mensagem de entrada AINDA NÃO persistida é anexada uma única vez", async () => {
  // Se o chamador não persistiu a mensagem, o histórico não a contém: nada é
  // descartado e a fala entra como sempre — o dedupe não pode engolir a entrada.
  const ENTRADA = "PEDIDO-DE-ORCAMENTO-456";
  await comCenario(
    {
      fluxos: [flow("flow-a", CONEXAO_A)],
      mensagens: [mensagem("FALA-ANTERIOR-DO-CLIENTE", CONEXAO_A, "2026-01-01T00:00:10Z")],
    },
    async (vivo) => {
      const { status, corpo } = await chamarChatbot(CONEXAO_A, ENTRADA);

      igual(status, 200, "resposta do handler");
      igual(corpo.handled, true, "com flow da conexão, o bot atende");
      const prompt = vivo.prompts[0];
      igual(ocorrencias(prompt, ENTRADA), 1, "sem persistência a entrada é anexada (uma vez)");
      afirma(prompt.includes("FALA-ANTERIOR-DO-CLIENTE"), "a fala anterior do histórico continua no prompt");
    },
  );
});

Deno.test("IA-106: fala do ATENDENTE com o mesmo texto não é comida pelo dedupe", async () => {
  // A linha mais recente é do atendente com o MESMO texto da entrada: o dedupe
  // só pode remover fala do CLIENTE — o histórico do atendente é preservado.
  const ENTRADA = "OBRIGADO-PELO-RETORNO-789";
  await comCenario(
    {
      fluxos: [flow("flow-a", CONEXAO_A)],
      mensagens: [{ ...mensagem(ENTRADA, CONEXAO_A, "2026-01-01T00:00:20Z"), sender: "agent" }],
    },
    async (vivo) => {
      const { status, corpo } = await chamarChatbot(CONEXAO_A, ENTRADA);

      igual(status, 200, "resposta do handler");
      igual(corpo.handled, true, "com flow da conexão, o bot atende");
      igual(
        ocorrencias(vivo.prompts[0], ENTRADA),
        2,
        "a fala do atendente fica no histórico e a do cliente é anexada: duas falas distintas",
      );
    },
  );
});

Deno.test("IA-108: atendente com a posse da conversa → o bot NÃO responde", async () => {
  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [], dono: "agent" },
    async (vivo) => {
      const { status, corpo } = await chamarChatbot(CONEXAO_A);

      igual(status, 200, "resposta do handler");
      igual(corpo.handled, false, "o bot não pode falar por cima do atendente");
      igual(corpo.reason, "human_took_over", "motivo explícito para auditoria");
      igual(vivo.prompts.length, 0, "nenhuma chamada de IA: o humano é quem responde");
      igual(consulta(vivo, "rpc/search_knowledge_base").length, 0, "nem gastar busca na base");

      const queryPosse = consulta(vivo, "rpc/conversation_owner")[0];
      afirma(queryPosse, "o handler precisa consultar a posse da conversa");
    },
  );
});

Deno.test("IA-108: posse vencida ou do próprio bot → o bot responde normalmente", async () => {
  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [], dono: "bot" },
    async (vivo) => {
      const { corpo } = await chamarChatbot(CONEXAO_A);
      igual(corpo.handled, true, "com a posse do bot, ele atende");
      afirma(vivo.prompts[0], "deve ter chamado a IA");
    },
  );

  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [], dono: null },
    async (vivo) => {
      const { corpo } = await chamarChatbot(CONEXAO_A);
      igual(corpo.handled, true, "sem posse registrada, o bot atende");
    },
  );
});

// ── IA-089: abster-se sem fundamento ─────────────────────────────────────────

Deno.test("IA-089: falha na busca da base → kb_unavailable, sem chamar a IA", async () => {
  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [], kbErro: true, artigos: [ARTIGO_PADRAO] },
    async (vivo) => {
      const { status, corpo } = await chamarChatbot(CONEXAO_A);

      igual(status, 200, "resposta do handler");
      igual(corpo.handled, false, "sem saber o que a base diz, o bot não responde");
      igual(corpo.reason, "kb_unavailable", "falha da base é distinta de ausência de artigo");
      igual(vivo.prompts.length, 0, "nenhuma chamada de IA com a base indisponível");
      igual(consulta(vivo, "messages").length, 0, "nem buscar histórico");
      igual(consulta(vivo, "knowledge_base_articles").length, 0, "sem fallback de artigos aleatórios");
    },
  );
});

Deno.test("IA-089: base sem artigo relevante + pergunta factual → abstém (no_grounding)", async () => {
  await comCenario(
    {
      fluxos: [flow("flow-a", CONEXAO_A)],
      mensagens: [],
      kbHits: [],
      // Artigo publicado SEM relação com a pergunta: antes entrava no prompt.
      artigos: [{ title: "ARTIGO-ALEATORIO", content: "Horário da loja", category: "Geral", is_published: true }],
      saidaModelo: JSON.stringify({
        handled: true,
        response: "Entregamos em 2 dias",
        transfer_to_human: false,
        confidence: 0.9,
        detected_intent: "suporte",
      }),
    },
    async (vivo) => {
      const { status, corpo } = await chamarChatbot(CONEXAO_A);

      igual(status, 200, "resposta do handler");
      igual(corpo.handled, false, "sem fundamento o bot não responde fato");
      igual(corpo.transfer_to_human, true, "transfere para humano");
      igual(corpo.transfer_reason, "no_grounding", "motivo explícito de abstenção");
      igual(corpo.reason, "no_kb_match", "ausência de artigo é distinta de falha");
      igual(consulta(vivo, "knowledge_base_articles").length, 0, "não busca artigos aleatórios como fallback");
      igual(vivo.prompts.length, 1, "o modelo ainda é consultado (saudação pode passar)");
      afirma(vivo.prompts[0].includes("nenhum artigo relevante"), "o prompt declara a ausência de artigo");
      afirma(!vivo.prompts[0].includes("ARTIGO-ALEATORIO"), "artigo sem relevância não entra no prompt");
    },
  );
});

Deno.test("IA-089: base sem artigo relevante + saudação → o bot responde", async () => {
  for (const intencao of ["saudacao", "Saudação", "despedida", "agradecimento", "Confirmação"]) {
    await comCenario(
      {
        fluxos: [flow("flow-a", CONEXAO_A)],
        mensagens: [],
        kbHits: [],
        saidaModelo: JSON.stringify({
          handled: true,
          response: "Olá! Como posso ajudar?",
          transfer_to_human: false,
          confidence: 0.95,
          matched_article: null,
          detected_intent: intencao,
        }),
      },
      async () => {
        const { corpo } = await chamarChatbot(CONEXAO_A, "Oi, bom dia");
        igual(corpo.handled, true, `saudação (${intencao}) não precisa de fundamento`);
        igual(corpo.reason, undefined, "sem motivo de abstenção");
      },
    );
  }
});

Deno.test("IA-089: base sem artigo + modelo cita artigo que não recebeu → abstém", async () => {
  await comCenario(
    {
      fluxos: [flow("flow-a", CONEXAO_A)],
      mensagens: [],
      kbHits: [],
      saidaModelo: JSON.stringify({
        handled: true,
        response: "Olá!",
        transfer_to_human: false,
        confidence: 0.95,
        matched_article: "Artigo inventado",
        detected_intent: "saudacao",
      }),
    },
    async () => {
      const { corpo } = await chamarChatbot(CONEXAO_A);
      igual(corpo.handled, false, "artigo citado sem ter sido recuperado é fundamento falso");
      igual(corpo.transfer_reason, "no_grounding", "motivo explícito de abstenção");
    },
  );
});

Deno.test("IA-089: com artigo recuperado e matched_article omitido → o bot responde", async () => {
  // Guarda de regressão: o campo é opcional no contrato e o modelo o omite.
  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [], kbHits: [ARTIGO_PADRAO] },
    async (vivo) => {
      const { corpo } = await chamarChatbot(CONEXAO_A);
      igual(corpo.handled, true, "com fundamento recuperado, a resposta segue");
      igual(corpo.reason, undefined, "sem motivo de abstenção");
      afirma(vivo.prompts[0].includes("Entregamos em 5 dias"), "o artigo recuperado entra no prompt");
    },
  );
});

Deno.test("IA-089: consulta da base usa termos significativos unidos por OR (não AND da frase inteira)", () => {
  igual(
    buildKbSearchQuery("Oi, qual o prazo de entrega para São Paulo?"),
    "prazo or entrega or paulo",
    "saudação, palavras de função e pontuação saem; o resto vira OR",
  );
  igual(buildKbSearchQuery("Oi, bom dia!"), "", "só saudação não gera consulta");
  igual(buildKbSearchQuery("  "), "", "mensagem vazia não gera consulta");
  igual(
    buildKbSearchQuery('Entrega -expressa "grátis" OR entrega'),
    "entrega or expressa or grátis",
    "sem negação/aspas do websearch, sem operador do usuário, sem repetição, acento mantido",
  );
});

Deno.test("IA-089: frase realista chega à RPC como OR dos termos e o artigo achado fundamenta a resposta", async () => {
  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [], kbHits: [ARTIGO_PADRAO] },
    async (vivo) => {
      const { corpo } = await chamarChatbot(CONEXAO_A, "Oi, qual o prazo de entrega para São Paulo?");
      const rpc = consulta(vivo, "rpc/search_knowledge_base");
      igual(rpc.length, 1, "uma busca na base");
      const args = JSON.parse(rpc[0].corpo);
      igual(args.search_query, "prazo or entrega or paulo", "a RPC recebe a consulta em OR, não a mensagem crua");
      igual(args.max_results, 5, "limite de artigos mantido");
      igual(corpo.handled, true, "com artigo recuperado o bot responde");
      igual(corpo.reason, undefined, "sem abstenção");
    },
  );
});

Deno.test("IA-089: mensagem só de saudação não chama a RPC (evita ILIKE '%%' casar a base toda)", async () => {
  await comCenario(
    {
      fluxos: [flow("flow-a", CONEXAO_A)],
      mensagens: [],
      saidaModelo: JSON.stringify({
        handled: true,
        response: "Olá! Como posso ajudar?",
        transfer_to_human: false,
        confidence: 0.95,
        matched_article: null,
        detected_intent: "saudacao",
      }),
    },
    async (vivo) => {
      const { corpo } = await chamarChatbot(CONEXAO_A, "Oi, bom dia!");
      igual(consulta(vivo, "rpc/search_knowledge_base").length, 0, "nada a buscar");
      igual(corpo.handled, true, "saudação responde sem fundamento");
      afirma(vivo.prompts[0].includes("nenhum artigo relevante"), "prompt declara base sem artigo");
    },
  );
});

// ── IA-087: citação validada contra os artigos injetados ────────────────────

const ARTIGO_UUID = "6f1c2b9e-1a2b-4c3d-8e4f-0123456789ab";
const ARTIGO_COM_ID: Linha = { ...ARTIGO_PADRAO, id: ARTIGO_UUID };
const VERSAO = "2026-11-30T10:00:00+00:00";

function saidaCitando(id: unknown): string {
  return JSON.stringify({
    handled: true,
    response: "Entregamos em 5 dias úteis.",
    transfer_to_human: false,
    confidence: 0.9,
    matched_article: "Texto livre do modelo",
    matched_article_id: id,
  });
}

Deno.test("IA-087: citação de artigo injetado devolve id, versão e o título do banco", async () => {
  await comCenario(
    {
      fluxos: [flow("flow-a", CONEXAO_A)],
      mensagens: [],
      kbHits: [ARTIGO_COM_ID],
      artigos: [{ id: ARTIGO_UUID, updated_at: VERSAO }],
      saidaModelo: saidaCitando(ARTIGO_UUID),
    },
    async (vivo) => {
      const { corpo } = await chamarChatbot(CONEXAO_A);
      igual(corpo.handled, true, "citação válida não muda o atendimento");
      igual(corpo.matched_article_id, ARTIGO_UUID, "id do artigo citado");
      igual(corpo.matched_article_version, VERSAO, "versão = updated_at do artigo");
      igual(corpo.matched_article, "Prazo de entrega", "título do banco, não o texto livre do modelo");
      igual(corpo.citation_invalid, false, "citação válida");
      afirma(vivo.prompts[0].includes(`[KB:${ARTIGO_UUID} v:${VERSAO}]`), "o prompt identifica o artigo por id e versão");
    },
  );
});

Deno.test("IA-087: id que não foi injetado vira null e citation_invalid, sem calar o bot", async () => {
  await comCenario(
    {
      fluxos: [flow("flow-a", CONEXAO_A)],
      mensagens: [],
      kbHits: [ARTIGO_COM_ID],
      artigos: [{ id: ARTIGO_UUID, updated_at: VERSAO }],
      saidaModelo: saidaCitando("00000000-0000-4000-8000-000000000000"),
    },
    async () => {
      const { corpo } = await chamarChatbot(CONEXAO_A);
      igual(corpo.handled, true, "citação inválida é registrada, não derruba a resposta");
      igual(corpo.matched_article_id, null, "id inventado não é devolvido");
      igual(corpo.matched_article, null, "sem citação válida não há título");
      igual(corpo.citation_invalid, true, "citação inválida é sinalizada");
    },
  );
});

Deno.test("IA-087: citação de tipo errado não vira invalid_output", async () => {
  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [], kbHits: [ARTIGO_COM_ID], saidaModelo: saidaCitando(42) },
    async () => {
      const { corpo } = await chamarChatbot(CONEXAO_A);
      igual(corpo.handled, true, "o contrato tolera o campo; a validação é depois");
      igual(corpo.citation_invalid, true, "número no lugar do id é citação inválida");
    },
  );
});

Deno.test("IA-087: string vazia ou 'null' no lugar de null não é citação inválida", async () => {
  for (const raw of ["", "null"]) {
    await comCenario(
      { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [], kbHits: [ARTIGO_COM_ID], saidaModelo: saidaCitando(raw) },
      async () => {
        const { corpo } = await chamarChatbot(CONEXAO_A);
        igual(corpo.citation_invalid, false, `ausência escrita como ${JSON.stringify(raw)} não gera alarme`);
        igual(corpo.matched_article_id, null, "sem citação");
      },
    );
  }
});

Deno.test("IA-087: artigo sem updated_at entra como 'sem-versao' e sem citação não há flag", async () => {
  await comCenario(
    { fluxos: [flow("flow-a", CONEXAO_A)], mensagens: [], kbHits: [ARTIGO_COM_ID] },
    async (vivo) => {
      const { corpo } = await chamarChatbot(CONEXAO_A);
      igual(corpo.citation_invalid, false, "modelo que não cita não é citação inválida");
      igual(corpo.matched_article_id, null, "sem citação");
      afirma(vivo.prompts[0].includes(`[KB:${ARTIGO_UUID} v:sem-versao]`), "versão ausente não vira a string 'null'");
    },
  );
});
