import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { type Deps, handleVigiaSistemas } from "./index.ts";
import { decidir, type Estado, type Leitura, lerCorpo, type Sistema } from "./regra.ts";

const FIN: Sistema = { nome: "finance", rotulo: "Finance", url: "https://finance.test/health", graves: ["agendador"] };
const DIA = new Date("2026-12-28T15:23:00Z"); // 12h23 em São Paulo
const MADRUGADA = new Date("2026-12-28T06:23:00Z"); // 3h23
const horas = (n: number, base = DIA) => new Date(base.getTime() - n * 3_600_000).toISOString();
const ok = (rotinas: unknown[], agora = DIA): Leitura => lerCorpo({ status: "degraded", agora: agora.toISOString(), rotinas });
const rotina = (nome: string, ultima_boa: string | null, extra = {}) => ({ nome, limite_minutos: 90, pausada: false, ultima_boa, ...extra });
const est = (problema: string, extra: Partial<Estado> = {}): Estado =>
  ({ problema, sem_ronda_desde: null, aberto_em: null, ultimo_aviso_em: null, avisos: 0, ...extra });
const nomes = (l: { problema: string }[]) => l.map((p) => p.problema);

Deno.test("tudo em dia: silêncio, mesmo com status degraded", () => {
  const d = decidir(FIN, ok([rotina("agendador", horas(0)), rotina("vigia_interno", horas(1))]), [], DIA);
  assertEquals([d.abertos.length, d.avisar.length, d.voltaram.length], [0, 0, 0]);
});

Deno.test("sem agora e rotinas ainda não foi ligado: silêncio", () => {
  assertEquals(lerCorpo({ status: "ok" }), { tipo: "nao_ligado" });
  assertEquals(decidir(FIN, { tipo: "nao_ligado" }, [], DIA).avisar, []);
});

Deno.test("resposta torta conta como fora do ar, não como em dia", () => {
  assertEquals(lerCorpo({ agora: "ontem", rotinas: [] }).tipo, "fora");
  assertEquals(lerCorpo({ agora: DIA.toISOString(), rotinas: [{ nome: "x" }] }).tipo, "fora");
});

Deno.test("rotina além do limite avisa; o relógio é o do Finance", () => {
  const l = lerCorpo({ agora: horas(5), rotinas: [rotina("agendador", horas(6))] });
  assertEquals(decidir(FIN, l, [], DIA).abertos, [], "1h de atraso no relógio dele está no limite");
  assertEquals(nomes(decidir(FIN, ok([rotina("agendador", horas(2))]), [], DIA).avisar), ["agendador"]);
});

Deno.test("de madrugada avisa o grave e guarda o resto para as 7h", () => {
  const l = ok([rotina("agendador", horas(9, MADRUGADA)), rotina("vigia_interno", horas(9, MADRUGADA))], MADRUGADA);
  const d = decidir(FIN, l, [], MADRUGADA);
  assertEquals([nomes(d.abertos), nomes(d.avisar)], [["agendador", "vigia_interno"], ["agendador"]]);
  const manha = new Date("2026-12-28T10:23:00Z");
  const d2 = decidir(FIN, ok([rotina("agendador", horas(0, manha)), rotina("vigia_interno", horas(9, manha))], manha), [est("vigia_interno", { aberto_em: horas(4, manha) })], manha);
  assertEquals(nomes(d2.avisar), ["vigia_interno"]);
  assertEquals(nomes(decidir(FIN, { tipo: "fora", motivo: "HTTP 503" }, [], MADRUGADA).avisar), ["fora_do_ar"]);
});

Deno.test("não repete na hora seguinte; repete em 24 h o grave e em 7 dias o resto", () => {
  const l = ok([rotina("agendador", horas(30)), rotina("vigia_interno", horas(30))]);
  const aviso = (h: number) => [est("agendador", { aberto_em: horas(40), ultimo_aviso_em: horas(h) }), est("vigia_interno", { aberto_em: horas(40), ultimo_aviso_em: horas(h) })];
  assertEquals(decidir(FIN, l, aviso(1), DIA).avisar, []);
  assertEquals(nomes(decidir(FIN, l, aviso(24), DIA).avisar), ["agendador"]);
  assertEquals(nomes(decidir(FIN, l, aviso(24 * 7), DIA).avisar), ["agendador", "vigia_interno"]);
});

Deno.test("nunca rodou: espera um dia; tentou e nunca deu certo: avisa já", () => {
  const nova = ok([rotina("vigia_interno", null, { ultima_tentativa: null })]);
  assertEquals([decidir(FIN, nova, [], DIA).semRonda, decidir(FIN, nova, [], DIA).avisar], [["vigia_interno"], []]);
  assertEquals(nomes(decidir(FIN, nova, [est("vigia_interno", { sem_ronda_desde: horas(24) })], DIA).avisar), ["vigia_interno"]);
  assertEquals(nomes(decidir(FIN, ok([rotina("vigia_interno", null, { ultima_tentativa: horas(1) })]), [], DIA).avisar), ["vigia_interno"]);
});

Deno.test("voltou: avisa uma vez; pausada de propósito fecha calada; fora do ar não fecha rotina", () => {
  const aberto = [est("agendador", { aberto_em: horas(3), ultimo_aviso_em: horas(3) })];
  assertEquals(decidir(FIN, ok([rotina("agendador", horas(0))]), aberto, DIA).voltaram, ["agendador"]);
  const p = decidir(FIN, ok([rotina("agendador", horas(9), { pausada: true })]), aberto, DIA);
  assertEquals([p.voltaram, p.fechar, p.avisar], [[], ["agendador"], []]);
  const f = decidir(FIN, { tipo: "fora", motivo: "sem conexão" }, aberto, DIA);
  assertEquals([f.voltaram, f.fechar], [[], []]);
});

// ── A função inteira, com banco e rede de mentira ──
type Linha = Record<string, unknown> & { problema: string };
function mundo(corpo: () => Response, opcoes: { email?: number; chat?: string } = {}) {
  const linhas = new Map<string, Linha>();
  const chats: Record<string, unknown>[] = [];
  const emails: { chave: string | null; corpo: { to: string[]; subject: string } }[] = [];
  let consultas = 0;
  const conf = { email: opcoes.email ?? 200, chat: opcoes.chat ?? "entregue", agora: DIA };
  const db = {
    from: () => ({
      select: () => ({ eq: () => Promise.resolve({ data: [...linhas.values()].map((l) => ({ ...l })), error: null }) }),
      upsert: (l: Linha) => {
        const vazio = { sem_ronda_desde: null, aberto_em: null, ultimo_aviso_em: null, avisos: 0, chat_ok: false, email_ok: false, pendente_chave: null, pendente_titulo: null, pendente_texto: null };
        linhas.set(l.problema, { ...vazio, ...linhas.get(l.problema), ...l });
        return Promise.resolve({ error: null });
      },
    }),
    rpc: (nome: string, args: Record<string, unknown>) => {
      if (nome === "get_vigia_sistemas_cron_secret") return Promise.resolve({ data: "segredo-de-teste", error: null });
      chats.push(args);
      return Promise.resolve({ data: { resultado: conf.chat }, error: null });
    },
  };
  const buscar = ((url: string | URL | Request, init?: RequestInit) => {
    if (String(url).includes("resend.com")) {
      emails.push({ chave: new Headers(init?.headers).get("Idempotency-Key"), corpo: JSON.parse(String(init?.body)) });
      return Promise.resolve(new Response("{}", { status: conf.email }));
    }
    consultas += 1;
    return Promise.resolve(corpo());
  }) as typeof fetch;
  const deps = (): Deps => ({
    supabase: db as unknown as Pick<SupabaseClient, "from" | "rpc">, fetch: buscar, agora: () => conf.agora,
    esperar: () => Promise.resolve(), resendKey: "re_teste", sistemas: [FIN],
  });
  const ronda = (segredo = "segredo-de-teste") =>
    handleVigiaSistemas(new Request("https://zapp.test/vigia-sistemas", { method: "POST", headers: { "x-cron-secret": segredo } }), deps());
  return { linhas, chats, emails, conf, ronda, consultas: () => consultas };
}

Deno.test("sem o segredo do agendamento ninguém chama", async () => {
  const m = mundo(() => new Response("x", { status: 503 }));
  assertEquals((await m.ronda("outro")).status, 401);
  assertEquals(m.consultas(), 0);
});

Deno.test("fora do ar: tenta 3 vezes, avisa nos dois canais uma vez, e avisa a volta", async () => {
  let no_ar = false;
  const m = mundo(() => no_ar ? Response.json({ agora: DIA.toISOString(), rotinas: [rotina("agendador", horas(0))] }) : new Response("x", { status: 503 }));
  assertEquals((await m.ronda()).status, 200);
  assertEquals([m.consultas(), m.chats.length, m.emails.length], [3, 1, 1]);
  assertEquals([m.chats[0].p_titulo, m.chats[0].p_email], ["Finance fora do ar", "ti@promobrindes.com.br"]);
  assertEquals(m.emails[0].corpo.to, ["ti@promobrindes.com.br"]);
  await m.ronda();
  assertEquals([m.chats.length, m.emails.length], [1, 1], "a ronda seguinte não repete");
  no_ar = true;
  m.conf.agora = new Date(DIA.getTime() + 3_600_000);
  await m.ronda();
  assertEquals(m.chats[1].p_titulo, "Finance voltou a responder");
  await m.ronda();
  assertEquals(m.chats.length, 2);
});

Deno.test("e-mail falhou: a ronda seguinte tenta só o e-mail, com a mesma chave", async () => {
  const m = mundo(() => new Response("x", { status: 503 }), { email: 500 });
  await m.ronda();
  assert(m.linhas.get("fora_do_ar")?.pendente_chave);
  m.conf.email = 200;
  m.conf.agora = new Date(DIA.getTime() + 3_600_000);
  await m.ronda();
  assertEquals([m.chats.length, m.emails.length], [1, 2]);
  assertEquals(m.emails[0].chave, m.emails[1].chave);
  assertEquals(m.linhas.get("fora_do_ar")?.pendente_chave, null);
  await m.ronda();
  assertEquals(m.emails.length, 2);
});

Deno.test("chat e e-mail falham juntos: a ronda responde erro; com um dos dois, não", async () => {
  const m = mundo(() => new Response("x", { status: 503 }), { email: 500, chat: "sem_destinatario" });
  assertEquals((await m.ronda()).status, 500);
  const so_chat = mundo(() => new Response("x", { status: 503 }), { email: 500 });
  assertEquals((await so_chat.ronda()).status, 200);
});

Deno.test("resposta sem as rotinas: silêncio antes da primeira leitura boa, aviso depois dela", async () => {
  let corpo: unknown = { status: "ok" };
  const m = mundo(() => Response.json(corpo));
  await m.ronda();
  assertEquals(m.chats.length, 0);
  corpo = { agora: DIA.toISOString(), rotinas: [rotina("agendador", horas(0))] };
  await m.ronda();
  corpo = { status: "ok" };
  await m.ronda();
  assertEquals(m.chats.map((c) => c.p_titulo), ["Finance fora do ar"]);
});
