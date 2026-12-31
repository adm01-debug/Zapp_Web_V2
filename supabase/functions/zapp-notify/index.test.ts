/**
 * Contrato executável do `zapp-notify` (recado de máquina a colaborador).
 *
 * Chama o handler REAL com o resolvedor de token apontando para um client falso
 * (rpc sem token → fallback `EVOLUTION_INSTANCE_TOKEN`) e `fetch` espião no lugar da
 * Evolution GO. Sem rede, sem banco.
 *
 * Prova:
 *   1. método errado (405), sem header / header errado / segredo ausente no ambiente
 *      (401) — e nenhuma rejeição chama a Evolution;
 *   2. destino inválido (e-mail, @lid, @broadcast, vazio) e texto vazio/longo: 400;
 *   3. `dry_run` responde sem enviar;
 *   4. contato: POST em /send/text com os dígitos, apikey = token da INSTÂNCIA e id
 *      do provedor devolvido;
 *   5. grupo: `number` vai como JID `@g.us` (único formato aceito pela Evolution);
 *   6. provedor 500 vira 502 e nunca devolve id.
 *
 * Run with:
 *   deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read \
 *     supabase/functions/zapp-notify/index.test.ts
 */
import { assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleZappNotify, MAX_TEXTO, resolverDestino } from "./index.ts";
import { resetInstanceTokenCache } from "../_shared/evolution-instance-token.ts";

const SEGREDO = "segredo-zapp-notify-sintetico";
const TOKEN_INSTANCIA = "token-instancia-sintetica";
const EVOLUTION = "https://evolution.stub.test";
const INSTANCIA = "PRINCIPAL";

Deno.env.set("ZAPP_NOTIFY_SECRET", SEGREDO);
Deno.env.set("EVOLUTION_API_URL", EVOLUTION);
Deno.env.set("EVOLUTION_API_KEY", "key-global-sintetica");
Deno.env.set("EVOLUTION_API_FLAVOR", "go");
Deno.env.set("EVOLUTION_INSTANCE_NAME", INSTANCIA);
Deno.env.set("EVOLUTION_INSTANCE_TOKEN", TOKEN_INSTANCIA);

resetInstanceTokenCache();

interface Chamada {
  url: string;
  body: Record<string, unknown>;
  apikey: string;
}

/** Client mínimo: sem token no Vault → o resolvedor usa o fallback da instância padrão. */
const clienteSemVault = {
  rpc: () => Promise.resolve({ data: null, error: { message: "sem token no vault (teste)" } }),
};

function espiarFetch(status = 200, corpo: unknown = { key: { id: "PROVIDER-ID-1" } }) {
  const chamadas: Chamada[] = [];
  const fetcher = ((url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    chamadas.push({
      url,
      body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
      apikey: headers.apikey ?? "",
    });
    return Promise.resolve(
      new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } }),
    );
  }) as unknown as typeof fetch;
  return { fetcher, chamadas };
}

function requisicao(corpo: unknown, headers: Record<string, string> = { "x-zapp-notify-secret": SEGREDO }) {
  return new Request("https://edge.stub.test/zapp-notify", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(corpo),
  });
}

Deno.test("método diferente de POST → 405 sem chamar a Evolution", async () => {
  const { fetcher, chamadas } = espiarFetch();
  const req = new Request("https://edge.stub.test/zapp-notify", { method: "GET" });
  const res = await handleZappNotify(req, { supabase: clienteSemVault, fetcher });
  assertEquals(res.status, 405);
  assertEquals(chamadas.length, 0);
});

Deno.test("sem header, header errado e segredo ausente → 401", async () => {
  const { fetcher, chamadas } = espiarFetch();
  const casos: Array<[Record<string, string>, string | undefined]> = [
    [{}, SEGREDO],
    [{ "x-zapp-notify-secret": "errado" }, SEGREDO],
    [{ "x-zapp-notify-secret": SEGREDO }, ""],
  ];
  for (const [headers, segredo] of casos) {
    const res = await handleZappNotify(requisicao({ to: "5511987654321", text: "oi" }, headers), {
      supabase: clienteSemVault,
      fetcher,
      segredo,
    });
    assertEquals(res.status, 401);
  }
  assertEquals(chamadas.length, 0);
});

Deno.test("destino inválido e texto inválido → 400", async () => {
  const { fetcher, chamadas } = espiarFetch();
  const corpos = [
    { to: "", text: "oi" },
    { to: "a@b.com", text: "oi" },
    { to: "5511987654321@lid", text: "oi" },
    { to: "abc", text: "oi" },
    { to: "5511987654321", text: "   " },
    { to: "5511987654321", text: "x".repeat(MAX_TEXTO + 1) },
    { to: "120363421234567890@g.us?x", text: "oi" },
  ];
  for (const corpo of corpos) {
    const res = await handleZappNotify(requisicao(corpo), { supabase: clienteSemVault, fetcher });
    assertEquals(res.status, 400, JSON.stringify(corpo));
  }
  assertEquals(chamadas.length, 0);
});

Deno.test("dry_run valida e responde sem enviar", async () => {
  const { fetcher, chamadas } = espiarFetch();
  const res = await handleZappNotify(
    requisicao({ to: "+55 (11) 98765-4321", text: "oi", dry_run: true }),
    { supabase: clienteSemVault, fetcher },
  );
  assertEquals(res.status, 200);
  const corpo = await res.json() as { ok: boolean; canal: string };
  assertEquals(corpo.ok, true);
  assertEquals(corpo.canal, "contato");
  assertEquals(chamadas.length, 0);
});

Deno.test("contato: dígitos normalizados, /send/text, token da instância e id do provedor", async () => {
  const { fetcher, chamadas } = espiarFetch();
  const res = await handleZappNotify(
    requisicao({ to: "+55 (11) 98765-4321", text: "Bom dia" }),
    { supabase: clienteSemVault, fetcher },
  );
  assertEquals(res.status, 200);
  const corpo = await res.json() as { ok: boolean; canal: string; provider_message_id?: string };
  assertEquals(corpo, { ok: true, canal: "contato", provider_message_id: "PROVIDER-ID-1" });
  assertEquals(chamadas.length, 1);
  assertEquals(chamadas[0].url, `${EVOLUTION}/send/text`);
  assertEquals(chamadas[0].body, { number: "5511987654321", text: "Bom dia" });
  // A key global selecionaria OUTRA conexão na Evolution GO: o apikey tem de ser o token da instância.
  assertEquals(chamadas[0].apikey, TOKEN_INSTANCIA);
});

Deno.test("grupo de trabalho: number vai como JID @g.us", async () => {
  const { fetcher, chamadas } = espiarFetch();
  const res = await handleZappNotify(
    requisicao({ to: "120363421234567890@g.us", text: "Resumo do dia" }),
    { supabase: clienteSemVault, fetcher },
  );
  assertEquals(res.status, 200);
  const corpo = await res.json() as { canal: string };
  assertEquals(corpo.canal, "grupo");
  assertEquals(chamadas[0].body, { number: "120363421234567890@g.us", text: "Resumo do dia" });
});

Deno.test("provedor 500 → 502 e sem id", async () => {
  const { fetcher } = espiarFetch(500, { error: "boom" });
  const res = await handleZappNotify(
    requisicao({ to: "5511987654321", text: "oi" }),
    { supabase: clienteSemVault, fetcher },
  );
  assertEquals(res.status, 502);
  const texto = await res.text();
  // errorResponse (padrão do repo) esconde o detalhe em 5xx: o corpo é genérico.
  assertStringIncludes(texto, "Internal server error");
});

Deno.test("resolverDestino: contato, grupo e recusas", () => {
  assertEquals(resolverDestino("5511987654321"), { para: "5511987654321", canal: "contato" });
  assertEquals(resolverDestino("120363421234567890@g.us"), {
    para: "120363421234567890@g.us",
    canal: "grupo",
  });
  assertEquals(resolverDestino("120363421234567890-1750000000@g.us"), {
    para: "120363421234567890-1750000000@g.us",
    canal: "grupo",
  });
  assertEquals(resolverDestino("grupo@g.us"), null);
  assertEquals(resolverDestino("5511987654321@lid"), null);
  assertEquals(resolverDestino(undefined), null);
});
