// IA-083 — ingestão rastreável: hash, trechos e origem.
//
// O que importa aqui: reingerir o MESMO documento produz o MESMO hash (dá para
// deduplicar) e os trechos cobrem o texto SEM perder caractere entre eles.
import {
  chunkKbText,
  KB_CHUNK_OVERLAP_CHARS,
  KB_CHUNK_TARGET_CHARS,
  kbSourceOrigin,
  sha256Text,
} from "./ai-kb-ingest.ts";

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

function assertEquals(actual: unknown, expected: unknown, msg = "") {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${msg}\nesperado: ${e}\nrecebido: ${a}`);
}

Deno.test("sha256Text é estável e distingue textos diferentes (IA-083)", async () => {
  const a = await sha256Text("Política de troca em 7 dias.");
  const b = await sha256Text("Política de troca em 7 dias.");
  const c = await sha256Text("Política de troca em 8 dias.");
  assertEquals(a, b, "mesmo texto deve gerar o mesmo hash");
  assert(a !== c, "texto diferente não pode gerar o mesmo hash");
  assert(/^[0-9a-f]{64}$/.test(a), `sha256 hex invalido: ${a}`);
});

Deno.test("sha256Text bate com o vetor conhecido da SHA-256", async () => {
  assertEquals(
    await sha256Text("abc"),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  );
});

Deno.test("chunkKbText: texto curto vira um trecho só", () => {
  const chunks = chunkKbText("Pequeno texto de teste.");
  assertEquals(chunks.length, 1);
  assertEquals(chunks[0].content, "Pequeno texto de teste.");
  assertEquals(chunks[0].charStart, 0);
});

Deno.test("chunkKbText: texto longo vira vários trechos com índice sequencial", () => {
  const paragrafo = "A Promo Brindes entrega brindes personalizados em todo o Brasil. ";
  const texto = paragrafo.repeat(200); // ~13k chars
  const chunks = chunkKbText(texto);
  assert(chunks.length > 5, `esperado varios trechos, veio ${chunks.length}`);
  chunks.forEach((c, i) => assertEquals(c.index, i, "indice fora de sequencia"));
  chunks.forEach((c) => {
    assert(c.charEnd > c.charStart, `intervalo invalido no trecho ${c.index}`);
    assert(c.charEnd - c.charStart <= KB_CHUNK_TARGET_CHARS, `trecho ${c.index} estourou o alvo`);
  });
});

Deno.test("chunkKbText: nenhum caractere do texto fica fora dos trechos", () => {
  const texto = "Frase um. Frase dois! Frase três? ".repeat(300);
  const chunks = chunkKbText(texto);
  // Com sobreposição, o próximo trecho começa antes do fim do anterior: a união
  // precisa cobrir do primeiro ao último caractere sem buraco.
  assertEquals(chunks[0].charStart, 0);
  for (let i = 1; i < chunks.length; i += 1) {
    const anterior = chunks[i - 1];
    const atual = chunks[i];
    assert(
      atual.charStart <= anterior.charEnd,
      `buraco entre trechos ${i - 1} (fim ${anterior.charEnd}) e ${i} (inicio ${atual.charStart})`,
    );
  }
});

Deno.test("chunkKbText: a sobreposição configurada é respeitada", () => {
  const texto = "palavra ".repeat(1000);
  const chunks = chunkKbText(texto, 500, 100);
  assert(chunks.length > 2, "esperado varios trechos");
  const segundoInicio = chunks[1].charStart;
  const primeiroFim = chunks[0].charEnd;
  assertEquals(primeiroFim - segundoInicio, 100, "sobreposicao diferente do configurado");
  assert(KB_CHUNK_OVERLAP_CHARS < KB_CHUNK_TARGET_CHARS, "constantes incoerentes");
});

Deno.test("chunkKbText: texto vazio não gera trecho", () => {
  assertEquals(chunkKbText(""), []);
  assertEquals(chunkKbText("   \n  "), []);
});

Deno.test("kbSourceOrigin monta bucket/caminho legível", () => {
  assertEquals(kbSourceOrigin("whatsapp-media", "kb/2026/doc.txt"), "whatsapp-media/kb/2026/doc.txt");
  assertEquals(kbSourceOrigin("whatsapp-media", "/kb/doc.txt"), "whatsapp-media/kb/doc.txt");
  assertEquals(kbSourceOrigin("whatsapp-media", ""), "whatsapp-media");
});
