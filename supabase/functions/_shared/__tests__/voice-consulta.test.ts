import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  CONSULTA_FONTES,
  consultaExigeTermo,
  consultarCopiloto,
  ehConsultaFonte,
  frasearConsulta,
} from "../voice-consulta.ts";

// ─── Vocabulário das fontes ──────────────────────────────────

Deno.test("só as leituras sem contexto de tela entram no vocabulário", () => {
  assertEquals([...CONSULTA_FONTES], [
    'get_queue_status',
    'list_agents',
    'get_dashboard_metrics',
    'search_contacts',
    'search_tasks',
    'search_catalog_products',
  ]);
});

Deno.test("as acoes que dependem da conversa ou escrevem ficam de fora", () => {
  // Estas 4 precisam do contactId da tela aberta (ou gravam): quem chama é o
  // front, nunca o voice-agent, que não tem conversa nenhuma em mãos.
  for (const fora of [
    'get_conversation_summary',
    'search_files_in_conversation',
    'assign_conversation',
    'create_note',
  ]) {
    assertEquals(ehConsultaFonte(fora), false, `${fora} não pode ser consultável pelo voice-agent`);
  }
});

Deno.test("ehConsultaFonte recusa lixo e aceita fonte válida", () => {
  assertEquals(ehConsultaFonte('list_agents'), true);
  assertEquals(ehConsultaFonte('drop_table'), false);
  assertEquals(ehConsultaFonte(null), false);
  assertEquals(ehConsultaFonte(42), false);
});

Deno.test("só as buscas exigem termo", () => {
  assertEquals(consultaExigeTermo('search_contacts'), true);
  assertEquals(consultaExigeTermo('search_tasks'), true);
  assertEquals(consultaExigeTermo('search_catalog_products'), true);
  assertEquals(consultaExigeTermo('get_queue_status'), false);
  assertEquals(consultaExigeTermo('list_agents'), false);
  assertEquals(consultaExigeTermo('get_dashboard_metrics'), false);
});

// ─── Frase falada ────────────────────────────────────────────

Deno.test("fila: conta só as ativas e cita até 3 nomes", () => {
  const frase = frasearConsulta('get_queue_status', [
    { id: '1', name: 'Suporte', is_active: true },
    { id: '2', name: 'Vendas', is_active: null },
    { id: '3', name: 'Financeiro', is_active: true },
    { id: '4', name: 'Cobrança', is_active: true },
    { id: '5', name: 'Antiga', is_active: false },
  ]);
  assertEquals(frase, '4 filas ativas: Suporte, Vendas e Financeiro.');
});

Deno.test("fila vazia nao vira numero inventado", () => {
  assertEquals(
    frasearConsulta('get_queue_status', []),
    'Nenhuma fila de atendimento ativa no momento.',
  );
});

Deno.test("fila com uma so usa singular", () => {
  assertEquals(
    frasearConsulta('get_queue_status', [{ name: 'Suporte', is_active: true }]),
    '1 fila ativa: Suporte.',
  );
});

Deno.test("agentes: singular e plural corretos", () => {
  assertEquals(
    frasearConsulta('list_agents', [{ name: 'Ana' }]),
    '1 agente disponível: Ana.',
  );
  assertEquals(
    frasearConsulta('list_agents', [{ name: 'Ana' }, { name: 'Bruno' }]),
    '2 agentes disponíveis: Ana e Bruno.',
  );
  assertEquals(frasearConsulta('list_agents', []), 'Nenhum agente ativo no momento.');
});

Deno.test("metricas do painel viram uma frase com os tres numeros", () => {
  assertEquals(
    frasearConsulta('get_dashboard_metrics', {
      totalContacts: 3929,
      openConversations: 1,
      negativeAlerts: 0,
    }),
    '3929 contatos, 1 conversa aberta e 0 alertas de sentimento negativo.',
  );
});

Deno.test("metricas ausentes contam como zero, nao como null falado", () => {
  assertEquals(
    frasearConsulta('get_dashboard_metrics', {}),
    '0 contatos, 0 conversas abertas e 0 alertas de sentimento negativo.',
  );
});

Deno.test("metrica em formato inesperado devolve null (mantem a fala do modelo)", () => {
  assertEquals(frasearConsulta('get_dashboard_metrics', []), null);
  assertEquals(frasearConsulta('get_dashboard_metrics', 'erro'), null);
});

Deno.test("busca de contato fala o que achou", () => {
  assertEquals(
    frasearConsulta('search_contacts', [{ name: 'Maria Silva' }, { name: 'Mário Souza' }]),
    '2 contatos encontrados: Maria Silva e Mário Souza.',
  );
  assertEquals(
    frasearConsulta('search_contacts', []),
    'Nenhum contato encontrado com esse termo.',
  );
});

Deno.test("busca de tarefa usa o titulo, nao o nome", () => {
  assertEquals(
    frasearConsulta('search_tasks', [{ title: 'Ligar para o cliente', status: 'todo' }]),
    '1 tarefa encontrada: Ligar para o cliente.',
  );
  assertEquals(frasearConsulta('search_tasks', []), 'Nenhuma tarefa encontrada com esse termo.');
});

Deno.test("catalogo usa o total do catalogo, nao o tamanho da pagina", () => {
  assertEquals(
    frasearConsulta('search_catalog_products', {
      products: [{ name: 'Caneca' }, { name: 'Caneta' }],
      total: 37,
    }),
    '37 produtos encontrados: Caneca e Caneta.',
  );
});

Deno.test("catalogo fora do ar NAO afirma estoque vazio", () => {
  // `failed: true` é o catálogo indisponível. Dizer "nenhum produto" aqui seria
  // mentir sobre o estoque — devolve null e o modelo mantém a própria resposta.
  assertEquals(
    frasearConsulta('search_catalog_products', { products: [], total: 0, failed: true }),
    null,
  );
});

Deno.test("linha sem nome nao vira frase com nome vazio", () => {
  assertEquals(
    frasearConsulta('list_agents', [{ name: '  ' }, { name: null }, { name: 'Ana' }]),
    '3 agentes disponíveis: Ana.',
  );
});

// ─── Chamada ao motor ────────────────────────────────────────

function respostaOk(corpo: unknown): typeof fetch {
  return (() => Promise.resolve(new Response(JSON.stringify(corpo), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  }))) as unknown as typeof fetch;
}

const OPCOES = {
  supabaseUrl: 'https://exemplo.supabase.co',
  apikey: 'anon-de-teste',
  authHeader: 'Bearer jwt-do-chamador',
};

Deno.test("consultarCopiloto chama a edge certa repassando o JWT do chamador", async () => {
  const chamadas: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = ((url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    return Promise.resolve(new Response(JSON.stringify({ result: [{ name: 'Ana' }] }), { status: 200 }));
  }) as unknown as typeof fetch;

  const desfecho = await consultarCopiloto('list_agents', {}, { ...OPCOES, fetchImpl });

  assertEquals(desfecho, { ok: true, resultado: [{ name: 'Ana' }] });
  assertEquals(chamadas.length, 1);
  assertEquals(chamadas[0].url, 'https://exemplo.supabase.co/functions/v1/voice-copilot-action');
  const headers = chamadas[0].init.headers as Record<string, string>;
  // O JWT do chamador, não a service key: a authz continua sendo a dele.
  assertEquals(headers.Authorization, 'Bearer jwt-do-chamador');
  assertEquals(headers.apikey, 'anon-de-teste');
  assertEquals(chamadas[0].init.body, JSON.stringify({ action: 'list_agents', params: {} }));
});

Deno.test("consultarCopiloto repassa o termo de busca", async () => {
  let corpoEnviado = '';
  const fetchImpl = ((_url: string, init: RequestInit) => {
    corpoEnviado = String(init.body);
    return Promise.resolve(new Response(JSON.stringify({ result: [] }), { status: 200 }));
  }) as unknown as typeof fetch;

  await consultarCopiloto('search_contacts', { query: 'maria' }, { ...OPCOES, fetchImpl });

  assertEquals(corpoEnviado, JSON.stringify({ action: 'search_contacts', params: { query: 'maria' } }));
});

Deno.test("erro HTTP volta como desfecho, nao como excecao", async () => {
  const fetchImpl = (() => Promise.resolve(new Response('nao', { status: 403 }))) as unknown as typeof fetch;
  assertEquals(
    await consultarCopiloto('list_agents', {}, { ...OPCOES, fetchImpl }),
    { ok: false, motivo: 'http_403' },
  );
});

Deno.test("envelope sem `result` nao vira resultado undefined silencioso", async () => {
  assertEquals(
    await consultarCopiloto('list_agents', {}, { ...OPCOES, fetchImpl: respostaOk({ data: [] }) }),
    { ok: false, motivo: 'envelope_invalido' },
  );
});

Deno.test("falha de rede nao derruba a voz", async () => {
  const fetchImpl = (() => Promise.reject(new Error('conexao perdida'))) as unknown as typeof fetch;
  assertEquals(
    await consultarCopiloto('list_agents', {}, { ...OPCOES, fetchImpl }),
    { ok: false, motivo: 'rede' },
  );
});

Deno.test("timeout aborta a consulta e nao trava o pedido de voz", async () => {
  const fetchImpl = ((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => {
      const erro = new Error('abortado');
      erro.name = 'AbortError';
      reject(erro);
    });
  })) as unknown as typeof fetch;

  assertEquals(
    await consultarCopiloto('list_agents', {}, { ...OPCOES, fetchImpl, timeoutMs: 10 }),
    { ok: false, motivo: 'timeout' },
  );
});
