// IA-102 — política única da fila sugerida pela IA (função pura).
import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { evaluateQueueSuggestion } from "./ai-queue-policy.ts";

const FILA_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FILA_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ATIVAS = new Set([FILA_A, FILA_B]);

const base = {
  allowedQueueIds: ATIVAS,
  linkedQueueIdsForConnection: null,
  canRoute: true,
};

Deno.test("sem sugestão (null, vazio ou não string) não aplica", () => {
  for (const s of [null, undefined, "", "  ", 42]) {
    assertEquals(evaluateQueueSuggestion({ ...base, suggestedQueueId: s }), {
      apply: false,
      reason: "no_suggestion",
    });
  }
});

Deno.test("texto que não é UUID não aplica", () => {
  assertEquals(evaluateQueueSuggestion({ ...base, suggestedQueueId: "Fila Vendas" }).reason, "invalid_uuid");
});

Deno.test("fila fora da lista (inativa, pausada ou inventada) não aplica, mesmo para admin", () => {
  const r = evaluateQueueSuggestion({
    ...base,
    suggestedQueueId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    canRoute: true,
  });
  assertEquals(r, { apply: false, reason: "not_in_allowed_list" });
});

Deno.test("sem permissão de rotear não aplica", () => {
  assertEquals(
    evaluateQueueSuggestion({ ...base, suggestedQueueId: FILA_A, canRoute: false }).reason,
    "no_permission",
  );
});

Deno.test("falha ao ler o vínculo da conexão não aplica (fail-closed)", () => {
  assertEquals(
    evaluateQueueSuggestion({ ...base, suggestedQueueId: FILA_A, linkLookupFailed: true }).reason,
    "connection_lookup_failed",
  );
});

Deno.test("conexão com vínculos: fila fora deles não aplica", () => {
  assertEquals(
    evaluateQueueSuggestion({ ...base, suggestedQueueId: FILA_A, linkedQueueIdsForConnection: [FILA_B] }),
    { apply: false, reason: "connection_not_linked" },
  );
});

Deno.test("conexão com vínculos: fila vinculada aplica", () => {
  assertEquals(
    evaluateQueueSuggestion({ ...base, suggestedQueueId: FILA_B, linkedQueueIdsForConnection: [FILA_B] }),
    { apply: true, reason: "ok" },
  );
});

Deno.test("conexão sem vínculo (lista vazia ou null) não restringe", () => {
  assertEquals(evaluateQueueSuggestion({ ...base, suggestedQueueId: FILA_A }).apply, true);
  assertEquals(
    evaluateQueueSuggestion({ ...base, suggestedQueueId: FILA_A, linkedQueueIdsForConnection: [] }).apply,
    true,
  );
});
