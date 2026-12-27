import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { retomarParados } from "./retomada.ts";

type Msg = {
  id: string; media_url: string | null; transcription_status: string; transcription: string | null;
  message_type: string; sender: string; created_at: string; updated_at: string;
};
type Linha = Record<string, unknown>;
type Dia = { feitas: number; com_texto: number; segundos: number; usd: number };
const AGORA = Date.parse("2026-12-27T15:00:00Z");
const antigo = (id: string, mais: Partial<Msg> = {}): Msg => ({
  id, media_url: `https://x/${id}.ogg`, transcription_status: "unavailable", transcription: null,
  message_type: "audio", sender: "contact", created_at: "2026-12-10T10:00:00.000Z", updated_at: "2026-12-10T10:00:00.000Z", ...mais,
});
const antigos = (...ids: string[]) => ids.map((id) => antigo(id));
const ligada = (metadata: Linha = {}): Linha => ({ key: "ia.transcricao.retomada", enabled: true, updated_at: "t0", metadata });
const meta = (flag: Linha) => flag.metadata as Linha;
const dias = (flag: Linha) => meta(flag).dias as Record<string, Dia>;
const gasto = (flag: Linha) => Object.values(dias(flag)).reduce((t, d) => t + d.usd, 0);

/** Banco em memória com só o que a retomada usa: filtros, faixa, contagem e gravação condicionada. */
function mundo(msgs: Msg[], flag: Linha | null) {
  const linhas: Record<string, Linha[]> = { messages: msgs as never, feature_flags: flag ? [flag] : [], warroom_alerts: [] };
  const from = (tabela: string) => {
    const filtros: ((l: Linha) => boolean)[] = [];
    let mudar: Linha | null = null, faixa: [number, number] | null = null, contar = false;
    const rodar = () => {
      let r = linhas[tabela].filter((l) => filtros.every((f) => f(l)));
      if (mudar) for (const l of r) Object.assign(l, structuredClone(mudar));
      const count = contar ? r.length : null;
      if (faixa) r = r.slice(faixa[0], faixa[1] + 1);
      return { data: r.map((l) => structuredClone(l)), count, error: null };
    };
    const filtro = (f: (l: Linha) => boolean) => { filtros.push(f); return q; };
    const q: Record<string, unknown> = {
      select: (_c: string, o?: { count?: string }) => { contar = !!o?.count; return q; },
      update: (v: Linha) => { mudar = v; return q; },
      insert: (v: Linha) => {
        const repetido = linhas[tabela].some((l) => l.dedupe_key === v.dedupe_key);
        if (!repetido) linhas[tabela].push(v);
        return Promise.resolve({ error: repetido ? { code: "23505" } : null });
      },
      eq: (c: string, v: unknown) => filtro((l) => l[c] === v),
      is: (c: string, v: unknown) => filtro((l) => l[c] === v),
      in: (c: string, v: unknown[]) => filtro((l) => v.includes(l[c])),
      lt: (c: string, v: string) => filtro((l) => String(l[c]) < v),
      gte: (c: string, v: string) => filtro((l) => String(l[c]) >= v),
      not: (c: string, _o: string, v: unknown) => filtro((l) => l[c] !== v),
      order: () => q,
      range: (a: number, b: number) => { faixa = [a, b]; return q; },
      maybeSingle: () => Promise.resolve({ data: rodar().data[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve(rodar()).then(ok),
    };
    return q;
  };
  return { db: { from } as unknown as Pick<SupabaseClient, "from">, avisos: linhas.warroom_alerts };
}

type Resposta = { http: number | null; segundos: number | null; estado?: string; texto?: string };
function rodada(msgs: Msg[], flag: Linha | null, responder: (id: string) => Resposta = () => ({ http: 200, segundos: 36 })) {
  const pedidos: string[] = [];
  const { db, avisos } = mundo(msgs, flag);
  let relogio = AGORA;
  const transcrever = ({ messageId }: { messageId: string }) => {
    pedidos.push(messageId);
    const { estado, texto = "segredo do cliente", ...r } = responder(messageId);
    const msg = msgs.find((m) => m.id === messageId)!;
    if (r.http === 200) Object.assign(msg, { transcription: texto, transcription_status: "completed" });
    else if (estado) msg.transcription_status = estado;
    return Promise.resolve(r);
  };
  const puxar = () => retomarParados({ db, transcrever, agora: () => relogio, sorteio: () => 0 });
  return { pedidos, avisos, puxar, titulos: () => avisos.map((a) => a.title), passar: (ms: number) => { relogio += ms; } };
}
const UM_DIA = 24 * 3_600_000;

Deno.test("desligada ou sem registro: não gasta nada", async () => {
  for (const flag of [null, { ...ligada(), enabled: false }]) {
    const r = rodada(antigos("a"), flag);
    assertEquals(await r.puxar(), 0);
    assertEquals(r.pedidos, []);
  }
});

Deno.test("volta aos poucos, até o teto do dia, e recomeça no dia seguinte", async () => {
  const r = rodada(antigos("a", "b", "c", "d", "e"), ligada({ por_dia: 3, por_vez: 2 }));
  assertEquals([await r.puxar(), await r.puxar(), await r.puxar()], [2, 1, 0]);
  assertEquals(r.pedidos, ["a", "b", "c"]);
  r.passar(UM_DIA);
  assertEquals(await r.puxar(), 2);
});

Deno.test("só recebidos de cliente, com arquivo e sem texto; os que falharam entram", async () => {
  const r = rodada([
    antigo("da-empresa", { sender: "agent" }),
    antigo("barrado", { transcription_status: "rejected" }),
    antigo("esperando", { transcription_status: "pending" }),
    antigo("sem-arquivo", { media_url: null }),
    antigo("com-texto", { transcription: "já tem" }),
    antigo("falhou", { transcription_status: "failed" }),
    antigo("indisponivel"),
  ], ligada());
  assertEquals(await r.puxar(), 2);
  assertEquals(r.pedidos, ["falhou", "indisponivel"]);
});

Deno.test("áudio novo chegando passa na frente", async () => {
  const novo = antigo("novo", { transcription_status: "processing", created_at: new Date(AGORA - 5_000).toISOString(), updated_at: new Date(AGORA - 5_000).toISOString() });
  const r = rodada([...antigos("a", "b"), novo], ligada());
  assertEquals(await r.puxar(), 0);
  assertEquals(r.pedidos, []);
  Object.assign(novo, { transcription_status: "completed", transcription: "oi" });
  assertEquals(await r.puxar(), 2, "a vez foi devolvida e a rodada seguinte anda");
});

Deno.test("dois áudios chegando juntos: só uma retomada anda, e nada se repete", async () => {
  const r = rodada(antigos("a", "b", "c"), ligada({ por_vez: 2 }));
  assertEquals((await Promise.all([r.puxar(), r.puxar()])).sort(), [0, 2]);
  assertEquals(r.pedidos, ["a", "b"]);
});

Deno.test("trava de gasto: chegou no teto, para, desliga e avisa uma vez", async () => {
  // 1 hora por áudio a US$ 0,10: o teto de US$ 0,25 fecha no terceiro.
  const flag = ligada({ teto_usd: 0.25, usd_por_hora: 0.1 });
  const r = rodada(antigos("a", "b", "c", "d", "e"), flag, () => ({ http: 200, segundos: 3600 }));
  assertEquals(await r.puxar(), 3);
  assertEquals(flag.enabled, false);
  assertEquals(r.titulos(), ["Áudios antigos: teto de US$ 0.25 atingido"]);
  flag.enabled = true;
  assertEquals(await r.puxar(), 0, "religar sem subir o teto não gasta");
  assertEquals(r.avisos.length, 1);
});

Deno.test("prova dos primeiros: para no número pedido e só segue quando religam sem o limite", async () => {
  const flag = ligada({ parar_em: 3, por_vez: 2 });
  const r = rodada(antigos("a", "b", "c", "d"), flag);
  assertEquals([await r.puxar(), await r.puxar(), await r.puxar()], [2, 1, 0]);
  assertEquals(flag.enabled, false);
  assertEquals(r.titulos(), ["Áudios antigos: prova de 3 áudios concluída"]);
  assert(String(r.avisos[0].message).includes("3 áudios antigos refeitos, 2 minutos, US$ 0.00; 0 ficaram sem texto."), String(r.avisos[0].message));
  flag.enabled = true;
  delete meta(flag).parar_em;
  assertEquals(await r.puxar(), 1);
});

Deno.test("sem configuração: teto de US$ 4 no total e 500 por dia", async () => {
  const com = (dia: string, feitas: number, usd: number) => ligada({ dias: { [dia]: { feitas, com_texto: feitas, segundos: 0, usd } } });
  assertEquals(await rodada(antigos("a"), com("2026-12-20", 100, 4)).puxar(), 0);
  assertEquals(await rodada(antigos("a"), com("2026-12-27", 500, 1)).puxar(), 0);
  assertEquals(await rodada(antigos("a"), com("2026-12-27", 499, 3.9)).puxar(), 1);
});

Deno.test("relatório por dia: quantos, minutos, dólares e sem texto, sem conteúdo", async () => {
  const flag = ligada({ por_vez: 1 });
  const r = rodada(antigos("a", "b"), flag, (id) => id === "a" ? { http: 200, segundos: 3600 } : { http: 422, segundos: null, estado: "rejected" });
  await r.puxar();
  await r.puxar();
  assertEquals(dias(flag)["2026-12-27"], { feitas: 2, com_texto: 1, segundos: 3660, usd: 0.117933 }, "a chamada que falhou também conta");
  assertEquals(r.avisos.length, 0, "o resumo sai no dia seguinte");
  r.passar(UM_DIA);
  await r.puxar();
  await r.puxar();
  assertEquals(r.titulos(), ["Áudios antigos: resumo de 27/12/2026"]);
  assertEquals(r.avisos[0].message, "2 áudios antigos refeitos, 61 minutos, US$ 0.12; 1 ficaram sem texto.");
  assert(!JSON.stringify([r.avisos, flag]).includes("segredo do cliente"));
});

Deno.test("serviço falhou: para a rodada; o áudio que falha 3 vezes sai da busca", async () => {
  const msgs = antigos("ruim", "bom");
  const flag = ligada();
  const r = rodada(msgs, flag, (id) => id === "ruim" ? { http: 502, segundos: null } : { http: 200, segundos: 5 });
  assertEquals([await r.puxar(), await r.puxar()], [0, 0]);
  assertEquals(r.pedidos, ["ruim", "ruim"], "parou no primeiro em cada rodada");
  assertEquals([msgs[0].transcription_status, meta(flag).falhas], ["failed", { ruim: 2 }]);
  assertEquals([await r.puxar(), await r.puxar()], [0, 1], "na terceira ele sai, e a rodada seguinte anda");
  assertEquals([msgs[0].transcription_status, meta(flag).falhas], ["rejected", {}]);
});

Deno.test("nenhum serviço na ordem: para sem culpar o áudio", async () => {
  const msgs = antigos("a");
  const flag = ligada();
  const r = rodada(msgs, flag, () => ({ http: 500, segundos: null, estado: "unavailable" }));
  for (let i = 0; i < 4; i++) await r.puxar();
  assertEquals([msgs[0].transcription_status, meta(flag).falhas], ["unavailable", {}]);
});

Deno.test("arquivo que o serviço recusa sai da fila, e os outros seguem", async () => {
  const msgs = antigos("sem-arquivo", "recusado", "bom");
  const r = rodada(msgs, ligada(), (id) => {
    if (id === "sem-arquivo") return { http: 400, segundos: null };
    return id === "recusado" ? { http: 422, segundos: null, estado: "rejected" } : { http: 200, segundos: 5 };
  });
  assertEquals(await r.puxar(), 1);
  assertEquals(msgs.map((m) => m.transcription_status), ["rejected", "rejected", "completed"]);
});

Deno.test("áudio sem fala: não volta, e o relatório conta como sem texto", async () => {
  const flag = ligada();
  const r = rodada(antigos("mudo", "bom"), flag, (id) => ({ http: 200, segundos: 5, texto: id === "mudo" ? "" : "oi" }));
  assertEquals([await r.puxar(), await r.puxar()], [1, 0]);
  assertEquals([dias(flag)["2026-12-27"].feitas, dias(flag)["2026-12-27"].com_texto], [2, 1]);
});

Deno.test("limite mudado no meio da rodada vale na hora e não é desfeito", async () => {
  const flag = ligada({ teto_usd: 4 });
  const r = rodada(antigos("a", "b", "c"), flag, () => { meta(flag).teto_usd = 0.2; return { http: 200, segundos: 3600 }; });
  assertEquals(await r.puxar(), 2, "US$ 0,116 por áudio: o segundo passa de US$ 0,20");
  assertEquals([meta(flag).teto_usd, flag.enabled, r.titulos()], [0.2, false, ["Áudios antigos: teto de US$ 0.20 atingido"]]);
});

Deno.test("áudio preso em andamento por queda da função volta; o que está mesmo em andamento, não", async () => {
  const msgs = [
    antigo("preso", { transcription_status: "processing", updated_at: new Date(AGORA - 11 * 60_000).toISOString() }),
    antigo("andando", { transcription_status: "processing", updated_at: new Date(AGORA - 60_000).toISOString() }),
  ];
  const r = rodada(msgs, ligada());
  assertEquals(await r.puxar(), 1);
  assertEquals([r.pedidos, msgs[1].transcription_status], [["preso"], "processing"]);
});

Deno.test("desligaram no meio: para no áudio seguinte e o gasto fica gravado", async () => {
  const flag = ligada();
  const r = rodada(antigos("a", "b"), flag, () => { flag.enabled = false; return { http: 200, segundos: 3600 }; });
  assertEquals(await r.puxar(), 1);
  assertEquals(r.pedidos, ["a"]);
  assertEquals([flag.enabled, gasto(flag)], [false, 0.116]);
});
