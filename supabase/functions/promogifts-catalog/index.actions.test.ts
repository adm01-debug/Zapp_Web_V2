/**
 * CT-77 — contratos executáveis das 6 ações da edge `promogifts-catalog`
 * (list_products, get_product, list_categories, list_suppliers, catalog_stats,
 * bootstrap) + rate limit.
 *
 * O extClient é criado com `Deno.env.get(PROMOGIFTS_SUPABASE_*)` dentro do
 * handler; para exercitar as ações sem banco real o handler expõe o seam
 * opcional `CatalogHandlerDeps` (index.ts) e o client falso é injetado por ele
 * — produção segue criando os clients como antes (deps undefined).
 *
 * Sem imports de `std/assert`: o lock do CI é `--frozen`, então as asserções
 * são locais (mesmo padrão de index.test.ts / crm-integration/index.test.ts).
 */
import {
  promogiftsCatalogHandler,
  RATE_LIMIT,
  ACTION_RATE_LIMITS,
  aplicarContagemCanonicaDeNovidades,
  type CatalogHandlerDeps,
} from './index.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function assertEquals(actual: unknown, expected: unknown, message?: string): void {
  if (actual !== expected) {
    throw new Error(
      `${message ?? 'assertEquals falhou'}: esperado ${JSON.stringify(expected)}, obtido ${JSON.stringify(actual)}`,
    );
  }
}

function assertExists<T>(value: T | null | undefined, message?: string): asserts value is T {
  if (value === null || value === undefined) throw new Error(message ?? 'valor não existe');
}

type ExtClient = NonNullable<CatalogHandlerDeps['extClient']>;
type LocalClient = NonNullable<CatalogHandlerDeps['localClient']>;

interface CatalogResult {
  data: unknown;
  error: { message: string; code?: string } | null;
  count?: number | null;
}

interface RecordedCall {
  table: string;
  methods: string[];
  args: unknown[][];
}

/**
 * Builder encadeável mínimo do PostgREST: cada método filtra/organiza e volta
 * no próprio builder; `await` (via `then`) ou `maybeSingle()` resolvem no
 * próximo resultado enfileirado para a tabela, na ordem das chamadas.
 */
class MockQueryBuilder {
  private readonly methods: string[] = [];
  private readonly args: unknown[][] = [];

  constructor(
    private readonly table: string,
    private readonly queue: CatalogResult[],
    private readonly log: RecordedCall[],
  ) {}

  private chain(name: string, callArgs: unknown[]): this {
    this.methods.push(name);
    this.args.push(callArgs);
    return this;
  }

  select(...a: unknown[]): this { return this.chain('select', a); }
  eq(...a: unknown[]): this { return this.chain('eq', a); }
  in(...a: unknown[]): this { return this.chain('in', a); }
  is(...a: unknown[]): this { return this.chain('is', a); }
  like(...a: unknown[]): this { return this.chain('like', a); }
  gte(...a: unknown[]): this { return this.chain('gte', a); }
  gt(...a: unknown[]): this { return this.chain('gt', a); }
  lte(...a: unknown[]): this { return this.chain('lte', a); }
  not(...a: unknown[]): this { return this.chain('not', a); }
  or(...a: unknown[]): this { return this.chain('or', a); }
  textSearch(...a: unknown[]): this { return this.chain('textSearch', a); }
  order(...a: unknown[]): this { return this.chain('order', a); }
  range(...a: unknown[]): this { return this.chain('range', a); }

  maybeSingle(): Promise<CatalogResult> {
    return this.settle('maybeSingle');
  }

  then<TResult1 = CatalogResult, TResult2 = never>(
    onfulfilled?: ((value: CatalogResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.settle().then(onfulfilled, onrejected);
  }

  private settle(extra?: string): Promise<CatalogResult> {
    if (extra) this.methods.push(extra);
    this.log.push({ table: this.table, methods: [...this.methods], args: [...this.args] });
    return Promise.resolve(this.queue.shift() ?? { data: null, error: null, count: 0 });
  }
}

/** Client externo falso: resulta cada tabela/RPC pela fila configurada e
 * registra a cadeia de chamadas para as asserções de filtro. */
class MockCatalogClient {
  readonly calls: RecordedCall[] = [];
  private readonly tables: Record<string, CatalogResult[]>;
  private readonly rpcs: Record<string, CatalogResult[]>;

  constructor(tables: Record<string, CatalogResult[]> = {}, rpcs: Record<string, CatalogResult[]> = {}) {
    this.tables = tables;
    this.rpcs = rpcs;
  }

  from(table: string): MockQueryBuilder {
    const queue = this.tables[table] ?? (this.tables[table] = []);
    return new MockQueryBuilder(table, queue, this.calls);
  }

  rpc(fn: string): Promise<CatalogResult> {
    this.calls.push({ table: `rpc:${fn}`, methods: ['rpc'], args: [[]] });
    const queue = this.rpcs[fn] ?? (this.rpcs[fn] = []);
    return Promise.resolve(queue.shift() ?? { data: null, error: null });
  }
}

/**
 * Client local falso — JWT (auth.getUser) + o contador compartilhado do CT-19.
 *
 * O contador aqui e um Map por instancia de fake, com a MESMA semantica da funcao
 * `public.catalog_rate_limit_hit` (janela fixa por `(usuario, acao)`, cota por acao).
 * Isso e o que prova que a edge passou a delegar o limite ao store compartilhado: os
 * testes de aceite do CT-19 (60 passam / 61a devolve 429, cotas por acao independentes)
 * atravessam este fake sem tocar no `index.ts` do rate limit.
 */
function localClient(userId: string | null): LocalClient {
  const contadores = new Map<string, { count: number; resetAt: number }>();
  return {
    auth: {
      getUser: async () => (userId
        ? { data: { user: { id: userId } }, error: null }
        : { data: { user: null }, error: { message: 'invalid token' } }),
    },
    rpc: (fn: string, args: Record<string, number | string>) => {
      if (fn !== 'catalog_rate_limit_hit') {
        return Promise.resolve({ data: null, error: { message: `rpc inesperada no fake local: ${fn}` } });
      }
      const chave = `${args.p_user}:${args.p_action}`;
      const limite = Number(args.p_limit);
      const agora = Date.now();
      const atual = contadores.get(chave);
      if (!atual || agora > atual.resetAt) {
        contadores.set(chave, { count: 1, resetAt: agora + Number(args.p_window_ms) });
        return Promise.resolve({ data: true, error: null });
      }
      atual.count++;
      return Promise.resolve({ data: atual.count <= limite, error: null });
    },
  } as unknown as LocalClient;
}

function deps(ext: MockCatalogClient, userId = 'user-ct77'): CatalogHandlerDeps {
  return { localClient: localClient(userId), extClient: ext as unknown as ExtClient };
}

function catalogRequest(body: unknown, token: string | null = 'Bearer test-token'): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) headers.Authorization = token;
  return new Request('https://edge.invalid/promogifts-catalog', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

async function invoke(
  body: unknown,
  deps: CatalogHandlerDeps,
  token: string | null = 'Bearer test-token',
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await promogiftsCatalogHandler(catalogRequest(body, token), deps);
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

function argOf(call: RecordedCall, method: string, index: number): unknown {
  const i = call.methods.indexOf(method);
  assert(i >= 0, `método ${method} não foi chamado em ${call.table}`);
  return call.args[i][index];
}

/** Colunas passadas a `.eq(coluna, valor)` — o método pode repetir na cadeia. */
function eqColumns(call: RecordedCall): unknown[] {
  return call.methods
    .map((method, i) => (method === 'eq' ? call.args[i][0] : null))
    .filter((column) => column !== null);
}

const PRODUCT_ID = '11111111-1111-1111-1111-111111111111';

// ─── Autenticação / configuração ────────────────────────────────

Deno.test('CT-77 sem Authorization devolve 401 e nem toca no client externo', async () => {
  const ext = new MockCatalogClient();
  const response = await promogiftsCatalogHandler(
    catalogRequest({ action: 'catalog_stats' }, null),
    deps(ext),
  );
  assertEquals(response.status, 401);
  assertEquals(ext.calls.length, 0);
});

Deno.test('CT-77 ação desconhecida devolve 422 no envelope único', async () => {
  const ext = new MockCatalogClient();
  const { status, body } = await invoke({ action: 'nao_existe' }, deps(ext));
  assertEquals(status, 422);
  assertEquals((body.error as { code?: string }).code, 'VALIDATION_ERROR');
});

Deno.test('CT-77 sem secrets do catálogo (e sem client injetado) devolve 503 CATALOG_NOT_CONFIGURED', async () => {
  Deno.env.delete('PROMOGIFTS_SUPABASE_URL');
  Deno.env.delete('PROMOGIFTS_SUPABASE_SERVICE_ROLE_KEY');
  const { status, body } = await invoke({ action: 'catalog_stats' }, { localClient: localClient('u') });
  assertEquals(status, 503);
  assertEquals(body.code, 'CATALOG_NOT_CONFIGURED');
});

// ─── list_products ──────────────────────────────────────────────

Deno.test('CT-77 list_products devolve data + meta.total e aplica busca sem acento e OR de cores', async () => {
  const ext = new MockCatalogClient({
    products: [{ data: [{ id: 'p1', name: 'Caneca' }], error: null, count: 1 }],
  });
  const { status, body } = await invoke({
    action: 'list_products',
    params: { search: 'açucareiro', color: ['azul', 'verde'], limit: 10, offset: 0 },
  }, deps(ext));

  assertEquals(status, 200);
  assertEquals((body.data as unknown[]).length, 1);
  assertEquals((body.meta as { total: number }).total, 1);

  const productsCall = ext.calls.find((c) => c.table === 'products');
  assertExists(productsCall, 'a ação precisa consultar a tabela products');
  assert(productsCall.methods.includes('range'), 'a consulta paginada precisa de range');
  assert(productsCall.methods.includes('or'), 'o filtro color precisa virar um OR-expr');

  assertEquals(argOf(productsCall, 'textSearch', 0), 'search_vector');
  assertEquals(argOf(productsCall, 'textSearch', 1), 'acucareiro', 'unaccent aplicado ao termo (bate com o vetor)');

  const orExpr = argOf(productsCall, 'or', 0);
  assert(typeof orExpr === 'string' && orExpr.includes('colors.cs.["azul"]'), `OR-expr de cor inesperado: ${String(orExpr)}`);
  assert(orExpr.includes('colors.cs.[{"nome":"verde"}]'), 'cada cor precisa das duas formas (string e {nome})');
});

Deno.test('CT-77 list_products PGRST103 vira página vazia com o total real (não 503)', async () => {
  const ext = new MockCatalogClient({
    products: [
      { data: null, error: { message: 'Requested range not satisfiable', code: 'PGRST103' }, count: null },
      { data: null, error: null, count: 7 },
    ],
  });
  const { status, body } = await invoke({
    action: 'list_products',
    params: { limit: 10, offset: 100 },
  }, deps(ext));

  assertEquals(status, 200);
  assertEquals((body.data as unknown[]).length, 0);
  assertEquals((body.meta as { total: number }).total, 7);
});

Deno.test('CT-77 list_products erro do banco externo vira 503 CATALOG_UPSTREAM_ERROR', async () => {
  const ext = new MockCatalogClient({
    products: [{ data: null, error: { message: 'externo fora do ar' }, count: null }],
  });
  const { status, body } = await invoke({ action: 'list_products' }, deps(ext));
  assertEquals(status, 503);
  assertEquals(body.code, 'CATALOG_UPSTREAM_ERROR');
});

Deno.test('CT-77 list_products credencial inválida (42501) vira 503 CATALOG_CREDENTIALS_INVALID', async () => {
  const ext = new MockCatalogClient({
    products: [{ data: null, error: { message: 'permission denied', code: '42501' }, count: null }],
  });
  const { status, body } = await invoke({ action: 'list_products' }, deps(ext));
  assertEquals(status, 503);
  assertEquals(body.code, 'CATALOG_CREDENTIALS_INVALID');
});

Deno.test('CT-77 list_products parâmetro inválido (limit fora do range) devolve 422', async () => {
  const ext = new MockCatalogClient();
  const { status, body } = await invoke({ action: 'list_products', params: { limit: 0 } }, deps(ext));
  assertEquals(status, 422);
  assertEquals((body.error as { code?: string }).code, 'VALIDATION_ERROR');
});

// ─── get_product ────────────────────────────────────────────────

Deno.test('CT-77 get_product devolve o produto com as variants ativas', async () => {
  const ext = new MockCatalogClient({
    products: [{ data: { id: PRODUCT_ID, name: 'Caneca' }, error: null }],
    product_variants: [{ data: [{ id: 'v1', color_name: 'Azul' }], error: null }],
  });
  const { status, body } = await invoke({ action: 'get_product', params: { product_id: PRODUCT_ID } }, deps(ext));

  assertEquals(status, 200);
  const data = body.data as { id: string; variants: unknown[] };
  assertEquals(data.id, PRODUCT_ID);
  assertEquals(data.variants.length, 1);

  const variantsCall = ext.calls.find((c) => c.table === 'product_variants');
  assertExists(variantsCall);
  assert(eqColumns(variantsCall).includes('product_id'), 'filtra a variant pelo produto');
  assert(eqColumns(variantsCall).includes('is_active'), 'só variants ativas');
});

Deno.test('CT-77 get_product inexistente devolve 404 Product not found', async () => {
  const ext = new MockCatalogClient({ products: [{ data: null, error: null }] });
  const { status, body } = await invoke({ action: 'get_product', params: { product_id: PRODUCT_ID } }, deps(ext));
  assertEquals(status, 404);
  assertEquals(body.error, 'Product not found');
});

Deno.test('CT-77 get_product id fora do formato UUID devolve 422 antes de consultar', async () => {
  const ext = new MockCatalogClient();
  const { status, body } = await invoke({ action: 'get_product', params: { product_id: 'nao-uuid' } }, deps(ext));
  assertEquals(status, 422);
  assertEquals((body.error as { code?: string }).code, 'VALIDATION_ERROR');
  assertEquals(ext.calls.length, 0);
});

// ─── list_categories / list_suppliers ───────────────────────────

Deno.test('CT-77 list_categories devolve categorias ativas e não deletadas', async () => {
  const ext = new MockCatalogClient({
    categories: [{ data: [{ id: 'c1', name: 'Casa' }], error: null }],
  });
  const { status, body } = await invoke({ action: 'list_categories' }, deps(ext));

  assertEquals(status, 200);
  assertEquals((body.data as unknown[]).length, 1);

  const call = ext.calls.find((c) => c.table === 'categories');
  assertExists(call);
  assertEquals(argOf(call, 'eq', 0), 'is_active');
  assertEquals(argOf(call, 'is', 0), 'deleted_at');
});

Deno.test('CT-77 list_suppliers devolve fornecedores ativos', async () => {
  const ext = new MockCatalogClient({
    suppliers: [{ data: [{ id: 's1', name: 'ACME' }], error: null }],
  });
  const { status, body } = await invoke({ action: 'list_suppliers' }, deps(ext));

  assertEquals(status, 200);
  assertEquals((body.data as unknown[]).length, 1);

  const call = ext.calls.find((c) => c.table === 'suppliers');
  assertExists(call);
  assertEquals(argOf(call, 'eq', 0), 'active');
});

// ─── contagem canônica de novidades (regra do Promo Gifts V4) ───
//
// O card "Novidades" usa `stats.new_30d`; o RPC do banco de produtos conta
// esse número somando a janela de 30 dias sobre created_at ao flag, regra que
// o V4 aposentou. A contagem canônica (abaixo) é testada direto porque o
// resultado do RPC fica em cache de isolate por 60s — exercitá-la pelo handler
// tornaria o teste dependente da ordem dos testes.

const NOVIDADE_NOW = '2026-11-25T12:00:00.000Z';

Deno.test('novidade canônica: a contagem substitui o new_30d do RPC e preserva os outros campos', async () => {
  const ext = new MockCatalogClient({ products: [{ data: null, error: null, count: 222 }] });
  const stats = await aplicarContagemCanonicaDeNovidades(
    ext as unknown as ExtClient,
    { total: 7964, in_stock: 6267, new_30d: 236 },
    NOVIDADE_NOW,
  );

  const s = stats as { total: number; in_stock: number; new_30d: number };
  assertEquals(s.new_30d, 222, 'o número do card tem de vir do predicado canônico, não do RPC');
  assertEquals(s.total, 7964, 'os demais campos do RPC têm de passar intactos');
  assertEquals(s.in_stock, 6267, 'os demais campos do RPC têm de passar intactos');
});

Deno.test('novidade canônica: a contagem usa o MESMO predicado da grade (only_active + is_new + expiração futura)', async () => {
  const ext = new MockCatalogClient({ products: [{ data: null, error: null, count: 222 }] });
  await aplicarContagemCanonicaDeNovidades(ext as unknown as ExtClient, { new_30d: 236 }, NOVIDADE_NOW);

  const call = ext.calls.find((c) => c.table === 'products');
  assertExists(call, 'esperava uma consulta em products');
  assertEquals(call.methods.includes('select'), true, 'esperava select()');
  const pares = call.methods
    .map((m, idx) => ({ m, a: call.args[idx] }))
    .filter((x) => x.m === 'eq' || x.m === 'gt')
    .map((x) => `${x.m}(${String(x.a[0])})`);
  assertEquals(
    JSON.stringify(pares),
    JSON.stringify(['eq(is_active)', 'eq(is_new)', 'gt(novelty_expires_at)']),
    'o predicado tem de ser is_active + is_new + novelty_expires_at > agora',
  );
  const gt = call.args[call.methods.indexOf('gt')];
  assertEquals(gt[1], NOVIDADE_NOW, 'a fronteira tem de ser o instante injetado');
  const opcoes = call.args[call.methods.indexOf('select')][1] as { count?: string; head?: boolean };
  assertEquals(opcoes.count, 'exact', 'esperava count exact');
  assertEquals(opcoes.head, true, 'esperava head: true (contagem sem trafegar linhas)');
});

Deno.test('novidade canônica: falha na contagem mantém o número do RPC (o card não zera por erro)', async () => {
  const ext = new MockCatalogClient({ products: [{ data: null, error: { message: 'sem permissao' }, count: null }] });
  const stats = await aplicarContagemCanonicaDeNovidades(
    ext as unknown as ExtClient,
    { total: 7964, new_30d: 236 },
    NOVIDADE_NOW,
  );
  assertEquals((stats as { new_30d: number }).new_30d, 236, 'erro na contagem não pode zerar o card');
});


// ─── catalog_stats / bootstrap ──────────────────────────────────

Deno.test('CT-77 catalog_stats chama a RPC e o segundo acesso usa o cache do isolate', async () => {
  const ext = new MockCatalogClient({}, { zapp_catalog_stats: [{ data: { products: 42 }, error: null }] });
  const d = deps(ext);

  const first = await invoke({ action: 'catalog_stats' }, d);
  assertEquals(first.status, 200);
  assertExists(first.body.data);

  const second = await invoke({ action: 'catalog_stats' }, d);
  assertEquals(second.status, 200);
  assertEquals((second.body.meta as { cached: boolean }).cached, true);

  // O cache nunca pode ter batido na RPC mais de uma vez (a primeira chamada
  // pode já vir cacheada por outro teste; o invariante é "no máximo 1").
  const rpcCalls = ext.calls.filter((c) => c.table === 'rpc:zapp_catalog_stats');
  assert(rpcCalls.length <= 1, `RPC chamada ${rpcCalls.length}x — cache não funcionou`);
});

Deno.test('CT-77 bootstrap devolve categorias + fornecedores + stats numa chamada só', async () => {
  const ext = new MockCatalogClient({
    categories: [{ data: [{ id: 'c1' }], error: null }],
    suppliers: [{ data: [{ id: 's1' }], error: null }],
  }, { zapp_catalog_stats: [{ data: { products: 1 }, error: null }] });

  const { status, body } = await invoke({ action: 'bootstrap' }, deps(ext));
  assertEquals(status, 200);

  const data = body.data as { categories: unknown[]; suppliers: unknown[]; stats: unknown };
  assertEquals(data.categories.length, 1);
  assertEquals(data.suppliers.length, 1);
  assertExists(data.stats, 'bootstrap sempre devolve stats (da RPC ou do cache)');
});

// ─── rate limit ─────────────────────────────────────────────────

Deno.test('CT-77 rate limit: as RATE_LIMIT primeiras requisições do mesmo usuário passam e a seguinte devolve 429', async () => {
  const userId = `ct77-ratelimit-${crypto.randomUUID()}`;
  const ext = new MockCatalogClient();

  // CT-19: o contador agora e ESTADO COMPARTILHADO, entao o fake tem que ser a MESMA
  // instancia ao longo da rajada — e assim que o banco se comporta (uma linha por
  // usuario+acao). Criar um `deps` novo por chamada zeraria o contador a cada volta e a
  // rajada nunca chegaria ao teto, que era o que este teste fazia antes.
  const mesmoCliente = deps(ext, userId);

  for (let i = 0; i < RATE_LIMIT; i++) {
    const { status } = await invoke({ action: 'catalog_stats' }, mesmoCliente);
    assertEquals(status, 200, `requisição ${i + 1}/${RATE_LIMIT} deveria passar`);
  }

  const { status, body } = await invoke({ action: 'catalog_stats' }, mesmoCliente);
  assertEquals(status, 429);
  assertEquals(body.error, 'Too many requests. Try again in 1 minute.');
});

Deno.test('CT-19 falha aberta: contador compartilhado com erro nao derruba o catalogo (200) e vai para o log', async () => {
  // Decisao explicita do CT-19: o limite e protecao, nao caminho critico. Se a funcao
  // catalog_rate_limit_hit estiver indisponivel (erro do PostgREST, funcao ausente),
  // a edge NAO pode derrubar o catalogo nem inventar um 429 -- ela deixa passar e
  // registra o erro para nao falhar em silencio.
  const userId = `ct19-failopen-${crypto.randomUUID()}`;
  const ext = new MockCatalogClient();
  const d = deps(ext, userId);
  (d.localClient as unknown as { rpc: () => Promise<unknown> }).rpc = () =>
    Promise.resolve({ data: null, error: { message: 'contador fora do ar' } });

  const originalError = console.error;
  const linhas: string[] = [];
  console.error = (...args: unknown[]) => { linhas.push(args.map(String).join(' ')); };
  let status = 0;
  try {
    ({ status } = await invoke({ action: 'catalog_stats' }, d));
  } finally {
    console.error = originalError;
  }

  assertEquals(status, 200, 'falha do contador nao pode virar 429 nem 500');
  assert(
    linhas.some((linha) => linha.includes('Rate limit store unavailable')),
    `o erro do contador deveria aparecer no log; veio: ${JSON.stringify(linhas)}`,
  );
});

Deno.test('CT-19 limites por ação: list_products 120/min e as demais no teto global de 60/min', () => {
  // Trava a tabela do E26.3: o CT-19 é POR AÇÃO, não só um 60→120 global.
  assertEquals(ACTION_RATE_LIMITS.list_products, 120);
  assertEquals(RATE_LIMIT, 60, 'o teto global (fallback de corpo inválido) continua 60');
  const demais = ['get_product', 'list_categories', 'list_suppliers', 'catalog_stats', 'bootstrap'] as const;
  for (const acao of demais) {
    assertEquals(ACTION_RATE_LIMITS[acao], RATE_LIMIT, `${acao} deve ficar no teto global de 60/min`);
  }
  assertEquals(demais.length + 1, 6, 'as 6 ações do schema precisam ter cota declarada');
});

// ─── CT-19: rate limit por ação ─────────────────────────────────

/** Request cru (corpo não-JSON), para exercitar o caminho de JSON malformado. */
function rawRequest(body: string, token: string | null = 'Bearer test-token'): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) headers.Authorization = token;
  return new Request('https://edge.invalid/promogifts-catalog', { method: 'POST', headers, body });
}

async function invokeRaw(
  body: string,
  deps: CatalogHandlerDeps,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await promogiftsCatalogHandler(rawRequest(body), deps);
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

function novoUsuario(prefixo: string): string {
  return `${prefixo}-${crypto.randomUUID()}`;
}

Deno.test('CT-19 list_products: 100 chamadas em 1 min passam (cota da ação = 120) e a 121ª devolve 429', async () => {
  const ext = new MockCatalogClient();
  const d = deps(ext, novoUsuario('ct19-list'));
  const body = { action: 'list_products', params: { limit: 1, offset: 0 } };

  // 100 chamadas é o aceite do plano: se o limite voltar a ser checado ANTES do
  // parse (isto é, sem saber a ação) a cota cai para o teto global de 60 e a
  // 61ª já devolveria 429 — este laço falha e prova a mutação.
  for (let i = 0; i < 100; i++) {
    const { status } = await invoke(body, d);
    assertEquals(status, 200, `requisição ${i + 1}/100 deveria passar (cota da ação = ${ACTION_RATE_LIMITS.list_products})`);
  }

  for (let i = 100; i < ACTION_RATE_LIMITS.list_products; i++) {
    const { status } = await invoke(body, d);
    assertEquals(status, 200, `requisição ${i + 1}/${ACTION_RATE_LIMITS.list_products} ainda deveria passar`);
  }

  const { status, body: erro } = await invoke(body, d);
  assertEquals(status, 429, `a requisição ${ACTION_RATE_LIMITS.list_products + 1} deveria estourar a cota de list_products`);
  assertEquals(erro.error, 'Too many requests. Try again in 1 minute.');
});

Deno.test('CT-19 bootstrap: as 60 primeiras passam e a 61ª devolve 429 (aceite do plano)', async () => {
  const ext = new MockCatalogClient({}, { zapp_catalog_stats: [] });
  const d = deps(ext, novoUsuario('ct19-bootstrap'));

  for (let i = 0; i < RATE_LIMIT; i++) {
    const { status } = await invoke({ action: 'bootstrap' }, d);
    assertEquals(status, 200, `bootstrap ${i + 1}/${RATE_LIMIT} deveria passar`);
  }

  const { status, body } = await invoke({ action: 'bootstrap' }, d);
  assertEquals(status, 429);
  assertEquals(body.error, 'Too many requests. Try again in 1 minute.');
});

Deno.test('CT-19 cotas por ação são independentes: estourar bootstrap não bloqueia list_products', async () => {
  const ext = new MockCatalogClient({}, { zapp_catalog_stats: [] });
  const d = deps(ext, novoUsuario('ct19-isolado'));

  for (let i = 0; i < RATE_LIMIT; i++) await invoke({ action: 'bootstrap' }, d);
  const bloqueado = await invoke({ action: 'bootstrap' }, d);
  assertEquals(bloqueado.status, 429, 'bootstrap estourou a própria cota');

  const list = await invoke({ action: 'list_products', params: { limit: 1 } }, d);
  assertEquals(list.status, 200, 'a cota de list_products não pode ser consumida pelo balde de bootstrap');
});

Deno.test('CT-19 fail-closed: corpo com ação inexistente consome o teto global e a 61ª vira 429', async () => {
  const ext = new MockCatalogClient();
  const d = deps(ext, novoUsuario('ct19-corpo-invalido'));

  for (let i = 0; i < RATE_LIMIT; i++) {
    const { status, body } = await invoke({ action: 'nao_existe' }, d);
    assertEquals(status, 422, `corpo inválido ${i + 1}/${RATE_LIMIT} deveria devolver 422`);
    assertEquals((body.error as { code?: string }).code, 'VALIDATION_ERROR');
  }

  const { status } = await invoke({ action: 'nao_existe' }, d);
  assertEquals(status, 429, 'corpo inválido não pode ficar fora do rate limit (bypass)');
});

Deno.test('CT-19 fail-closed: JSON malformado devolve 422, consome o teto global e a 61ª vira 429', async () => {
  const ext = new MockCatalogClient();
  const d = deps(ext, novoUsuario('ct19-json-malformado'));

  for (let i = 0; i < RATE_LIMIT; i++) {
    const { status, body } = await invokeRaw('{ "action": ', d);
    assertEquals(status, 422, `JSON malformado ${i + 1}/${RATE_LIMIT} deveria devolver 422`);
    assertEquals((body.error as { code?: string }).code, 'VALIDATION_ERROR');
  }

  const { status } = await invokeRaw('{ "action": ', d);
  assertEquals(status, 429, 'JSON malformado não pode ficar fora do rate limit (bypass)');
});

Deno.test('CT-19 ordem: ação válida acima do teto global continua passando; inválida abaixo dele devolve 422', async () => {
  const ext = new MockCatalogClient({}, { zapp_catalog_stats: [] });
  const d = deps(ext, novoUsuario('ct19-ordem'));

  // 61 list_products (estoura o teto global de 60, dentro da cota da ação)...
  for (let i = 0; i < RATE_LIMIT + 1; i++) {
    const { status } = await invoke({ action: 'list_products', params: { limit: 1 } }, d);
    assertEquals(status, 200, `list_products ${i + 1} deveria passar com a cota por ação`);
  }
  // ...e o corpo inválido do MESMO usuário segue no balde global, com 60/min.
  const invalido = await invoke({ action: 'nao_existe' }, d);
  assertEquals(invalido.status, 422, 'o balde global (corpo inválido) é separado do balde de list_products');
});

// ─── CT-35: full_path_readable no embed de categorias do produto ─────

/**
 * O detalhe (get_product) e as listas (list_products, compact ou não)
 * embutem a categoria via `categories:category_id(...)`. O CT-35 exige que
 * as pills de categoria usem `full_path_readable`, então o select do produto
 * precisa pedir essa coluna no embed — sem isso o campo não chega no payload.
 * Aqui travamos a STRING do select (a fonte que vira a query do PostgREST).
 */
function assertCategoriaEmbedComFullPath(selectExpr: unknown, contexto: string): void {
  assert(typeof selectExpr === 'string' && selectExpr.length > 0, `${contexto}: select do produto precisa ser uma string de colunas`);
  assert(
    selectExpr.includes('categories:category_id('),
    `${contexto}: o produto precisa embutir a relação de categorias — select=${selectExpr}`,
  );
  assert(
    selectExpr.includes('full_path_readable'),
    `${contexto}: o embed de categories precisa pedir full_path_readable (CT-35) — select=${selectExpr}`,
  );
}

Deno.test('CT-35 get_product pede full_path_readable no embed de categories', async () => {
  const ext = new MockCatalogClient({
    products: [{ data: { id: PRODUCT_ID, name: 'Caneca' }, error: null }],
    product_variants: [{ data: [], error: null }],
  });
  const { status } = await invoke({ action: 'get_product', params: { product_id: PRODUCT_ID } }, deps(ext));
  assertEquals(status, 200);

  const productsCall = ext.calls.find((c) => c.table === 'products');
  assertExists(productsCall, 'get_product precisa consultar a tabela products');
  assertCategoriaEmbedComFullPath(argOf(productsCall, 'select', 0), 'get_product');
});

Deno.test('CT-35 list_products (compact e completo) pede full_path_readable no embed de categories', async () => {
  for (const compact of [true, false]) {
    const ext = new MockCatalogClient({
      products: [{ data: [{ id: 'p1', name: 'Caneca' }], error: null, count: 1 }],
    });
    const { status } = await invoke(
      { action: 'list_products', params: { limit: 10, offset: 0, compact } },
      deps(ext),
    );
    assertEquals(status, 200);

    const productsCall = ext.calls.find((c) => c.table === 'products');
    assertExists(productsCall, `list_products (compact=${compact}) precisa consultar products`);
    assertCategoriaEmbedComFullPath(argOf(productsCall, 'select', 0), `list_products compact=${compact}`);
  }
});

// ─── CT-73: payload enxuto por PADRÃO na lista ─────────────────

/**
 * Coluna isolada na string de select do PostgREST: exige fronteira
 * (início/vírgula/espaço antes; vírgula/espaço/fim depois). Sem isso
 * `short_description` casaria com `description` e `color_swatches` com
 * `colors` — e o teste passaria com o payload errado.
 */
function temColuna(selectExpr: unknown, coluna: string): boolean {
  assert(typeof selectExpr === 'string', `select do produto precisa ser string — recebido ${typeof selectExpr}`);
  return new RegExp(`(^|[\\s,])${coluna}([\\s,]|$)`).test(selectExpr);
}

/**
 * CT-73 — a página da GRADE tem de sair enxuta SEM o chamador pedir nada.
 *
 * A medição de 02/10/2026 pegou 81,5 KB por página de 24 contra o teto de
 * < 30 KB, e o pedido medido é o da grade: ela chama `list_products` sem
 * `compact` (`ExternalProductManagement.tsx:519-532` →
 * `useExternalCatalog.ts:222-230`). Com o default antigo (`false`) esse
 * caminho — o PADRÃO — pagava o payload completo.
 */
Deno.test('CT-73 list_products sem `compact` já pede o payload enxuto (grade)', async () => {
  const ext = new MockCatalogClient({
    products: [{ data: [{ id: 'p1', name: 'Caneca' }], error: null, count: 1 }],
  });
  const { status } = await invoke({ action: 'list_products', params: { limit: 24, offset: 0 } }, deps(ext));
  assertEquals(status, 200);

  const productsCall = ext.calls.find((c) => c.table === 'products');
  assertExists(productsCall, 'list_products precisa consultar products');
  const selectExpr = argOf(productsCall, 'select', 0);

  // Os campos pesados ficam no payload completo do detalhe (get_product).
  const pesados = [
    'description', 'images', 'tags', 'engraving_description', 'engraving_type',
    'dimensions_display', 'weight_g', 'combined_sizes', 'product_type', 'supply_mode',
    'origin_country', 'has_gift_box', 'ncm_code', 'capacity_ml', 'order_count',
    'view_count', 'updated_at', 'main_category_id',
  ];
  for (const pesado of pesados) {
    assert(
      !temColuna(selectExpr, pesado),
      `payload enxuto não pode trazer \`${pesado}\` — select=${String(selectExpr)}`,
    );
  }

  // O que a grade/lista realmente lê — sem estes a tela quebra.
  const necessarios = [
    'id', 'name', 'sku', 'sale_price', 'suggested_price', 'primary_image_url',
    'colors', 'color_swatches', 'materials', 'short_description', 'stock_quantity',
  ];
  for (const coluna of necessarios) {
    assert(
      temColuna(selectExpr, coluna),
      `payload enxuto precisa trazer \`${coluna}\` — select=${String(selectExpr)}`,
    );
  }
});

Deno.test('CT-73 `compact: false` continua servindo o payload completo (opt-in)', async () => {
  const ext = new MockCatalogClient({
    products: [{ data: [{ id: 'p1', name: 'Caneca' }], error: null, count: 1 }],
  });
  const { status } = await invoke(
    { action: 'list_products', params: { limit: 10, offset: 0, compact: false } },
    deps(ext),
  );
  assertEquals(status, 200);

  const productsCall = ext.calls.find((c) => c.table === 'products');
  assertExists(productsCall, 'list_products precisa consultar products');
  const selectExpr = argOf(productsCall, 'select', 0);
  assert(temColuna(selectExpr, 'description'), `compact:false precisa manter o payload completo — select=${String(selectExpr)}`);
  assert(temColuna(selectExpr, 'images'), `compact:false precisa manter o payload completo — select=${String(selectExpr)}`);
});
