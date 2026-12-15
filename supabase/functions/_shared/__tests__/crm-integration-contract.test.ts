/**
 * Motivo de cadastro do CRM nao pode enterrar a interacao.
 *
 * Run with: deno test --config scripts/ci/deno.json --frozen supabase/functions/_shared/__tests__/crm-integration-contract.test.ts
 */
import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseSyncResult } from "../crm-integration-contract.ts";

const codeOf = (value: unknown): string => {
  try {
    parseSyncResult(value);
  } catch (error) {
    return error instanceof Error ? error.message : "SEM_ERRO";
  }
  return "SEM_ERRO";
};

Deno.test("contact_pending vira CRM_CONTACT_PENDING (recuperavel na fila)", () => {
  assertEquals(codeOf({ synced: false, reason: "contact_pending" }), "CRM_CONTACT_PENDING");
});

Deno.test("contact_not_found vira CRM_CONTACT_NOT_FOUND (retido, nao final)", () => {
  assertEquals(codeOf({ synced: false, reason: "contact_not_found" }), "CRM_CONTACT_NOT_FOUND");
});

Deno.test("duplicate continua definitivo", () => {
  assertEquals(codeOf({ synced: false, reason: "duplicate" }), "CRM_ALREADY_SYNCED");
});

Deno.test("recusa sem motivo reconhecido cai em CRM_NOT_SYNCED", () => {
  assertEquals(codeOf({ synced: false }), "CRM_NOT_SYNCED");
  assertEquals(codeOf({ synced: false, reason: "qualquer_outro" }), "CRM_NOT_SYNCED");
});

Deno.test("sucesso devolve os ids do CRM", () => {
  assertEquals(
    parseSyncResult({ synced: true, interaction_id: "i-1", contact_id: "c-1", company_id: "e-1" }),
    { synced: true, interaction_id: "i-1", contact_id: "c-1", company_id: "e-1" },
  );
});

Deno.test("sucesso sem company_id normaliza para null", () => {
  assertEquals(
    parseSyncResult({ synced: true, interaction_id: "i-1", contact_id: "c-1" }),
    { synced: true, interaction_id: "i-1", contact_id: "c-1", company_id: null },
  );
});

Deno.test("resposta sem interaction_id ou contact_id nao passa", () => {
  assertThrows(() => parseSyncResult({ synced: true, contact_id: "c-1" }));
  assertThrows(() => parseSyncResult({ synced: true, interaction_id: "i-1" }));
  assertThrows(() => parseSyncResult("texto"));
});
