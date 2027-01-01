import {
  drenar,
  EVENTO,
  handleZappEnvioDespachar,
  MAX_TENTATIVAS,
  montarAviso,
  nomeSegredo,
  normalizarLimite,
  VERSAO_EVENTO,
  type Pendente,
  type ZappEnvioDeps,
} from "./index.ts";

function assertEquals(a: unknown, b: unknown, msg = "") {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(`${msg} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);
  }
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const SEGREDO = "segredo-consumidor-de-teste";

function pendente(id: string, projecto: string, estado: string, tentativas = 0): Pendente {
  return {
    id: "ev-" + id,
    envio_id: id,
    project: projecto,
    estado,
    zapp_status: estado.toUpperCase(),
    ocorrido_em: "2026-12-30T12:00:00.000Z",
    tentativas,
  };
}

interface Feitos {
  posts: Array<{ url: string; corpo: string; segredo: string }>;
  entregues: string[];
  falhas: Array<{ id: string; tentativas: number; erro: string; http: number }>;
  esgotados: string[];
}

function deps(over: Partial<ZappEnvioDeps> = {}, pends: Pendente[] = [pendente("e1", "lalamove", "entregue")]): { d: ZappEnvioDeps; feitos: Feitos } {
  const feitos: Feitos = { posts: [], entregues: [], falhas: [], esgotados: [] };
  const base: ZappEnvioDeps = {
    cronSecret: SEGREDO,
    lerPendentes: async () => pends,
    lerDestinos: async () => ({ lalamove: "https://lalamove.exemplo/hooks/zapp" }),
    lerSegredo: async (nome) => nome === nomeSegredo("lalamove") ? SEGREDO : "",
    postar: async (url, corpo, segredo) => {
      feitos.posts.push({ url, corpo, segredo });
      return { ok: true, status: 200 };
    },
    marcarEntregue: async (id) => {
      feitos.entregues.push(id);
    },
    marcarFalha: async (id, tentativas, erro, http) => {
      feitos.falhas.push({ id, tentativas, erro, http });
    },
    marcarEsgotado: async (id) => {
      feitos.esgotados.push(id);
    },
  };
  return { d: { ...base, ...over }, feitos };
}

Deno.test("aviso tem evento, versao, chave por envio/estado e nao leva telefone", () => {
  const a = montarAviso(pendente("e1", "lalamove", "lido"));
  assertEquals(a.evento, EVENTO);
  assertEquals(a.versao, VERSAO_EVENTO);
  assertEquals(a.sistema, "lalamove");
  assertEquals(a.chave, "envio:e1:lido");
  const dados = a.dados as Record<string, unknown>;
  assertEquals(dados.envio_id, "e1");
  assertEquals(dados.estado, "lido");
  assert(!JSON.stringify(a).includes("55"), "nao pode carregar telefone");
});

Deno.test("drenar entrega aviso 2xx, assina com o segredo do consumidor e da baixa", async () => {
  const { d, feitos } = deps();
  const r = await drenar(d, 10);
  assertEquals(r.entregues, 1);
  assertEquals(r.falhas, 0);
  assertEquals(r.sem_destino, 0);
  assertEquals(feitos.entregues, ["ev-e1"]);
  assertEquals(feitos.posts.length, 1);
  assertEquals(feitos.posts[0].url, "https://lalamove.exemplo/hooks/zapp");
  assertEquals(feitos.posts[0].segredo, SEGREDO);
  const corpo = JSON.parse(feitos.posts[0].corpo) as Record<string, unknown>;
  assertEquals(corpo.evento, EVENTO);
});

Deno.test("sem destino ou sem segredo nao queima tentativa", async () => {
  const { d, feitos } = deps({ lerDestinos: async () => ({}) });
  const r = await drenar(d, 10);
  assertEquals(r.sem_destino, 1);
  assertEquals(feitos.falhas.length, 0);
  assertEquals(feitos.entregues.length, 0);

  const { d: d2, feitos: f2 } = deps({ lerSegredo: async () => "" });
  const r2 = await drenar(d2, 10);
  assertEquals(r2.sem_destino, 1);
  assertEquals(f2.falhas.length, 0);
  assertEquals(f2.posts.length, 0, "sem segredo nem tenta postar");
});

Deno.test("falha http conta tentativa e esgota em MAX_TENTATIVAS", async () => {
  const p = pendente("e1", "lalamove", "entregue", MAX_TENTATIVAS - 1);
  const { d, feitos } = deps({ postar: async () => ({ ok: false, status: 500 }) }, [p]);
  const r = await drenar(d, 10);
  assertEquals(r.esgotados, 1);
  assertEquals(r.falhas, 0);
  assertEquals(feitos.esgotados, ["ev-e1"]);

  const { d: d2, feitos: f2 } = deps({ postar: async () => ({ ok: false, status: 500 }) }, [pendente("e2", "lalamove", "entregue", 0)]);
  const r2 = await drenar(d2, 10);
  assertEquals(r2.falhas, 1);
  assertEquals(f2.falhas.length, 1);
  assertEquals(f2.falhas[0].http, 500);
  assertEquals(f2.falhas[0].tentativas, 1);
});

Deno.test("erro de rede conta tentativa como rede", async () => {
  const { d, feitos } = deps({ postar: async () => { throw new Error("timeout"); } }, [pendente("e9", "lalamove", "lido")]);
  const r = await drenar(d, 10);
  assertEquals(r.falhas, 1);
  assertEquals(feitos.falhas[0].erro, "rede");
  assertEquals(feitos.falhas[0].http, 0);
});

Deno.test("limite normalizado fica entre 1 e MAX e drenar respeita o teto", async () => {
  assertEquals(normalizarLimite(0), 1);
  assertEquals(normalizarLimite(9999), 200);
  assertEquals(normalizarLimite("lixo"), 200);
  assertEquals(normalizarLimite(undefined), 200);
  const pends = Array.from({ length: 5 }, (_, i) => pendente("e" + i, "lalamove", "entregue"));
  const { d, feitos } = deps({}, pends);
  const r = await drenar(d, 2);
  assertEquals(r.lidos, 5);
  assertEquals(feitos.posts.length, 5);
  assertEquals(feitos.entregues.length, 5);
});

Deno.test("com segredo de cron valido responde 200 e drena", async () => {
  const { d } = deps();
  const req = new Request("http://x/functions/v1/zapp-envio-eventos-despachar", {
    method: "POST",
    headers: { "x-cron-secret": SEGREDO, "content-type": "application/json" },
    body: JSON.stringify({ limite: 10 }),
  });
  const res = await handleZappEnvioDespachar(req, d);
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.ok, true);
  assertEquals(body.entregues, 1);
});

Deno.test("sem segredo ou segredo errado responde 401 e metodo errado 405", async () => {
  const { d } = deps();
  const req = new Request("http://x/functions/v1/zapp-envio-eventos-despachar", {
    method: "POST",
    headers: { "x-cron-secret": "errado" },
    body: "{}",
  });
  const res = await handleZappEnvioDespachar(req, d);
  assertEquals(res.status, 401);

  const sem = new Request("http://x/functions/v1/zapp-envio-eventos-despachar", { method: "POST", body: "{}" });
  assertEquals((await handleZappEnvioDespachar(sem, d)).status, 401);

  const reqGet = new Request("http://x/functions/v1/zapp-envio-eventos-despachar", { method: "GET" });
  assertEquals((await handleZappEnvioDespachar(reqGet, d)).status, 405);
});

Deno.test("OPTIONS devolve CORS sem drenar", async () => {
  const { d, feitos } = deps();
  const res = await handleZappEnvioDespachar(new Request("http://x/", { method: "OPTIONS" }), d);
  assert(res.status === 204 || res.status === 200, "OPTIONS deve ser preflight");
  const origem = res.headers.get("access-control-allow-origin") ?? "";
  assert(origem.length > 0 && origem !== "null", "preflight precisa liberar origem");
  assertEquals(feitos.posts.length, 0);
});
