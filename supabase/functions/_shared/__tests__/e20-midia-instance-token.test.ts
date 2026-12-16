/**
 * E20 — toda rota de INSTÂNCIA leva o token da conexão.
 *
 * O `evoFetch` da main falha fechado (400 `instance token ausente`) quando o
 * nome no path não é o da instância padrão e o chamador não passou `instanceToken`.
 * As rotas de mídia continuavam chamando sem ele, então:
 *   · com EVOLUTION_API_FLAVOR=go → a chamada morria em 400 e a mídia nunca
 *     chegava ao Storage (imagem/áudio/documento viravam link cru do WhatsApp,
 *     que expira em dias);
 *   · sem o flavor (caminho v2) → ia com a key global, aceita por qualquer
 *     conexão, e a API resolvia a instância pela credencial: a mídia baixada
 *     podia ser de OUTRA conexão.
 *
 * Prova aqui: o token resolvido para a conexão chega no header `apikey` da
 * requisição de mídia, e o corpo do request continua íntegro.
 */
import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { persistMediaViaApi } from "../evolution-media.ts";

type Captured = { url: string; apikey: string | null; body: unknown };

function stubFetch(respond: (url: string) => Response): Captured[] {
  const captured: Captured[] = [];
  // deno-lint-ignore no-explicit-any
  (globalThis as any).fetch = (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const headers = new Headers(init?.headers ?? {});
    captured.push({
      url,
      apikey: headers.get("apikey"),
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    return Promise.resolve(respond(url));
  };
  return captured;
}

/** Client mínimo do resolvedor: devolve o token do Vault para a conexão pedida. */
function vaultClient(tokens: Record<string, string | null>) {
  const calls: string[] = [];
  return {
    calls,
    rpc: (fn: string, args?: Record<string, unknown>) => {
      const id = String(args?.p_instance_id ?? "");
      calls.push(`${fn}:${id}`);
      const token = id in tokens ? tokens[id] : null;
      return Promise.resolve({ data: token, error: null });
    },
    // deno-lint-ignore no-explicit-any
  } as any;
}

const ORIGINAL_FETCH = globalThis.fetch;

function setupEnv() {
  Deno.env.set("EVOLUTION_API_URL", "https://evolution.test");
  Deno.env.set("EVOLUTION_API_KEY", "key-global");
  Deno.env.set("EVOLUTION_INSTANCE_NAME", "conexao");
  Deno.env.delete("EVOLUTION_API_FLAVOR"); // v2: sem tradutor, header apikey é o cru
}
setupEnv();

function restore() {
  globalThis.fetch = ORIGINAL_FETCH;
}

Deno.test("E20: getBase64 de mídia usa o token da conexão, não a key global", async () => {
  const captured = stubFetch(() =>
    new Response(JSON.stringify({ base64: "", mimetype: "image/jpeg" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  );
  const supabase = vaultClient({ conexao: "token-da-conexao" });
  try {
    await persistMediaViaApi(
      supabase,
      "conexao",
      { key: { id: "wamid-A" }, message: { imageMessage: { mimetype: "image/jpeg" } } },
      "image",
      "wamid-A",
    );
  } finally {
    restore();
  }

  const midia = captured.find((c) => c.url.includes("/chat/getBase64FromMediaMessage/"));
  if (!midia) throw new Error("nenhuma chamada getBase64FromMediaMessage registrada");
  assertEquals(midia.apikey, "token-da-conexao");
  assertEquals(supabase.calls, ["get_instance_token:conexao"]);
  const corpo = midia.body as { message?: { key?: { id?: string } } };
  assertEquals(corpo.message?.key?.id, "wamid-A");
});

Deno.test("E20: getBase64 sem token no Vault não inventa credencial (apikey global, falha fechada)", async () => {
  const captured = stubFetch(() => new Response(JSON.stringify({ base64: "" }), { status: 200 }));
  const supabase = vaultClient({});
  try {
    await persistMediaViaApi(
      supabase,
      "conexao",
      { key: { id: "wamid-B" }, message: { imageMessage: { mimetype: "image/jpeg" } } },
      "image",
      "wamid-B",
    );
  } finally {
    restore();
  }
  const midia = captured.find((c) => c.url.includes("/chat/getBase64FromMediaMessage/"));
  if (!midia) throw new Error("nenhuma chamada getBase64FromMediaMessage registrada");
  assertEquals(midia.apikey, "key-global");
});

Deno.test("E20: getBase64 aponta para a instância recebida, nunca para a padrão", async () => {
  const captured = stubFetch(() => new Response(JSON.stringify({ base64: "" }), { status: 200 }));
  const supabase = vaultClient({ "outra-conexao": "token-outra" });
  try {
    await persistMediaViaApi(
      supabase,
      "outra-conexao",
      { key: { id: "wamid-C" }, message: { documentMessage: { mimetype: "application/pdf" } } },
      "document",
      "wamid-C",
    );
  } finally {
    restore();
  }
  const midia = captured.find((c) => c.url.includes("/chat/getBase64FromMediaMessage/"));
  if (!midia) throw new Error("nenhuma chamada getBase64FromMediaMessage registrada");
  assertStringIncludes(midia.url, "/chat/getBase64FromMediaMessage/outra-conexao");
  assertEquals(midia.apikey, "token-outra");
});
