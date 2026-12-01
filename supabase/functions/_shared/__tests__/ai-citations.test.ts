/**
 * IA-087 — citação da base só vale se o artigo foi injetado no prompt.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { citationKey, citationTag, isCitationAbsent, validateCitation, type InjectedArticle } from "../ai-citations.ts";

const ID = "6f1c2b9e-1a2b-4c3d-8e4f-0123456789ab";
const ARTIGO: InjectedArticle = { id: ID, title: "Prazo de entrega", version: "2026-11-30T10:00:00+00:00" };
const injetados = new Map([[citationKey(ID), ARTIGO]]);

Deno.test("IA-087: id injetado passa, com título do banco e versão", () => {
  assertEquals(validateCitation(ID, injetados), { id: ID, title: "Prazo de entrega", version: ARTIGO.version });
  assertEquals(validateCitation(`  ${ID.toUpperCase()} `, injetados)?.id, ID);
});

Deno.test("IA-087: uuid que não foi injetado vira null", () => {
  assertEquals(validateCitation("00000000-0000-4000-8000-000000000000", injetados), null);
});

Deno.test("IA-087: título livre no lugar do id vira null", () => {
  assertEquals(validateCitation("Prazo de entrega", injetados), null);
});

Deno.test("IA-087: tipo errado (número, objeto, null, vazio) vira null", () => {
  assertEquals(validateCitation(42, injetados), null);
  assertEquals(validateCitation({ id: ID }, injetados), null);
  assertEquals(validateCitation(null, injetados), null);
  assertEquals(validateCitation("   ", injetados), null);
});

Deno.test("IA-087: updated_at ausente dá versão null, e a tag não escreve 'null'", () => {
  const semVersao: InjectedArticle = { id: ID, title: "T", version: null };
  assertEquals(validateCitation(ID, new Map([[citationKey(ID), semVersao]]))?.version, null);
  assertEquals(citationTag(semVersao), `[KB:${ID} v:sem-versao]`);
});

Deno.test("IA-087: ausência de citação (null, vazio, 'null', 'none') não é citação inválida", () => {
  for (const raw of [null, undefined, "", "   ", "null", " NULL ", "none"]) {
    assertEquals(isCitationAbsent(raw), true, `ausente: ${JSON.stringify(raw)}`);
  }
  for (const raw of [42, { id: ID }, "Prazo de entrega", ID]) {
    assertEquals(isCitationAbsent(raw), false, `presente: ${JSON.stringify(raw)}`);
  }
});
