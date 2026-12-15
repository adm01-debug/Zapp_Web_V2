/**
 * IA-058 — bloqueio por capacidade (`enforceAiCapabilityBlock`). O guard roda ANTES de
 * qualquer chamada ao provedor e precisa falhar FECHADO: leitura indisponível não pode
 * deixar passar consumo de uma capacidade que o operador pausou.
 */
import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { enforceAiCapabilityBlock } from "../ai-guards.ts";

const req = () => new Request("http://localhost/ai-proxy", { method: "POST" });

Deno.test("IA-058 block: sem finalidade não consulta nem recusa", async () => {
  let chamou = false;
  const r = await enforceAiCapabilityBlock({
    modality: "vision",
    purpose: null,
    req: req(),
    readBlock: () => {
      chamou = true;
      return Promise.resolve({ blocked: true });
    },
  });
  assertEquals(r, null);
  assertEquals(chamou, false);
});

Deno.test("IA-058 block: capacidade liberada segue para o provedor", async () => {
  let visto: [string, string] | null = null;
  const r = await enforceAiCapabilityBlock({
    modality: "vision",
    purpose: "tagging",
    req: req(),
    readBlock: (m, p) => {
      visto = [m, p];
      return Promise.resolve({ blocked: false });
    },
  });
  assertEquals(r, null);
  assertEquals(visto, ["vision", "tagging"]);
});

Deno.test("IA-058 block: capacidade pausada devolve 503 AI_CAPABILITY_BLOCKED", async () => {
  const r = await enforceAiCapabilityBlock({
    modality: "vision",
    purpose: "tagging",
    req: req(),
    readBlock: () => Promise.resolve({ blocked: true, reason: "consumo anômalo" }),
  });
  assertEquals(r?.status, 503);
  const body = await r!.json() as Record<string, unknown>;
  assertEquals(body.code, "AI_CAPABILITY_BLOCKED");
  assertEquals(body.modality, "vision");
  assertEquals(body.purpose, "tagging");
});

Deno.test("IA-058 block: leitura com erro falha FECHADO (503)", async () => {
  const r = await enforceAiCapabilityBlock({
    modality: "text",
    purpose: "copilot",
    req: req(),
    readBlock: () => Promise.reject(new Error("db indisponível")),
  });
  assertEquals(r?.status, 503);
});

Deno.test("IA-058 block: modalidade ausente vira text", async () => {
  let visto: [string, string] | null = null;
  const r = await enforceAiCapabilityBlock({
    modality: "  ",
    purpose: "summary",
    req: req(),
    readBlock: (m, p) => {
      visto = [m, p];
      return Promise.resolve({ blocked: false });
    },
  });
  assertEquals(r, null);
  assertEquals(visto, ["text", "summary"]);
});
