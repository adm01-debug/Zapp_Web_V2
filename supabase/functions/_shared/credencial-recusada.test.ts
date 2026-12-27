import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { credenciaisNoBanco, impressaoDaChave } from "./credencial-recusada.ts";

type Banco = Pick<SupabaseClient, "from">;
type Linha = Record<string, unknown> & { key: string };
function banco(falha = false) {
  const linhas = new Map<string, Linha>();
  const erro = falha ? { message: "fora" } : null;
  const db = {
    from: () => ({
      select: () => ({ eq: (_c: string, k: string) => ({ maybeSingle: () => Promise.resolve({ data: erro ? null : linhas.get(k) ?? null, error: erro }) }) }),
      upsert: (l: Linha) => { if (!erro) linhas.set(l.key, l); return Promise.resolve({ error: erro }); },
    }),
  };
  return { linhas, credenciais: credenciaisNoBanco(() => db as unknown as Banco) };
}

Deno.test("recusa registrada tira só aquela chave, daquele serviço", async () => {
  const { credenciais, linhas } = banco();
  assertEquals(await credenciais.foraDaOrdem("elevenlabs", "a"), false);
  await credenciais.marcarRecusada("elevenlabs", "a", 401);
  assertEquals(await credenciais.foraDaOrdem("elevenlabs", "a"), true);
  assertEquals(await credenciais.foraDaOrdem("elevenlabs", "b"), false, "chave trocada volta");
  assertEquals(await credenciais.foraDaOrdem("openrouter", "a"), false);
  linhas.get("ia.credencial.elevenlabs")!.enabled = true;
  assertEquals(await credenciais.foraDaOrdem("elevenlabs", "a"), false, "ligar à mão força a volta");
});

Deno.test("o registro não guarda a chave", async () => {
  const { credenciais, linhas } = banco();
  await credenciais.marcarRecusada("elevenlabs", "segredo-inteiro", 403);
  const texto = JSON.stringify([...linhas.values()]);
  assert(!texto.includes("segredo-inteiro"));
  assertEquals((await impressaoDaChave("segredo-inteiro")).length, 12);
});

Deno.test("banco fora não tira ninguém da ordem nem lança", async () => {
  const { credenciais } = banco(true);
  await credenciais.marcarRecusada("elevenlabs", "a", 401);
  assertEquals(await credenciais.foraDaOrdem("elevenlabs", "a"), false);
});
