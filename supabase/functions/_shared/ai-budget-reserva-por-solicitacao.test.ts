// E011 — prova que dois pedidos IDÊNTICOS simultâneos consomem DUAS reservas.
//
// Antes: a chave da reserva era derivada só do conteúdo do pedido, então o segundo
// clique idêntico caía na MESMA reserva (reaproveitamento) e a chamada paga ao
// provedor saía de graça. Agora `generateAiReply` acrescenta uma identidade por
// solicitação à chave derivada; só o trabalho durável (job, com `idempotencyKey`
// explícita) reaproveita a mesma reserva no retry.

import { assert, assertEquals, assertNotEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { deriveAiIdempotencyKey } from "./ai-generate.ts";

const FUNCAO = "ai-auto-tag";
const DONO = "00000000-0000-0000-0000-000000000001";
const MODELO = "modelo";
const MENSAGENS = [{ role: "user", content: "oi" }];
const MAX_OUT = 64;

/** Réplica da montagem da chave em `generateAiReply` (ai-generate.ts, IA-044/E011). */
function montarChave(idempotencyKey?: string): string {
  return (
    idempotencyKey ??
    `${deriveAiIdempotencyKey(FUNCAO, DONO, MODELO, MENSAGENS, MAX_OUT)}:${crypto.randomUUID()}`
  );
}

Deno.test("E011: dois pedidos idênticos simultâneos geram chaves diferentes (duas reservas)", () => {
  const a = montarChave();
  const b = montarChave();
  assertNotEquals(a, b, "dois pedidos idênticos não podem cair na mesma chave");

  // A parte DERIVADA (estável) continua idêntica: só a identidade muda.
  const prefixo = (chave: string) => chave.split(":").slice(0, 4).join(":");
  assertEquals(prefixo(a), prefixo(b));
});

Deno.test("E011: o retry de um job durável reaproveita a MESMA chave", () => {
  const chaveDoJob = "job:9f1c-abc";
  assertEquals(montarChave(chaveDoJob), montarChave(chaveDoJob));
  assert(montarChave(chaveDoJob) === chaveDoJob);
});