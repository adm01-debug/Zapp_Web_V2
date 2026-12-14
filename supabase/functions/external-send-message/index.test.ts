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
  parseAudience,
  parseProject,
  resolveInstance,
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
  const result = authorize(reqWith({}), [], "");
  assertEquals(result.ok, false);
  if (!result.ok) assertEquals(result.status, 503);
});

Deno.test("segredo curto nao autoriza nada", () => {
  const result = authorize(reqWith({ "x-cron-secret": "abc" }), ["abc"], "");
  assertEquals(result.ok, false);
});

Deno.test("segredo correto autoriza e segredo errado nao", () => {
  const ok = authorize(reqWith({ "x-cron-secret": SECRET }), [SECRET], "");
  assertEquals(ok.ok, true);
  if (ok.ok) assertEquals(ok.via, "secret");

  const wrong = authorize(reqWith({ "x-cron-secret": "x".repeat(32) }), [SECRET], "");
  assertEquals(wrong.ok, false);
  if (!wrong.ok) assertEquals(wrong.status, 401);
});

Deno.test("service_role no Bearer autoriza", () => {
  const result = authorize(reqWith({ Authorization: `Bearer ${SERVICE}` }), [], SERVICE);
  assertEquals(result.ok, true);
  if (result.ok) assertEquals(result.via, "service_role");
});

Deno.test("project fora da lista e recusado", () => {
  assertEquals(parseProject("promo_gifts"), "promo_gifts");
  assertEquals(parseProject("promo_champions"), "promo_champions");
  assertEquals(parseProject("outro_sistema"), null);
  assertEquals(parseProject(42), null);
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
