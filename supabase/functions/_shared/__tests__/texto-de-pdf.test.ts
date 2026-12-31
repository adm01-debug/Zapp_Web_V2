/**
 * IA-139 — texto de PDF na análise de conversa. Usa PDF de verdade, montado aqui.
 *
 * Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/texto-de-pdf.test.ts
 */
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { anexarTextoDePdf, caminhoDoPdf, lerTextoDoPdf, MAX_BYTES, MAX_PAGINAS, MAX_PDFS, MAX_TEXTO_PDF } from "../texto-de-pdf.ts";
import { CONTEXT_LIMITS } from "../schemas.ts";

const BASE = "https://db.test";
const url = (nome: string) => `${BASE}/storage/v1/object/public/whatsapp-media/c1/document/${nome}`;

/** PDF mínimo e válido. `|` quebra linha: texto fora da página não é lido. */
function pdf(paginas: string[]): Uint8Array {
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...paginas.flatMap((texto, i) => {
      const fluxo = `BT /F1 2 Tf 3 TL 5 190 Td ${texto.split("|").map((l) => `(${l}) Tj T*`).join(" ")} ET`;
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 200] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
        `<< /Length ${fluxo.length} >>\nstream\n${fluxo}\nendstream`,
      ];
    }),
  ];
  let saida = "%PDF-1.4\n";
  const posicoes = objetos.map((corpo, i) => {
    const posicao = saida.length;
    saida += `${i + 1} 0 obj\n${corpo}\nendobj\n`;
    return posicao;
  });
  const xref = saida.length;
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  saida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(saida);
}

type Linha = { id: string; media_url: string };

function cliente(linhas: Linha[], arquivos: Record<string, Uint8Array | null>, erro: { message: string } | null = null) {
  const filtros: unknown[][] = [];
  const baixados: string[] = [];
  const consulta: Record<string, unknown> = {
    then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: erro ? null : linhas, error: erro }).then(ok),
  };
  for (const metodo of ["select", "eq", "ilike", "gte", "lte", "order", "limit"]) {
    consulta[metodo] = (...args: unknown[]) => (filtros.push([metodo, ...args]), consulta);
  }
  const client = {
    from: () => consulta,
    storage: {
      from: () => ({
        download: (caminho: string) => {
          baixados.push(caminho);
          const bytes = arquivos[caminho];
          return Promise.resolve(bytes ? { data: new Blob([bytes as BlobPart]), error: null } : { data: null, error: { message: "negado" } });
        },
      }),
    },
  } as unknown as Parameters<typeof anexarTextoDePdf>[1]["client"];
  return { client, filtros, baixados };
}

const turnos = (...ids: string[]) => ids.map((id, i) => ({ id, content: `Documento ${id}.pdf`, created_at: `2026-12-30T10:0${i}:00Z` }));
const rodar = (t: ReturnType<typeof turnos>, client: ReturnType<typeof cliente>["client"], extra = {}) =>
  anexarTextoDePdf(t, { client, contactId: "c1", supabaseUrl: BASE, ...extra });

Deno.test("lê o texto de um PDF real, até o limite de páginas", async () => {
  assertEquals(await lerTextoDoPdf(pdf(["Pedido 4471", "Total 1250 reais"])), "Pedido 4471 Total 1250 reais");
  const muitas = await lerTextoDoPdf(pdf(Array.from({ length: MAX_PAGINAS + 2 }, (_, i) => `pagina${i + 1}`)));
  assert(muitas.endsWith(`pagina${MAX_PAGINAS}`), muitas);
  assertEquals((await lerTextoDoPdf(pdf(Array(MAX_PAGINAS).fill(Array(50).fill("palavra ".repeat(10)).join("|"))))).length, MAX_TEXTO_PDF);
});

Deno.test("só aceita PDF do nosso bucket", () => {
  assertEquals(caminhoDoPdf(url("a%20b.pdf"), BASE), "c1/document/a b.pdf");
  assertEquals(caminhoDoPdf(url("a.png"), BASE), null);
  assertEquals(caminhoDoPdf("https://mmg.whatsapp.net/v/t62/x.pdf", BASE), null);
  assertEquals(caminhoDoPdf(`${BASE}/storage/v1/object/public/outro/a.pdf`, BASE), null);
  assertEquals(caminhoDoPdf("nada", BASE), null);
});

Deno.test("o texto entra no turno certo, mascarado, e a busca fica no contato e no recorte", async () => {
  const c = cliente([{ id: "m1", media_url: url("m1.pdf") }], { "c1/document/m1.pdf": pdf(["Pedido de Ana CPF 529.982.247-25"]) });
  const t = turnos("m0", "m1");
  assertEquals(await rodar(t, c.client), 1);
  assertEquals(t[0].content, "Documento m0.pdf");
  assert(t[1].content.startsWith("Documento m1.pdf (texto do PDF: Pedido de Ana CPF"), t[1].content);
  assert(!t[1].content.includes("529.982.247-25"));
  assert(c.filtros.some((f) => f[0] === "eq" && f[1] === "contact_id" && f[2] === "c1"));
  assert(c.filtros.some((f) => f[0] === "gte" && f[2] === t[0].created_at));
});

Deno.test("arquivo negado, corrompido ou grande demais deixa a mensagem como estava", async () => {
  const c = cliente(
    ["m0", "m1", "m2"].map((id) => ({ id, media_url: url(`${id}.pdf`) })),
    { "c1/document/m0.pdf": null, "c1/document/m1.pdf": new TextEncoder().encode("nao sou pdf"), "c1/document/m2.pdf": new Uint8Array(MAX_BYTES + 1) },
  );
  const t = turnos("m0", "m1", "m2");
  assertEquals(await rodar(t, c.client), 0);
  assertEquals(t, turnos("m0", "m1", "m2"));
});

Deno.test("erro na busca, recorte sem PDF e turno sem id não derrubam a análise", async () => {
  assertEquals(await rodar(turnos("m0"), cliente([], {}, { message: "fora" }).client), 0);
  assertEquals(await rodar(turnos("m0"), cliente([], {}).client), 0);
  assertEquals(await rodar([], cliente([], {}).client), 0);
});

Deno.test("respeita quantidade de PDFs, prazo e teto do contexto", async () => {
  const ids = ["m0", "m1", "m2", "m3", "m4"];
  const linhas = ids.map((id) => ({ id, media_url: url(`${id}.pdf`) }));
  const arquivos = Object.fromEntries(ids.map((id) => [`c1/document/${id}.pdf`, pdf(["ok"])]));
  const muitos = cliente(linhas, arquivos);
  assertEquals(await rodar(turnos(...ids), muitos.client, { ler: () => Promise.resolve("ok") }), MAX_PDFS);
  assertEquals(muitos.baixados.length, MAX_PDFS);

  let relogio = 0;
  const lento = cliente(linhas, arquivos);
  assertEquals(await rodar(turnos(...ids), lento.client, { ler: () => { relogio += 9000; return Promise.resolve("ok"); }, agora: () => relogio }), 1);

  const cheio = [...turnos("m0"), { id: "x", content: "a".repeat(CONTEXT_LIMITS.maxTotalChars - 20), created_at: "2026-12-30T11:00:00Z" }];
  assertEquals(await rodar(cheio, cliente(linhas, arquivos).client, { ler: () => Promise.resolve("ok") }), 0);
});
