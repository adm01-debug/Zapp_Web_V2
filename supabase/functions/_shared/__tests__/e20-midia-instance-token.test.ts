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
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { persistMediaViaApi } from "../evolution-media.ts";
import { resetInstanceTokenCache } from "../evolution-instance-token.ts";
import type { EvolutionDbClient } from "../evolution-types.ts";

type Captured = { url: string; apikey: string | null; body: unknown };

function stubFetch(respond: (url: string) => Response): Captured[] {
  const captured: Captured[] = [];
  // `as typeof fetch` em vez de `as any`: o dublê aceita só o que o resolvedor manda,
  // não a sobrecarga inteira de `fetch`.
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const headers = new Headers(init?.headers ?? {});
    captured.push({
      url,
      apikey: headers.get("apikey"),
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    return Promise.resolve(respond(url));
  }) as typeof fetch;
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
    // `as unknown as` em vez de `as any`: o resolvedor só usa `.rpc`, então o dublê
    // não implementa o resto do SupabaseClient. A anotacao casa com
    // `EvolutionDbClient`, que e o parametro de `persistMediaViaApi`.
  } as unknown as EvolutionDbClient & {
    calls: string[];
    rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: string | null; error: null }>;
  };
}

const ORIGINAL_FETCH = globalThis.fetch;

function setupEnv() {
  Deno.env.set("EVOLUTION_API_URL", "https://evolution.test");
  Deno.env.set("EVOLUTION_API_KEY", "key-global");
  Deno.env.set("EVOLUTION_INSTANCE_NAME", "conexao");
  Deno.env.delete("EVOLUTION_API_FLAVOR"); // sem flavor → modo v2 (sem tradutor)
  // O fallback de transição (credencial da instância padrão) vem do ambiente do
  // runner: sem apagar, a conexão do 2º caso "acha" um token e a prova do
  // fechamento vira falsa quando outro arquivo de teste já exportou a variável.
  Deno.env.delete("EVOLUTION_INSTANCE_TOKEN");
}
setupEnv();

function restore() {
  globalThis.fetch = ORIGINAL_FETCH;
  // O resolvedor cacheia o token por isolate: sem o reset, um teste veria o
  // token do outro e a prova do "sem token" seria falsa.
  resetInstanceTokenCache();
  // O ambiente também é do isolate inteiro: devolver ao estado do arquivo
  // impede que este teste vaze variável para os seguintes.
  setupEnv();
}

Deno.test("E20: getBase64 de mídia usa o token da conexão, não a key global", async () => {
  resetInstanceTokenCache();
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

  // Na GO o tradutor converte a rota v2 em POST /message/downloadmedia; o
  // que importa é o token da conexão, não o caminho.
  const midia = captured.find((c) => c.url.includes("/message/downloadmedia") || c.url.includes("/chat/getBase64FromMediaMessage/"));
  if (!midia) throw new Error("nenhuma chamada getBase64FromMediaMessage registrada");
  assertEquals(midia.apikey, "token-da-conexao");
  assertEquals(supabase.calls, ["get_instance_token:conexao"]);
  // Telas de mídia reenviam o waE2E.Message recebido no webhook: o corpo tem
  // que chegar íntegro na API (é ele, não o id, que carrega URL/mediaKey).
  const corpo = midia.body as { message?: { imageMessage?: { mimetype?: string } } };
  assertEquals(corpo.message?.imageMessage?.mimetype, "image/jpeg");
});

Deno.test("E20: getBase64 sem token no Vault NÃO baixa mídia (falha fechada, zero rede)", async () => {
  resetInstanceTokenCache();
  const captured = stubFetch(() => new Response(JSON.stringify({ base64: "" }), { status: 200 }));
  const supabase = vaultClient({});
  try {
    const url = await persistMediaViaApi(
      supabase,
      "conexao",
      { key: { id: "wamid-B" }, message: { imageMessage: { mimetype: "image/jpeg" } } },
      "image",
      "wamid-B",
    );
    assertEquals(url, null);
  } finally {
    restore();
  }
  assertEquals(captured.length, 0, "sem token da conexão não pode haver chamada à API");
});

Deno.test("E20: getBase64 aponta para a instância recebida, nunca para a padrão", async () => {
  resetInstanceTokenCache();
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
  // Na GO o tradutor converte a rota v2 em POST /message/downloadmedia; o
  // que importa é o token da conexão, não o caminho.
  const midia = captured.find((c) => c.url.includes("/message/downloadmedia") || c.url.includes("/chat/getBase64FromMediaMessage/"));
  if (!midia) throw new Error("nenhuma chamada getBase64FromMediaMessage registrada");
  // Só o token é comum aos dois modos: no v2 o nome da conexão fica no path, na GO
  // o tradutor o apaga. Exigir o path traduzido reprovava fora do tradutor.
  assertEquals(midia.apikey, "token-outra");
});
