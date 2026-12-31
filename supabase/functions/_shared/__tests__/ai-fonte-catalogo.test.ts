/**
 * IA-074 — código citado na conversa vira dado do Catálogo.
 *
 * Run with: deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/ai-fonte-catalogo.test.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { consultarCatalogo, extrairCodigos } from "../ai-fonte-catalogo.ts";

const OPCOES = { supabaseUrl: "https://db.test", apikey: "anon", authHeader: "Bearer jwt-do-atendente" };

Deno.test("extrai código de produto e ignora telefone, preço, data e número solto dentro de outro", () => {
  assertEquals(extrairCodigos(["Tem a garrafa 18737F e a 03377?", "quero a kt-9029h", "18737f de novo"]), ["18737F", "03377", "KT-9029H"]);
  assertEquals(extrairCodigos(["R$ 1.250,00 em 31/12/2026, fone 5511987654321 ou 98765-4321, 12 peças", null, undefined]), []);
  assertEquals(extrairCodigos(["100, 200, 300, 400, 500, 600"]).length, 5);
});

Deno.test("consulta com o JWT do chamador e o termo em `params`; só volta produto com aquele código", async () => {
  const pedidos: { headers: Record<string, string>; corpo: Record<string, unknown> }[] = [];
  const fetchImpl = ((_url: string, init: RequestInit) => {
    const corpo = JSON.parse(String(init.body));
    pedidos.push({ headers: init.headers as Record<string, string>, corpo });
    const data = corpo.params.search === "18737F"
      ? [
        { sku: "99918737F", name: "Outro", stock_quantity: 1 },
        { sku: "18737F-AZU", name: "Garrafa", stock_quantity: "1200", is_stockout: false, lead_time_days: 5, sale_price: 12.5 },
      ]
      : [{ sku: "4242", name: "Nada a ver", stock_quantity: 9 }];
    return Promise.resolve(new Response(JSON.stringify({ data })));
  }) as typeof fetch;
  assertEquals(await consultarCatalogo(["18737F", "1000"], { ...OPCOES, fetchImpl }), [
    { sku: "18737F-AZU", name: "Garrafa", stock: 1200, out_of_stock: false, lead_time_days: 5, price: 12.5 },
  ]);
  assertEquals(pedidos[0].headers.Authorization, "Bearer jwt-do-atendente");
  assertEquals(pedidos[0].corpo, { action: "list_products", params: { search: "18737F", limit: 8, compact: true } });
});

Deno.test("catálogo fora do ar não vira dado nem erro", async () => {
  const recusa = (() => Promise.resolve(new Response("x", { status: 503 }))) as typeof fetch;
  const queda = (() => Promise.reject(new Error("rede"))) as typeof fetch;
  assertEquals(await consultarCatalogo(["18737F"], { ...OPCOES, fetchImpl: recusa }), []);
  assertEquals(await consultarCatalogo(["18737F"], { ...OPCOES, fetchImpl: queda }), []);
});
