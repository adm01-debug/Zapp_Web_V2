/**
 * IA-102 — roteamento determinístico da fila sugerida pela IA no handler REAL.
 *
 * Antes: o service_role gravava `contacts.queue_id` com a fila sugerida sempre
 * que o usuário era admin/supervisor ou membro da fila — sem conferir se a fila
 * estava pausada, se era uma das oferecidas ao prompt ou se estava vinculada à
 * conexão do contato. E não havia simulação (dry-run).
 *
 * Roda offline: tudo entra por `deps`.
 */
import { assert, assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { handleAiAutoTag, type AiAutoTagDeps } from "./index.ts";
import type { GenerateParams, GenerateResult } from "../_shared/ai-generate.ts";

const CONTACT_ID = "11111111-1111-4111-8111-111111111111";
const CONNECTION_ID = "22222222-2222-4222-8222-222222222222";
const FILA_ATIVA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FILA_OUTRA = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const FILA_PAUSADA = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

interface Cenario {
  /** Filas devolvidas pela consulta (já filtrada por ativa e não pausada). */
  filas?: Array<{ id: string; name: string; description: string | null }>;
  isAdmin?: boolean;
  connectionId?: string | null;
  vinculos?: string[];
}

interface Ctx {
  rpcCalls: string[];
  updates: Array<{ table: string; row: Record<string, unknown> }>;
  inserts: string[];
  filtros: Array<{ table: string; col: string; val: unknown }>;
}

function makeService(c: Cenario): { client: unknown; ctx: Ctx } {
  const ctx: Ctx = { rpcCalls: [], updates: [], inserts: [], filtros: [] };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function builder(table: string): any {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b: Record<string, any> = {};
    const chain = () => b;
    b.select = chain;
    b.order = chain;
    b.limit = chain;
    b.in = chain;
    b.eq = (col: string, val: unknown) => {
      ctx.filtros.push({ table, col, val });
      return b;
    };
    b.maybeSingle = () => {
      if (table === "contacts") {
        return Promise.resolve({ data: { whatsapp_connection_id: c.connectionId ?? null }, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    };
    b.update = (row: Record<string, unknown>) => {
      ctx.updates.push({ table, row });
      return b;
    };
    b.insert = () => {
      ctx.inserts.push(table);
      return Promise.resolve({ data: null, error: null });
    };
    b.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => {
      let data: unknown = [];
      if (table === "queues") data = c.filas ?? [];
      if (table === "whatsapp_connection_queues") data = (c.vinculos ?? []).map((q) => ({ queue_id: q }));
      if (table === "user_roles") data = [{ user_id: "admin-1" }];
      return Promise.resolve({ data, error: null }).then(res, rej);
    };
    return b;
  }
  return {
    client: {
      from: (table: string) => builder(table),
      rpc(name: string) {
        ctx.rpcCalls.push(name);
        if (name === "is_admin_or_supervisor") return Promise.resolve({ data: c.isAdmin ?? true, error: null });
        return Promise.resolve({ data: { replaced: true, count: 1 }, error: null });
      },
    },
    ctx,
  };
}

function generateCom(suggested: string | null, extra: Record<string, unknown> = {}) {
  return (_p: GenerateParams): Promise<GenerateResult> =>
    Promise.resolve({
      ok: true,
      response: new Response("{}", { status: 200 }),
      data: {
        choices: [{
          message: {
            content: JSON.stringify({
              tags: [{ name: "vendas", confidence: 0.9 }],
              sentiment: "negative",
              priority: "urgent",
              suggested_queue_id: suggested,
              ...extra,
            }),
          },
        }],
      },
      providerId: null,
      providerName: null,
      model: null,
      durationMs: 0,
      status: "ok",
    });
}

async function rodar(c: Cenario, suggested: string | null, body: Record<string, unknown> = {}, extra = {}) {
  const service = makeService({ filas: [{ id: FILA_ATIVA, name: "Vendas", description: null }], ...c });
  const deps: AiAutoTagDeps = {
    authorize: () => Promise.resolve({ userId: "user-1" }),
    enforceGuards: () => Promise.resolve(null),
    supabase: service.client,
    authedClient: {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: { id: CONTACT_ID }, error: null }) }) }),
      }),
    },
    generate: generateCom(suggested, extra),
    rateLimit: () => ({ allowed: true }),
    clientIp: "127.0.0.1",
    env: (key) => (key === "SUPABASE_URL" ? "https://local.test" : "service-role-key"),
  };
  const res = await handleAiAutoTag(
    new Request("https://edge.test/ai-auto-tag", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer t" },
      body: JSON.stringify({ contactId: CONTACT_ID, messages: [{ sender: "customer", content: "quero comprar" }], ...body }),
    }),
    deps,
  );
  return { res, body: await res.json(), ctx: service.ctx };
}

function queueGravada(ctx: Ctx): unknown {
  return ctx.updates.find((u) => u.table === "contacts")?.row.queue_id;
}

Deno.test("a lista de filas do prompt exclui fila pausada (filtro paused=false)", async () => {
  const { ctx } = await rodar({}, null);
  assert(ctx.filtros.some((f) => f.table === "queues" && f.col === "paused" && f.val === false));
  assert(ctx.filtros.some((f) => f.table === "queues" && f.col === "is_active" && f.val === true));
});

Deno.test("fila fora da lista (pausada/inativa) não é gravada nem para admin", async () => {
  const { res, body, ctx } = await rodar({ isAdmin: true }, FILA_PAUSADA);
  assertEquals(res.status, 200);
  assertEquals(queueGravada(ctx), undefined);
  assertEquals(body.evidence.queueDecision, { apply: false, reason: "not_in_allowed_list" });
  // Os demais campos (sentimento/prioridade) continuam sendo gravados.
  assert(ctx.updates.some((u) => u.table === "contacts" && u.row.ai_priority === "urgent"));
});

Deno.test("fila fora do vínculo da conexão do contato não é gravada", async () => {
  const { body, ctx } = await rodar({ connectionId: CONNECTION_ID, vinculos: [FILA_OUTRA] }, FILA_ATIVA);
  assertEquals(queueGravada(ctx), undefined);
  assertEquals(body.evidence.queueDecision.reason, "connection_not_linked");
});

Deno.test("fila ativa, vinculada e com permissão é gravada", async () => {
  const { body, ctx } = await rodar({ connectionId: CONNECTION_ID, vinculos: [FILA_ATIVA] }, FILA_ATIVA);
  assertEquals(queueGravada(ctx), FILA_ATIVA);
  assertEquals(body.evidence.queueDecision, { apply: true, reason: "ok" });
});

Deno.test("conexão sem vínculos não restringe", async () => {
  const { ctx } = await rodar({ connectionId: CONNECTION_ID, vinculos: [] }, FILA_ATIVA);
  assertEquals(queueGravada(ctx), FILA_ATIVA);
});

Deno.test("dryRun: devolve a decisão e não grava etiquetas, contato nem notificação", async () => {
  const { res, body, ctx } = await rodar(
    {},
    FILA_ATIVA,
    { dryRun: true },
    { requires_immediate_attention: true },
  );
  assertEquals(res.status, 200);
  assertEquals(body.evidence.dryRun, true);
  assertEquals(body.evidence.queueDecision, { apply: true, reason: "ok" });
  assertEquals(ctx.updates.length, 0);
  assertEquals(ctx.inserts.length, 0);
  assert(!ctx.rpcCalls.includes("replace_ai_conversation_tags"));
});

Deno.test("sem dryRun, conversa urgente notifica (controle do teste acima)", async () => {
  const { ctx } = await rodar({}, FILA_ATIVA, {}, { requires_immediate_attention: true });
  assert(ctx.rpcCalls.includes("replace_ai_conversation_tags"));
  assertEquals(ctx.inserts, ["notifications"]);
});
