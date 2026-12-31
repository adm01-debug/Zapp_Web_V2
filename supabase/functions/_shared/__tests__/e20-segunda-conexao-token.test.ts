/**
 * E20 — foto de perfil e mídia fora da conexão padrão.
 *
 * `fetchProfilePictureUrl` e `getBase64FromMediaMessage` são rotas de instância:
 * sem o token da conexão o `evoFetch` responde 400 antes da rede. Prova aqui,
 * com o tradutor GO ligado, que a segunda conexão sai com a credencial dela e
 * que, sem token no Vault, nada vai à rede com a key global.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { fetchProfilePicFromApi } from "../evolution-helpers.ts";
import { persistMediaViaApi } from "../evolution-media.ts";
import type { EvolutionDbClient } from "../evolution-types.ts";
import { resetInstanceTokenCache } from "../evolution-instance-token.ts";
import { handleBatchFetchAvatars } from "../../batch-fetch-avatars/index.ts";

const EVOLUTION = "https://evolution.stub.test";
const FOTO = "https://pps.whatsapp.net/v/foto-sintetica.jpg";
const SERVICE_KEY = "service-role-sintetica";

/** Env GO com PRINCIPAL como padrão e fetch espião; devolve os `apikey` que chegaram à Evolution. */
async function comEvolution(fn: () => Promise<void>): Promise<string[]> {
  const valores: Record<string, string | undefined> = {
    EVOLUTION_API_URL: EVOLUTION,
    EVOLUTION_API_KEY: "key-global",
    EVOLUTION_INSTANCE_NAME: "PRINCIPAL",
    EVOLUTION_INSTANCE_TOKEN: "token-da-principal",
    EVOLUTION_API_FLAVOR: undefined,
  };
  const salvos = Object.keys(valores).map((k) => [k, Deno.env.get(k)] as const);
  const aplicar = (pares: ReadonlyArray<readonly [string, string | undefined]>) => {
    for (const [k, v] of pares) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  };
  aplicar(Object.entries(valores));
  resetInstanceTokenCache();
  const original = globalThis.fetch;
  const chaves: string[] = [];
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith(EVOLUTION)) {
      chaves.push(new Headers(init?.headers).get("apikey") ?? "");
      return Promise.resolve(Response.json({ data: { URL: FOTO } }));
    }
    return Promise.resolve(new Response(new Uint8Array(256), { status: 200 }));
  }) as typeof fetch;
  try {
    await fn();
    return chaves;
  } finally {
    globalThis.fetch = original;
    aplicar(salvos);
    resetInstanceTokenCache();
  }
}

/** Client em memória com um contato na conexão FILIAL (não padrão). */
function clienteFilial(token: string | null) {
  const consulta = (data: unknown) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "not", "or", "order", "limit", "in", "eq", "update"]) q[m] = () => q;
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(ok);
    return q;
  };
  return {
    rpc: (nome: string, args?: Record<string, unknown>) =>
      Promise.resolve({ data: nome === "get_instance_token" && args?.p_instance_id === "FILIAL" ? token : null, error: null }),
    from: (tabela: string) =>
      consulta(
        tabela === "whatsapp_connections"
          ? [{ id: "conn-2", instance_id: "FILIAL" }]
          : [{ id: "c1", phone: "5511999990000", name: "Cliente", avatar_url: null, whatsapp_connection_id: "conn-2" }],
      ),
    storage: {
      from: () => ({
        upload: () => Promise.resolve({ error: null }),
        getPublicUrl: (p: string) => ({ data: { publicUrl: `https://stub.test/${p}` } }),
      }),
    },
  };
}

async function varrer(token: string | null): Promise<{ chaves: string[]; updated: number }> {
  let updated = -1;
  const chaves = await comEvolution(async () => {
    const res = await handleBatchFetchAvatars(
      new Request("https://edge.invalid/functions/v1/batch-fetch-avatars", {
        method: "POST",
        headers: { authorization: `Bearer ${SERVICE_KEY}`, "x-forwarded-for": `203.0.113.${token ? 1 : 2}` },
      }),
      { supabase: clienteFilial(token), serviceKey: SERVICE_KEY },
    );
    updated = (await res.json()).updated;
  });
  return { chaves, updated };
}

Deno.test("E20: foto de perfil da segunda conexão usa o token dela", async () => {
  let foto: string | null = null;
  const chaves = await comEvolution(async () => {
    foto = await fetchProfilePicFromApi("FILIAL", "5511999990000", "token-da-filial");
  });
  assertEquals(chaves, ["token-da-filial"]);
  assertEquals(foto, FOTO);
});

Deno.test("E20: avatares em lote da segunda conexão usam o token dela", async () => {
  assertEquals(await varrer("token-da-filial"), { chaves: ["token-da-filial"], updated: 1 });
});

Deno.test("E20: avatares em lote sem token no Vault não vão à rede com a key global", async () => {
  assertEquals(await varrer(null), { chaves: [], updated: 0 });
});

async function baixarMidia(token: string | null): Promise<string[]> {
  return await comEvolution(async () => {
    await persistMediaViaApi(
      clienteFilial(token) as unknown as EvolutionDbClient,
      "FILIAL",
      { key: { id: "MSG1", remoteJid: "5511999990000@s.whatsapp.net", fromMe: false }, message: { imageMessage: { mimetype: "image/jpeg" } } },
      "image",
      "MSG1",
    );
  });
}

Deno.test("E20: mídia recebida na segunda conexão é baixada com o token dela", async () => {
  assertEquals(await baixarMidia("token-da-filial"), ["token-da-filial"]);
});

Deno.test("E20: mídia sem token no Vault não vai à rede com a key global", async () => {
  assertEquals(await baixarMidia(null), []);
});
