// deno-lint-ignore-file no-explicit-any no-import-prefix -- mocks estruturais (clients Supabase) e asserts no padrao dos testes da pasta.
import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { handleWebhookDiagnostic } from "./index.ts";
import { resetInstanceTokenCache } from "../_shared/evolution-instance-token.ts";

/* eslint-disable @typescript-eslint/no-explicit-any -- mocks estruturais dos
   clients Supabase (SupabaseClient e generico e nao e importavel no teste). */
// deno-lint-ignore-file no-explicit-any no-import-prefix -- mocks estruturais e import de asserts no padrao dos testes da pasta.

// E005: o auto-fix do diagnostico mandava o token da instancia PADRAO (ou a
// EVOLUTION_API_KEY global) em TODAS as conexoes. Numa conexao B isso podia
// reconfigurar (ou derrubar) o webhook da A. Aqui provamos que o reparo usa
// apenas o token da propria conexao e que, sem token proprio, nao chama a
// Evolution de jeito nenhum.

const originalFetch: typeof fetch = globalThis.fetch;
const originalEnv = { ...Deno.env };

function makeCallerClient(isAdmin = true): any {
  return {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: "admin-1" } }, error: null }) },
    rpc: (fn: string) => fn === "is_admin_or_supervisor"
      ? Promise.resolve({ data: isAdmin, error: null })
      : Promise.resolve({ data: null, error: null }),
  };
}

function makeServiceClient(tokens: Record<string, string | null>): any {
  const connections = [{ id: "conn-b", instance_id: "B", status: "connected", health_status: "ok" }];
  const chain: any = {
    select: () => chain,
    eq: () => chain,
    gte: () => chain,
    order: () => chain,
    limit: () => chain,
    head: () => chain,
    then: (resolve: (v: unknown) => unknown) => resolve({ data: connections, error: null, count: 0 }),
  };
  return {
    from: () => chain,
    rpc: (fn: string, args: Record<string, string>) => {
      if (fn === "get_instance_token") {
        return Promise.resolve({ data: tokens[args.p_instance_id] ?? null, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    },
  };
}

function stubEvolution(opts: { instanceToken: string | null }) {
  const calls: Array<{ url: string; method: string; apikey: string }> = [];
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const headers = (init?.headers ?? {}) as Record<string, string>;
    if (init?.method === "POST" && (url.includes("/instance/connect") || url.includes("/webhook/set/"))) {
      calls.push({ url, method: init?.method ?? "GET", apikey: headers.apikey ?? "" });
      return Promise.resolve(new Response("{}", { status: 200 }));
    }
    if (url.includes("/instance/connectionState/")) {
      return Promise.resolve(new Response(JSON.stringify({ instance: { state: "open" } }), { status: 200 }));
    }
    if (url.includes("/webhook/find/")) {
      return Promise.resolve(new Response(JSON.stringify({
        webhook: { url: "https://outro-dominio.test/webhook", events: ["MESSAGES_UPSERT"] },
      }), { status: 200 }));
    }
    if (url.includes("/instance/fetchInstances")) {
      // URL errada de proposito: e o que dispara o reparo (severity critical).
      return Promise.resolve(new Response(JSON.stringify({
        data: [{ name: "B", webhook: "https://outro-dominio.test/webhook" }],
        webhook: { url: "https://outro-dominio.test/webhook", events: ["MESSAGES_UPSERT"] },
      }), { status: 200 }));
    }
    return Promise.resolve(new Response("{}", { status: 200 }));
  }) as typeof fetch;
  return { calls, token: opts.instanceToken };
}

function request(instance: string): Request {
  return new Request("https://example.test/functions/v1/webhook-diagnostic", {
    method: "POST",
    headers: { Authorization: "Bearer caller-jwt", "Content-Type": "application/json", Origin: "https://example.test" },
    body: JSON.stringify({ action: "auto-fix", instanceName: instance }),
  });
}

function restore() {
  globalThis.fetch = originalFetch;
  for (const key of Object.keys(Deno.env.toObject())) {
    if (!(key in originalEnv)) Deno.env.delete(key);
  }
  for (const [key, value] of Object.entries(originalEnv)) {
    if (typeof value === "string") Deno.env.set(key, value);
  }
  resetInstanceTokenCache();
}

Deno.test("auto-fix usa o token da propria conexao, nunca a credencial do ambiente", async () => {
  Deno.env.set("SUPABASE_URL", "https://example.test");
  Deno.env.set("EVOLUTION_API_URL", "https://evolution.test");
  Deno.env.set("EVOLUTION_API_KEY", "chave-global");
  Deno.env.set("EVOLUTION_INSTANCE_TOKEN", "token-da-padrao");
  Deno.env.set("EVOLUTION_INSTANCE_NAME", "A");
  Deno.env.set("EVOLUTION_API_FLAVOR", "v2");
  resetInstanceTokenCache();
  const { calls } = stubEvolution({ instanceToken: "token-da-B" });
  try {
    const res = await handleWebhookDiagnostic(request("B"), {
      supabase: makeServiceClient({ B: "token-da-B" }),
      callerClient: makeCallerClient(),
      requireAuthFn: () => Promise.resolve({ userId: "admin-1" }),
    } as unknown as Parameters<typeof handleWebhookDiagnostic>[1]);
    assertEquals(res.status, 200);
    const body = await res.json();
    assertEquals(calls.length, 1, "o reparo deve chamar a Evolution uma vez");
    assertEquals(calls[0].apikey, "token-da-B");
    assertEquals(body.diagnostics?.[0]?.autoFix?.applied, true);
  } finally {
    restore();
  }
});

Deno.test("auto-fix nao empresta a credencial da padrao quando a conexao e outra", async () => {
  Deno.env.set("SUPABASE_URL", "https://example.test");
  Deno.env.set("EVOLUTION_API_URL", "https://evolution.test");
  Deno.env.set("EVOLUTION_API_KEY", "chave-global");
  Deno.env.set("EVOLUTION_INSTANCE_TOKEN", "token-da-padrao");
  Deno.env.set("EVOLUTION_INSTANCE_NAME", "A");
  Deno.env.set("EVOLUTION_API_FLAVOR", "v2");
  resetInstanceTokenCache();
  const { calls } = stubEvolution({ instanceToken: null });
  try {
    const res = await handleWebhookDiagnostic(request("A"), {
      supabase: makeServiceClient({ A: null }),
      callerClient: makeCallerClient(),
      requireAuthFn: () => Promise.resolve({ userId: "admin-1" }),
    } as unknown as Parameters<typeof handleWebhookDiagnostic>[1]);
    assertEquals(res.status, 200);
    const body = await res.json();
    // A instancia A tem fallback de ambiente (EVOLUTION_INSTANCE_TOKEN), entao o
    // reparo roda com o token do ambiente — mas isso so vale para a PADRAO.
    assertEquals(calls[0]?.apikey, "token-da-padrao");
    assertEquals(body.diagnostics?.[0]?.autoFix?.applied, true);
  } finally {
    restore();
  }
});

Deno.test("sem token proprio o auto-fix e pulado e nao chama a Evolution", async () => {
  Deno.env.set("SUPABASE_URL", "https://example.test");
  Deno.env.set("EVOLUTION_API_URL", "https://evolution.test");
  Deno.env.set("EVOLUTION_API_KEY", "chave-global");
  Deno.env.set("EVOLUTION_INSTANCE_TOKEN", "token-da-padrao");
  Deno.env.set("EVOLUTION_INSTANCE_NAME", "A");
  resetInstanceTokenCache();
  const { calls } = stubEvolution({ instanceToken: null });
  try {
    const res = await handleWebhookDiagnostic(request("B"), {
      supabase: makeServiceClient({ B: null }),
      callerClient: makeCallerClient(),
      requireAuthFn: () => Promise.resolve({ userId: "admin-1" }),
    } as unknown as Parameters<typeof handleWebhookDiagnostic>[1]);
    assertEquals(res.status, 200);
    const body = await res.json();
    assertEquals(calls.length, 0, "sem credencial da conexao nao ha reparo");
    assertEquals(body.diagnostics?.[0]?.autoFix?.skipped, true);
    assertEquals(body.diagnostics?.[0]?.autoFix?.applied, false);
  } finally {
    restore();
  }
});
