/**
 * Contrato do gate e do endereco do canal. Sem rede e sem banco: o que importa
 * aqui e que a edge nunca vire relay aberto de WhatsApp e que numero invalido
 * nao chegue na Evolution.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  authorize,
  destinationFor,
  instanceByConnectionFor,
  isDeliverableNumber,
  jidsFromPayload,
  mirrorRowFrom,
  parseAudience,
  parseProject,
  resolveInstance,
  sendThroughTransport,
} from "./index.ts";

const SECRET = "s".repeat(32);
const SERVICE = "k".repeat(40);

function reqWith(headers: Record<string, string>): Request {
  return new Request("https://x.test/functions/v1/external-send-message", {
    method: "POST",
    headers,
  });
}

Deno.test("sem segredo configurado a edge falha fechada (503)", () => {
  const result = authorize(reqWith({}), []);
  assertEquals(result.ok, false);
  if (!result.ok) assertEquals(result.status, 503);
});

Deno.test("segredo curto nao autoriza nada", () => {
  const result = authorize(reqWith({ "x-cron-secret": "abc" }), ["abc"]);
  assertEquals(result.ok, false);
});

Deno.test("segredo correto autoriza e segredo errado nao", () => {
  const ok = authorize(reqWith({ "x-cron-secret": SECRET }), [SECRET]);
  assertEquals(ok.ok, true);

  const wrong = authorize(reqWith({ "x-cron-secret": "x".repeat(32) }), [SECRET]);
  assertEquals(wrong.ok, false);
  if (!wrong.ok) assertEquals(wrong.status, 401);
});

Deno.test("service_role e CRON_SECRET nao sao credencial de outro sistema (401)", () => {
  const bearer = authorize(reqWith({ Authorization: `Bearer ${SERVICE}` }), [SECRET]);
  assertEquals(bearer.ok, false);
  if (!bearer.ok) assertEquals(bearer.status, 401);

  const cron = authorize(reqWith({ "x-cron-secret": SERVICE }), [SECRET]);
  assertEquals(cron.ok, false);
  if (!cron.ok) assertEquals(cron.status, 401);
});

Deno.test("project fora do cadastro e recusado", () => {
  // Espelho do seed de `external_projects` (migration 20261218120000).
  const catalogo = new Set([
    "promo_gifts",
    "promo_champions",
    "promo_zapp",
    "promo_supply",
    "departamento_pessoal",
    "fator_x",
    "singu",
    "lalamove",
    "promo_finance",
    "loggi_flow",
    "brindes_sicoob",
    "fast_gravacoes",
    "task_gifts",
    "promo_estoki",
    "promo_design",
    "promo_ecossistema",
  ]);
  assertEquals(parseProject("promo_gifts", catalogo), "promo_gifts");
  assertEquals(parseProject("promo_champions", catalogo), "promo_champions");
  assertEquals(parseProject("outro_sistema", catalogo), null);
  // Sistema novo entra por INSERT no cadastro, sem deploy desta edge.
  assertEquals(parseProject("task_gifts", catalogo), "task_gifts");
  assertEquals(parseProject("brindes_sicoob", catalogo), "brindes_sicoob");
  // Catalogo vazio (leitura ilegivel) recusa tudo: fail closed.
  assertEquals(parseProject("promo_gifts", new Set<string>()), null);
  assertEquals(parseProject(42, catalogo), null);
});

Deno.test("audience padrao e collaborator", () => {
  assertEquals(parseAudience("group"), "group");
  assertEquals(parseAudience("collaborator"), "collaborator");
  assertEquals(parseAudience("qualquer"), null);
});

Deno.test("telefone sem DDI ou com digito faltando nao passa", () => {
  assertEquals(isDeliverableNumber("5511999999999"), true);
  assertEquals(isDeliverableNumber("551199999999"), true);
  assertEquals(isDeliverableNumber("1199999999"), false);
  assertEquals(isDeliverableNumber(""), false);
});

Deno.test("grupo so aceita JID @g.us; numero vira E.164", () => {
  assertEquals(destinationFor("120363000000000000@g.us"), "120363000000000000@g.us");
  assertEquals(destinationFor("120363000000000000"), null);
  assertEquals(destinationFor("+55 (11) 99999-9999"), "5511999999999");
  assertEquals(destinationFor("5511999999999@s.whatsapp.net"), "5511999999999@s.whatsapp.net");
  assertEquals(destinationFor("nao-e-telefone"), null);
});

Deno.test("resolveInstance respeita linha > rota > padrao e devolve null sem nenhuma", () => {
  assertEquals(resolveInstance("linha", "rota", "padrao"), "linha");
  assertEquals(resolveInstance(null, "rota", "padrao"), "rota");
  assertEquals(resolveInstance(null, null, "padrao"), "padrao");
  assertEquals(resolveInstance(null, "  ", null), null);
});

Deno.test("group_jids so aceita JID @g.us e ignora lixo", () => {
  assertEquals(
    jidsFromPayload({
      group_jids: ["120363000000000000@g.us", "120363000000000000@g.us", "5511999999999", ""] as string[],
    }),
    ["120363000000000000@g.us", "120363000000000000@g.us"],
  );
  assertEquals(jidsFromPayload({}), []);
  assertEquals(jidsFromPayload({ group_jids: [] }), []);
});

Deno.test("conexao sem instance_id nao entra no mapa (grupo cai na instancia padrao)", () => {
  const map = instanceByConnectionFor([
    { id: "a", instance_id: "promo-brindes" },
    { id: "b", instance_id: null },
    { id: null, instance_id: "outra" },
    { id: "c", instance_id: "  " },
  ]);
  assertEquals([...map.keys()], ["a"]);
  assertEquals(map.get("a"), "promo-brindes");
});

Deno.test("espelho do DP: normaliza, herda desligado e descarta linha sem chave", () => {
  const now = "2026-12-15T00:00:00.000Z";
  const row = mirrorRowFrom({
    dp_colaborador_id: "dp-42",
    email: "  Fulano@PromoBrindes.com.br ",
    full_name: "Fulano",
    phone: "+55 (11) 99999-9999",
  }, now);
  assertEquals(row?.email, "fulano@promobrindes.com.br");
  assertEquals(row?.phone_e164, "5511999999999");
  assertEquals(row?.active, true);
  assertEquals(row?.source, "departamento_pessoal");
  assertEquals(row?.synced_at, now);

  const desligado = mirrorRowFrom({ dp_colaborador_id: "dp-43", email: "x@y.z", active: false }, now);
  assertEquals(desligado?.active, false);

  assertEquals(mirrorRowFrom({ email: "sem-id@y.z" }, now), null);
  assertEquals(mirrorRowFrom({ dp_colaborador_id: "dp-44" }, now), null);
  assertEquals(mirrorRowFrom({ dp_colaborador_id: "dp-45", email: "x@y.z", phone: "abc" }, now)?.phone_e164, null);
});

Deno.test("envio sai pelo mesmo transporte da porta (#4018): tradutor e token da conexao", async () => {
  const token = "t".repeat(20);
  let visto: { url: string; apikey: string; body: unknown } | null = null;
  const result = await sendThroughTransport({
    kind: "text",
    to: "5511999999999",
    instanceId: "PRINCIPAL",
    text: "oi",
    evolutionUrl: "https://evo.test",
    evolutionKey: "global-key",
    instanceToken: token,
    fetcher: (url, options) => {
      visto = {
        url,
        apikey: String(new Headers(options.headers).get("apikey")),
        body: JSON.parse(String(options.body)),
      };
      return Promise.resolve(
        new Response(JSON.stringify({ key: { id: "ABC123" } }), { status: 200 }),
      );
    },
  });
  assertEquals(result.ok, true);
  assertEquals(result.messageId, "ABC123");
  assertEquals(visto!.url, "https://evo.test/send/text");
  assertEquals(visto!.apikey, token);
  assertEquals(visto!.body, { number: "5511999999999", text: "oi" });
});

Deno.test("sem token de conexao a chamada de outra instancia morre antes da rede", async () => {
  const nomeAnterior = Deno.env.get("EVOLUTION_INSTANCE_NAME");
  const tokenAnterior = Deno.env.get("EVOLUTION_INSTANCE_TOKEN");
  Deno.env.delete("EVOLUTION_INSTANCE_NAME");
  Deno.env.delete("EVOLUTION_INSTANCE_TOKEN");
  let chamou = false;
  try {
    const result = await sendThroughTransport({
      kind: "text",
      to: "5511999999999",
      instanceId: "OUTRA",
      text: "oi",
      evolutionUrl: "https://evo.test",
      evolutionKey: "global-key",
      fetcher: () => {
        chamou = true;
        return Promise.resolve(new Response("{}", { status: 200 }));
      },
    });
    assertEquals(result.ok, false);
    assertEquals(chamou, false);
  } finally {
    if (nomeAnterior !== undefined) Deno.env.set("EVOLUTION_INSTANCE_NAME", nomeAnterior);
    if (tokenAnterior !== undefined) Deno.env.set("EVOLUTION_INSTANCE_TOKEN", tokenAnterior);
  }
});

Deno.test("supply entra no mesmo canal (projeto finalizado de outro agente)", () => {
  const catalogo = new Set(["promo_supply", "promo_gifts"]);
  assertEquals(parseProject("promo_supply", catalogo), "promo_supply");
  assertEquals(parseProject("promo_gifts", catalogo), "promo_gifts");
});
