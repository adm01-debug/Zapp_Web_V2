import { assertEquals, assert } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { handleEvolutionApi, maintenanceWindowState } from "./index.ts";
import { createFakeEvolution } from "../_shared/__tests__/fake-evolution.ts";

/* eslint-disable @typescript-eslint/no-explicit-any -- mocks estruturais dos
   clients Supabase (SupabaseClient é genérico e não é importável no teste). */

// SL-017: o banner de conexões precisa saber da janela de manutenção (proteção
// contra bloqueio da Meta) ANTES do clique em Reconectar. A edge ganha a leitura
// `maintenance-status`: qualquer autenticado, sem instância, sem provedor, e a
// resposta só traz { until, active }.

const NOW = Date.parse("2026-12-01T12:00:00.000Z");

Deno.test("maintenanceWindowState: vazio, inválido, passado, futuro e limite exato", () => {
  assertEquals(maintenanceWindowState(null, NOW), { until: null, active: false });
  assertEquals(maintenanceWindowState(undefined, NOW), { until: null, active: false });
  assertEquals(maintenanceWindowState("", NOW), { until: null, active: false });
  assertEquals(maintenanceWindowState("não-é-data", NOW), { until: null, active: false });
  assertEquals(
    maintenanceWindowState("2026-12-01T11:00:00.000Z", NOW),
    { until: "2026-12-01T11:00:00.000Z", active: false },
  );
  assertEquals(
    maintenanceWindowState("2026-12-01T13:00:00.000Z", NOW),
    { until: "2026-12-01T13:00:00.000Z", active: true },
  );
  // No instante exato do fim a janela já não vale (mesma regra `>` do gate).
  assertEquals(
    maintenanceWindowState("2026-12-01T12:00:00.000Z", NOW),
    { until: "2026-12-01T12:00:00.000Z", active: false },
  );
});

let ipSeq = 0;
function request(body: Record<string, unknown> = {}): Request {
  ipSeq += 1;
  return new Request("http://localhost/functions/v1/evolution-api/maintenance-status", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhZ2VudCJ9.fake",
      "x-real-ip": `10.9.0.${ipSeq}`,
    },
    body: JSON.stringify(body),
  });
}

/** Atendente comum: is_admin_or_supervisor = false. */
const agentCaller: any = {
  auth: { getUser: () => Promise.resolve({ data: { user: { id: "agent-1" } }, error: null }) },
  rpc: () => Promise.resolve({ data: false, error: null }),
};

function serviceWith(value: unknown, opts: { failSelect?: boolean } = {}) {
  const reads: { table: string; key?: unknown }[] = [];
  const client: any = {
    from: (table: string) => {
      const read: { table: string; key?: unknown } = { table };
      reads.push(read);
      const q: any = {
        select: () => q,
        eq: (_col: string, v: unknown) => { read.key = v; return q; },
        maybeSingle: () => Promise.resolve(
          opts.failSelect
            ? { data: null, error: { message: "permission denied" } }
            : { data: value === undefined ? null : { value }, error: null },
        ),
      };
      return q;
    },
    rpc: () => Promise.resolve({ data: null, error: null }),
  };
  return { client, reads };
}

Deno.env.set("EVOLUTION_API_KEY", "test-evolution-key");

Deno.test("SL-017: atendente lê a janela ativa sem instância e sem tocar no provedor", async () => {
  const fake = createFakeEvolution();
  Deno.env.set("EVOLUTION_API_URL", fake.url);
  try {
    const futuro = new Date(Date.now() + 60 * 60_000).toISOString();
    const { client, reads } = serviceWith(futuro);
    const res = await handleEvolutionApi(request(), { callerClient: agentCaller, supabase: client });
    assertEquals(res.status, 200);
    const json = await res.json();
    assertEquals(json, { until: futuro, active: true });
    // Só a chave da janela é lida; nenhuma outra tabela, nada no provedor.
    assertEquals(reads, [{ table: "global_settings", key: "whatsapp_maintenance_until" }]);
    assertEquals(fake.posts.length, 0);
  } finally {
    await fake.stop();
  }
});

Deno.test("SL-017: sem janela gravada responde inativa", async () => {
  const fake = createFakeEvolution();
  Deno.env.set("EVOLUTION_API_URL", fake.url);
  try {
    const { client } = serviceWith(undefined);
    const res = await handleEvolutionApi(request(), { callerClient: agentCaller, supabase: client });
    assertEquals(res.status, 200);
    assertEquals(await res.json(), { until: null, active: false });
  } finally {
    await fake.stop();
  }
});

Deno.test("SL-017: falha ao ler global_settings responde inativa (o gate segue bloqueando)", async () => {
  const fake = createFakeEvolution();
  Deno.env.set("EVOLUTION_API_URL", fake.url);
  try {
    const { client } = serviceWith(new Date(Date.now() + 60_000).toISOString(), { failSelect: true });
    const res = await handleEvolutionApi(request(), { callerClient: agentCaller, supabase: client });
    assertEquals(res.status, 200);
    assertEquals(await res.json(), { until: null, active: false });
  } finally {
    await fake.stop();
  }
});

Deno.test("SL-017: o gate de reconexão continua com a mesma mensagem durante a janela", async () => {
  const fake = createFakeEvolution();
  Deno.env.set("EVOLUTION_API_URL", fake.url);
  try {
    const futuro = new Date(Date.now() + 60 * 60_000).toISOString();
    const { client } = serviceWith(futuro);
    const adminCaller: any = { ...agentCaller, rpc: () => Promise.resolve({ data: true, error: null }) };
    ipSeq += 1;
    const res = await handleEvolutionApi(
      new Request("http://localhost/functions/v1/evolution-api/instance/connect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhZG1pbiJ9.fake",
          "x-real-ip": `10.9.1.${ipSeq}`,
        },
        body: JSON.stringify({ instanceName: "PRINCIPAL" }),
      }),
      { callerClient: adminCaller, supabase: client },
    );
    const json = await res.json();
    assertEquals(json.error, true);
    const esperado = new Date(futuro).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
    assertEquals(
      json.message,
      `Ação bloqueada: janela de manutenção do WhatsApp até ${esperado} (proteção contra bloqueio da Meta — evita tentativas de login em loop).`,
    );
    assert(fake.posts.length === 0, "connect bloqueado não pode chegar ao provedor");
  } finally {
    await fake.stop();
  }
});
