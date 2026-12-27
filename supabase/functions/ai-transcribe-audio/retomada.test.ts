import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { retomarParados } from "./retomada.ts";

type Msg = { id: string; media_url: string | null; transcription_status: string; transcription: string | null; message_type: string };
const parado = (id: string): Msg => ({ id, media_url: `https://x/${id}.ogg`, transcription_status: "unavailable", transcription: null, message_type: "audio" });

/** Banco em memória com só o que a retomada usa: filtros, faixa, contagem e gravação condicionada. */
function mundo(msgs: Msg[], flag: Record<string, unknown> | null) {
  const linhas: Record<string, Record<string, unknown>[]> = { messages: msgs as never, feature_flags: flag ? [flag] : [] };
  const from = (tabela: string) => {
    const filtros: ((l: Record<string, unknown>) => boolean)[] = [];
    let mudar: Record<string, unknown> | null = null, faixa: [number, number] | null = null, contar = false;
    const rodar = () => {
      let r = linhas[tabela].filter((l) => filtros.every((f) => f(l)));
      if (mudar) for (const l of r) Object.assign(l, mudar);
      const count = contar ? r.length : null;
      if (faixa) r = r.slice(faixa[0], faixa[1] + 1);
      return { data: r.map((l) => ({ ...l })), count, error: null };
    };
    const q: Record<string, unknown> = {
      select: (_c: string, o?: { count?: string }) => { contar = !!o?.count; return q; },
      update: (v: Record<string, unknown>) => { mudar = v; return q; },
      eq: (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q; },
      is: (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q; },
      not: (c: string, _o: string, v: unknown) => { filtros.push((l) => l[c] !== v); return q; },
      order: () => q,
      range: (a: number, b: number) => { faixa = [a, b]; return q; },
      maybeSingle: () => Promise.resolve({ data: rodar().data[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve(rodar()).then(ok),
    };
    return q;
  };
  return { from } as unknown as Pick<SupabaseClient, "from">;
}
const ligada = (metadata: Record<string, unknown> = {}) => ({ key: "ia.transcricao.retomada", enabled: true, updated_at: "t0", metadata });
const agora = () => new Date("2026-12-27T15:00:00Z");

function rodada(msgs: Msg[], flag: Record<string, unknown> | null, ok = true) {
  const pedidos: string[] = [];
  const db = mundo(msgs, flag);
  const transcrever = ({ messageId }: { messageId: string }) => {
    pedidos.push(messageId);
    if (ok) Object.assign(msgs.find((m) => m.id === messageId)!, { transcription: "oi", transcription_status: "completed" });
    return Promise.resolve(ok);
  };
  return { pedidos, puxar: () => retomarParados({ db, transcrever, agora, sorteio: () => 0 }) };
}

Deno.test("desligada ou sem registro: não gasta nada", async () => {
  for (const flag of [null, { ...ligada(), enabled: false }]) {
    const r = rodada([parado("a")], flag);
    assertEquals(await r.puxar(), 0);
    assertEquals(r.pedidos, []);
  }
});

Deno.test("volta aos poucos, até o teto do dia, e recomeça no dia seguinte", async () => {
  const flag = ligada({ por_dia: 3, por_vez: 2 });
  const r = rodada(["a", "b", "c", "d", "e"].map(parado), flag);
  assertEquals([await r.puxar(), await r.puxar(), await r.puxar()], [2, 1, 0]);
  assertEquals(r.pedidos, ["a", "b", "c"]);
  (flag.metadata as Record<string, unknown>).dia = "2026-12-26";
  assertEquals(await r.puxar(), 2);
});

Deno.test("só pega áudio parado, com arquivo e sem texto", async () => {
  const r = rodada([
    { ...parado("falhou"), transcription_status: "failed" },
    { ...parado("barrado"), transcription_status: "rejected" },
    { ...parado("sem-arquivo"), media_url: null },
    { ...parado("com-texto"), transcription: "já tem" },
    parado("bom"),
  ], ligada());
  assertEquals(await r.puxar(), 1);
  assertEquals(r.pedidos, ["bom"]);
});

Deno.test("dois áudios chegando juntos: só uma retomada anda", async () => {
  const r = rodada(["a", "b", "c", "d"].map(parado), ligada());
  const juntas = await Promise.all([r.puxar(), r.puxar()]);
  assertEquals(juntas.sort(), [0, 2]);
  assertEquals(r.pedidos.length, 2);
});

Deno.test("retomada que falha não deixa a mensagem presa em andamento", async () => {
  const msgs = [parado("a")];
  const r = rodada(msgs, ligada(), false);
  assertEquals(await r.puxar(), 0);
  assertEquals(msgs[0].transcription_status, "failed");
});
