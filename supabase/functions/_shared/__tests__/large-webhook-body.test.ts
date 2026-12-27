// Aviso com arquivo grande: a mensagem tem de sobrar inteira, só sem o anexo.
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { LARGE_BODY_BYTES, REMOVED_ATTACHMENT, stripBase64, withoutLargeAttachment } from "../large-webhook-body.ts";

const texto = new TextEncoder();
/** Entrega o corpo em pedaços de tamanho fixo, para o corte cair em qualquer posição. */
function emPedacos(corpo: string, tamanho: number): ReadableStream<Uint8Array> {
  const bytes = texto.encode(corpo);
  let i = 0;
  return new ReadableStream({
    pull(c) {
      if (i >= bytes.length) return c.close();
      c.enqueue(bytes.slice(i, i += tamanho));
    },
  });
}
const aviso = (base64: string) => ({
  data: { Info: { ID: "A1", PushName: 'Zé "da" Arte 🎨' }, Message: { base64, documentMessage: { fileName: "catálogo.cdr", caption: 'o campo "base64" aqui é texto' } } },
  event: "Message", instanceToken: "t",
});

Deno.test("tira o anexo e mantém o resto, onde quer que o pedaço corte", async () => {
  const corpo = JSON.stringify(aviso("QUJD/+==".repeat(40)));
  for (const tamanho of [1, 2, 3, 7, 10, 11, 64, corpo.length * 2]) {
    assertEquals(JSON.parse(await stripBase64(emPedacos(corpo, tamanho))), aviso(REMOVED_ATTACHMENT), `pedaço de ${tamanho}`);
  }
});

Deno.test("mais de um anexo, anexo vazio e aviso sem anexo", async () => {
  const casos: [unknown, unknown][] = [
    [[{ base64: "QUJD" }, { base64: "" }], [{ base64: REMOVED_ATTACHMENT }, { base64: REMOVED_ATTACHMENT }]],
    [{ a: 1, b: '""base64' }, { a: 1, b: '""base64' }],
  ];
  for (const [entra, sai] of casos) assertEquals(JSON.parse(await stripBase64(emPedacos(JSON.stringify(entra), 5))), sai);
});

Deno.test("aviso normal passa intacto; só o que passa do limite é cortado", async () => {
  const corpo = JSON.stringify(aviso("QUJD"));
  const pedido = (tamanho: number) => new Request("https://x/f", { method: "POST", body: corpo, headers: { "content-length": String(tamanho), "content-type": "application/json" } });
  const normal = pedido(corpo.length);
  assertEquals(await withoutLargeAttachment(normal) === normal, true);
  const grande = await withoutLargeAttachment(pedido(LARGE_BODY_BYTES + 1));
  assertEquals([grande.method, grande.headers.get("content-type")], ["POST", "application/json"]);
  assertEquals(await grande.json(), aviso(REMOVED_ATTACHMENT));
});

Deno.test("60 MB em fluxo, sem segurar o anexo na memória", async () => {
  const pedaco = texto.encode("QUJD".repeat(16384));
  let n = 0;
  const corpo = new ReadableStream<Uint8Array>({
    pull(c) {
      if (n === 0) c.enqueue(texto.encode('{"Message":{"base64":"'));
      else if (n <= 960) c.enqueue(pedaco);
      else { c.enqueue(texto.encode('","conversation":"fim"}}')); c.close(); }
      n += 1;
    },
  });
  assertEquals(JSON.parse(await stripBase64(corpo)), { Message: { base64: REMOVED_ATTACHMENT, conversation: "fim" } });
});

Deno.test("sem content-length: o pequeno chega inteiro e o grande é cortado do mesmo jeito", async () => {
  const semTamanho = (corpo: ReadableStream<Uint8Array>) =>
    new Request("https://x/f", { method: "POST", body: corpo, headers: { "content-type": "application/json" } });
  const pequeno = JSON.stringify(aviso("QUJD".repeat(1000)));
  assertEquals(await (await withoutLargeAttachment(semTamanho(emPedacos(pequeno, 97)))).text(), pequeno);

  const pedaco = texto.encode("QUJD".repeat(262144));
  let n = 0;
  const grande = new ReadableStream<Uint8Array>({
    pull(c) {
      if (n === 0) c.enqueue(texto.encode('{"Message":{"base64":"'));
      else if (n <= 45) c.enqueue(pedaco);
      else { c.enqueue(texto.encode('","conversation":"fim"}}')); c.close(); }
      n += 1;
    },
  });
  assertEquals(await (await withoutLargeAttachment(semTamanho(grande))).json(), { Message: { base64: REMOVED_ATTACHMENT, conversation: "fim" } });
});
