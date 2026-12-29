import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { classificarRecusa, impressaoDaChave, prazoFora, servicosForaNoBanco } from "./servico-fora.ts";

const HORA = 3_600_000;
type Linha = Record<string, unknown> & { metadata: Record<string, unknown> };
type Aviso = { title: string; message: string; dedupe_key: string | null };

function banco(falha = false) {
  const flags = new Map<string, Linha>();
  const avisos: Aviso[] = [];
  const erro = falha ? { message: "fora" } : null;
  let relogio = Date.parse("2026-12-27T12:00:00Z");
  const db = {
    from: (tabela: string) => ({
      select: () => ({ eq: (_c: string, k: string) => ({ maybeSingle: () => Promise.resolve({ data: erro ? null : flags.get(k) ?? null, error: erro }) }) }),
      upsert: (l: Linha & { key: string }) => { if (!erro) flags.set(l.key, l); return Promise.resolve({ error: erro }); },
      insert: (a: Aviso) => {
        if (erro) return Promise.resolve({ error: erro });
        if (avisos.some((x) => x.dedupe_key === a.dedupe_key)) return Promise.resolve({ error: { code: "23505", message: "repetido" } });
        avisos.push({ ...a });
        return Promise.resolve({ error: null });
      },
      update: (v: Record<string, unknown>) => ({
        eq: (_c: string, k: string) => { if (tabela === "feature_flags") Object.assign(flags.get(k)!, v); return Promise.resolve({ error: erro }); },
        like: (_c: string, p: string) => {
          for (const a of avisos) if (a.dedupe_key?.startsWith(p.replace("%", ""))) a.dedupe_key = null;
          return Promise.resolve({ error: erro });
        },
      }),
    }),
  } as unknown as Pick<SupabaseClient, "from">;
  // Uma instância por áudio, como na função.
  const novo = () => servicosForaNoBanco(db, () => relogio);
  return { flags, avisos, novo, passar: (ms: number) => { relogio += ms; } };
}

Deno.test("o motivo vem do corpo da recusa, não só do código", () => {
  const cota = '{"detail":{"type":"invalid_request","code":"quota_exceeded","message":"This request exceeds your API key (x) quota of 0."}}';
  assertEquals(classificarRecusa("elevenlabs", 401, cota), "credito", "resposta real de 21/12");
  assertEquals(classificarRecusa("elevenlabs", 401, '{"detail":{"status":"invalid_api_key","message":"Invalid API key"}}'), "chave");
  assertEquals(classificarRecusa("elevenlabs", 401, '{"detail":{"status":"missing_permissions"}}'), "acesso");
  assertEquals(classificarRecusa("openrouter", 401, '{"error":{"message":"User not found.","code":401}}'), "chave", "resposta real de 21/12");
  assertEquals(classificarRecusa("openrouter", 403, '{"error":{"message":"Key limit exceeded (monthly limit)","code":403}}'), "credito");
  assertEquals(classificarRecusa("openrouter", 403, '{"error":{"message":"Your input was flagged by moderation","code":403}}'), "conteudo");
  for (const m of ["Request blocked by content filter", "Prompt injection detected by guardrail"]) {
    assertEquals(classificarRecusa("openrouter", 403, JSON.stringify({ error: { message: m, code: 403 } })), "conteudo", m);
  }
  assertEquals(classificarRecusa("openrouter", 403, '{"error":{"message":"This model is not available in your region"}}'), "acesso");
  assertEquals(classificarRecusa("deepseek", 402, "Insufficient Balance"), "credito");
  assertEquals(classificarRecusa("deepseek", 401, ""), "chave");
  for (const http of [400, 429, 500, null]) assertEquals(classificarRecusa("openrouter", http, "invalid_api_key"), null);
});

Deno.test("chave recusada: fora até trocar, sem prazo", async () => {
  const b = banco();
  await b.novo().recusou("openrouter", "a", "chave", 401);
  b.passar(365 * 24 * HORA);
  assertEquals(await b.novo().fora("openrouter", "a"), "chave");
  assertEquals(await b.novo().fora("openrouter", "b"), null, "chave trocada volta");
  assertEquals(await b.novo().fora("elevenlabs", "a"), null, "só aquele serviço");
  b.flags.get("ia.servico.openrouter")!.enabled = true;
  assertEquals(await b.novo().fora("openrouter", "a"), null, "ligar à mão força a volta");
});

Deno.test("sem crédito: volta a tentar em 1 h, e o prazo dobra até 1 dia", async () => {
  assertEquals([1, 2, 3, 4, 5, 6, 40].map((n) => prazoFora(n) / HORA), [1, 2, 4, 8, 16, 24, 24]);
  const b = banco();
  await b.novo().recusou("elevenlabs", "a", "credito", 401);
  assertEquals(await b.novo().fora("elevenlabs", "a"), "credito");
  b.passar(HORA);
  const segundo = b.novo();
  assertEquals(await segundo.fora("elevenlabs", "a"), null, "venceu: tenta de novo com a mesma chave");
  await segundo.recusou("elevenlabs", "a", "credito", 401);
  b.passar(HORA);
  assertEquals(await b.novo().fora("elevenlabs", "a"), "credito", "agora são 2 h");
  b.passar(HORA);
  assertEquals(await b.novo().fora("elevenlabs", "a"), null);
});

Deno.test("um aviso por motivo; depois que o serviço volta, uma recusa nova avisa de novo", async () => {
  const b = banco();
  await b.novo().recusou("elevenlabs", "a", "credito", 401);
  await b.novo().recusou("elevenlabs", "a", "credito", 401);
  assertEquals(b.avisos.map((a) => a.title), ["ElevenLabs: sem crédito"]);
  await b.novo().recusou("elevenlabs", "a", "chave", 401);
  assertEquals(b.avisos.length, 2, "motivo diferente avisa");

  const voltou = b.novo();
  await voltou.fora("elevenlabs", "a");
  await voltou.atendeu("elevenlabs");
  assertEquals(b.flags.get("ia.servico.elevenlabs")!.enabled, true);
  await b.novo().recusou("elevenlabs", "a", "credito", 401);
  assertEquals(b.avisos.length, 3);
  const m = b.flags.get("ia.servico.elevenlabs")!.metadata;
  assertEquals(m.tentativas, 1, "o prazo recomeça");
});

Deno.test("nem o registro nem o aviso guardam a chave", async () => {
  const b = banco();
  await b.novo().recusou("elevenlabs", "segredo-inteiro", "chave", 401);
  assert(!JSON.stringify([...b.flags.values(), ...b.avisos]).includes("segredo-inteiro"));
  assertEquals((await impressaoDaChave("segredo-inteiro")).length, 12);
});

Deno.test("banco fora: não tira ninguém da ordem nem lança", async () => {
  const s = banco(true).novo();
  await s.recusou("elevenlabs", "a", "credito", 401);
  assertEquals(await s.fora("elevenlabs", "a"), null);
  await s.atendeu("elevenlabs");
});
