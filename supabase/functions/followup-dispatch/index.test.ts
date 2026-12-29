/**
 * Contrato executável do `followup-dispatch`: handler real, client Supabase fake e
 * `fetch` espião no lugar da Evolution. Sem rede, sem banco, segredos sintéticos.
 *
 * Run with:
 *   deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/followup-dispatch/index.test.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { resetInstanceTokenCache } from "../_shared/evolution-instance-token.ts";
import { FOLLOWUP_WALL_BUDGET_MS, FOLLOWUP_WORKER, handleFollowupDispatch } from "./index.ts";

const SEGREDO = "segredo-cron-followup-sintetico";
const SERVICE_KEY = "service-role-sintetica";

interface Chamada {
  nome: string;
  args: Record<string, unknown>;
}

function fakeSupabase(passos: number) {
  const rpcs: Chamada[] = [];
  let restantes = passos;
  const ok = (data: unknown) => Promise.resolve({ data, error: null });
  const client = {
    rpc(nome: string, args: Record<string, unknown> = {}) {
      rpcs.push({ nome, args });
      if (nome === "get_followup_dispatch_cron_secret") return ok(SEGREDO);
      if (nome === "get_instance_token") return ok("token-instancia-sintetico");
      if (nome === "run_followup_sequences") {
        if (restantes === 0) return ok({ enviados: 0, mensagens: [] });
        const n = passos - restantes--;
        return ok({ enviados: 1, mensagens: [{ message_id: `m${n}`, agent_id: "dono" }] });
      }
      if (nome === "claim_outbound_message") {
        return ok([{
          claim_token: "token-claim",
          content: "Olá Ana!",
          message_type: "text",
          contact_phone: "5511999990001",
          whatsapp_instance_name: "PRINCIPAL",
        }]);
      }
      return ok(null);
    },
    auth: { getUser: () => ok({ user: { id: "user-1" } }) },
  };
  return { client, rpcs, nomes: () => rpcs.map((r) => r.nome) };
}

async function comEvolution<T>(
  resposta: () => Response,
  fn: (posts: Array<Record<string, unknown>>) => Promise<T>,
): Promise<T> {
  const valores: Record<string, string | undefined> = {
    EVOLUTION_API_URL: "https://evolution.stub.test",
    EVOLUTION_API_KEY: "evolution-key-sintetica",
    EVOLUTION_INSTANCE_NAME: "PRINCIPAL",
    EVOLUTION_INSTANCE_TOKEN: undefined,
    EVOLUTION_API_FLAVOR: undefined,
    SUPABASE_URL: "https://projeto.stub.test",
  };
  const salvos = Object.keys(valores).map((k) => [k, Deno.env.get(k)] as const);
  for (const [k, v] of Object.entries(valores)) {
    if (v === undefined) Deno.env.delete(k);
    else Deno.env.set(k, v);
  }
  resetInstanceTokenCache();
  const original = globalThis.fetch;
  const posts: Array<Record<string, unknown>> = [];
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    posts.push({ ...JSON.parse(String(init?.body ?? "{}")), rota: String(input) });
    return Promise.resolve(resposta());
  }) as typeof fetch;
  try {
    return await fn(posts);
  } finally {
    globalThis.fetch = original;
    resetInstanceTokenCache();
    for (const [k, v] of salvos) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

const aceito = () => new Response(JSON.stringify({ data: { Info: { ID: "wa-1" } } }), { status: 200 });
const recusa = (status: number) => () => new Response("{}", { status });

const pedido = (headers: Record<string, string>) =>
  new Request("https://edge.invalid/functions/v1/followup-dispatch", { method: "POST", headers });
const comCron = () => pedido({ "x-cron-secret": SEGREDO });
const injetado = (client: unknown) => ({ supabase: client, serviceKey: SERVICE_KEY });

Deno.test("followup-dispatch: sem credencial 401 e usuário logado 403, sem enfileirar", async () => {
  for (const [headers, status] of [[{}, 401], [{ Authorization: "Bearer jwt-de-usuario" }, 403]] as const) {
    const { client, nomes } = fakeSupabase(1);
    const res = await handleFollowupDispatch(pedido(headers), injetado(client));
    await res.body?.cancel();
    assertEquals(res.status, status);
    assertEquals(nomes().includes("run_followup_sequences"), false);
  }
});

Deno.test("followup-dispatch: cada passo é enfileirado, claimado, enviado e concluído", async () => {
  await comEvolution(aceito, async (posts) => {
    const { client, rpcs, nomes } = fakeSupabase(2);
    const res = await handleFollowupDispatch(comCron(), injetado(client));
    assertEquals(await res.json(), { sent: 2, failed: 0, deferred: 0, cancelled: 0 });
    assertEquals(posts.length, 2);
    assertEquals(rpcs.find((r) => r.nome === "claim_outbound_message")?.args.p_worker, FOLLOWUP_WORKER);
    assertEquals(rpcs.find((r) => r.nome === "complete_outbound_message")?.args.p_external_id, "wa-1");
    // o carimbo de POST vem antes da conclusão
    assertEquals(nomes().indexOf("mark_outbound_post_started") < nomes().indexOf("complete_outbound_message"), true);
  });
});

Deno.test("followup-dispatch: recusa 4xx vira failed", async () => {
  await comEvolution(recusa(400), async () => {
    const { client, nomes } = fakeSupabase(1);
    const res = await handleFollowupDispatch(comCron(), injetado(client));
    assertEquals(await res.json(), { sent: 0, failed: 1, deferred: 0, cancelled: 0 });
    assertEquals(nomes().includes("fail_outbound_message"), true);
  });
});

Deno.test("followup-dispatch: 5xx é ambíguo - reconcilia, não marca failed nem reenvia", async () => {
  await comEvolution(recusa(502), async (posts) => {
    const { client, nomes } = fakeSupabase(1);
    const res = await handleFollowupDispatch(comCron(), injetado(client));
    await res.body?.cancel();
    assertEquals(posts.length, 1);
    assertEquals(nomes().includes("fail_outbound_message"), false);
    assertEquals(nomes().includes("enqueue_ai_job"), true);
  });
});

Deno.test("followup-dispatch: orçamento de tempo esgotado não enfileira o que não vai enviar", async () => {
  await comEvolution(aceito, async (posts) => {
    const { client, rpcs } = fakeSupabase(3);
    let relogio = 0;
    const res = await handleFollowupDispatch(comCron(), injetado(client), () => {
      const agora = relogio;
      relogio += FOLLOWUP_WALL_BUDGET_MS / 2;
      return agora;
    });
    await res.body?.cancel();
    assertEquals(rpcs.filter((r) => r.nome === "run_followup_sequences").length, 1);
    assertEquals(posts.length, 1);
  });
});

// ── Fila "envios": agendadas e automações ────────────────────────────────────

const comCronEnvios = () =>
  new Request("https://edge.invalid/functions/v1/followup-dispatch", {
    method: "POST",
    headers: { "x-cron-secret": SEGREDO, "Content-Type": "application/json" },
    body: JSON.stringify({ fila: "envios" }),
  });

const MIDIA = "https://projeto.stub.test/storage/v1/object/public/whatsapp-media/contato/foto.png";

const CLAIMS: Record<string, Record<string, unknown>> = {
  agendada: { message_type: "image", content: "[Imagem]", media_url: MIDIA, caption: "*Ana:*\nsegue a foto" },
  automacao: { message_type: "text", content: "Olá! Já vamos te atender." },
};

/** `agendadas` = o que o despachante devolve, um item por chamada. */
function fakeEnvios(
  agendadas: Array<Record<string, unknown>>,
  automacoes: Array<Record<string, unknown>>,
  opcoes: { pausada?: boolean } = {},
) {
  const rpcs: Chamada[] = [];
  const fila = [...agendadas];
  const ok = (data: unknown) => Promise.resolve({ data, error: null });
  const client = {
    rpc(nome: string, args: Record<string, unknown> = {}) {
      rpcs.push({ nome, args });
      if (nome === "get_followup_dispatch_cron_secret") return ok(SEGREDO);
      if (nome === "get_instance_token") return ok("token-instancia-sintetico");
      if (nome === "is_instance_paused") return ok(opcoes.pausada === true);
      if (nome === "dispatch_scheduled_messages") return ok(fila.splice(0, 1));
      if (nome === "list_pending_automation_sends") return ok(automacoes);
      if (nome === "claim_outbound_message") {
        return ok([{
          claim_token: "token-claim",
          contact_phone: "5511999990001",
          whatsapp_instance_name: "PRINCIPAL",
          ...CLAIMS[String(args.p_message_id)],
        }]);
      }
      return ok(null);
    },
    storage: {
      from: () => ({
        createSignedUrl: () => ok({ signedUrl: "https://projeto.stub.test/assinada/foto.png" }),
      }),
    },
  };
  return { client, rpcs, nomes: () => rpcs.map((r) => r.nome) };
}

const AGENDADA = { outcome: "queued", message_id: "agendada", agent_id: "dono" };
const AUTOMACAO = { message_id: "automacao", agent_id: "dono" };

Deno.test("followup-dispatch envios: entrega agendada com mídia e automação, uma vez cada", async () => {
  await comEvolution(aceito, async (posts) => {
    const { client, rpcs, nomes } = fakeEnvios([AGENDADA], [AUTOMACAO]);
    const res = await handleFollowupDispatch(comCronEnvios(), injetado(client));
    assertEquals(await res.json(), { sent: 2, failed: 0, expired: 0 });
    assertEquals(posts.length, 2);
    assertEquals(String(posts[0].rota).includes("/send/media"), true);
    assertEquals(String(posts[1].rota).includes("/send/text"), true);
    assertEquals(JSON.stringify(posts[0]).includes("segue a foto"), true);
    assertEquals(JSON.stringify(posts[0]).includes("/assinada/foto.png"), true);
    assertEquals(rpcs.filter((r) => r.nome === "complete_outbound_message").length, 2);
    assertEquals(nomes().includes("run_followup_sequences"), false);
  });
});

Deno.test("followup-dispatch envios: agendada reprovada ou expirada não gera envio", async () => {
  await comEvolution(aceito, async (posts) => {
    const { client, nomes } = fakeEnvios(
      [{ outcome: "failed", message_id: null, agent_id: null }, { outcome: "expired" }],
      [],
    );
    const res = await handleFollowupDispatch(comCronEnvios(), injetado(client));
    assertEquals(await res.json(), { sent: 0, failed: 1, expired: 1 });
    assertEquals(posts.length, 0);
    assertEquals(nomes().includes("claim_outbound_message"), false);
  });
});

Deno.test("followup-dispatch envios: instância pausada vira failed sem POST", async () => {
  await comEvolution(aceito, async (posts) => {
    const { client, nomes } = fakeEnvios([AGENDADA], [], { pausada: true });
    const res = await handleFollowupDispatch(comCronEnvios(), injetado(client));
    assertEquals(await res.json(), { sent: 0, failed: 1, expired: 0 });
    assertEquals(posts.length, 0);
    assertEquals(nomes().includes("fail_outbound_message"), true);
    assertEquals(nomes().includes("mark_outbound_post_started"), false);
  });
});

Deno.test("followup-dispatch envios: resultado ambíguo não é reenviado nem vira failed", async () => {
  await comEvolution(recusa(504), async (posts) => {
    const { client, nomes } = fakeEnvios([AGENDADA], []);
    const res = await handleFollowupDispatch(comCronEnvios(), injetado(client));
    await res.body?.cancel();
    assertEquals(posts.length, 1);
    assertEquals(nomes().includes("fail_outbound_message"), false);
    assertEquals(nomes().includes("complete_outbound_message"), false);
    assertEquals(nomes().includes("enqueue_ai_job"), true);
  });
});
