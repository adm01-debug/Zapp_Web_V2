/**
 * IA-074 — o que o Catálogo diz sobre o produto prometido na sugestão.
 *
 * O verificador (`ai-verificador-promessas.ts`) só avisava "confira antes de
 * enviar". O Catálogo tem estoque, prazo de produção e preço: aqui o código do
 * produto citado na conversa vira esse dado, para a tela mostrar junto do aviso.
 *
 * O aviso continua: o número não garante a cor, a quantidade pedida nem o frete,
 * e quem decide é o atendente. O dado não vai para o provedor de IA.
 *
 * A consulta passa por `promogifts-catalog` com o JWT de quem pediu a sugestão,
 * então permissão e cota continuam num lugar só. Falha não derruba a sugestão.
 */

export interface DadoDoCatalogo {
  sku: string;
  name: string;
  /** `null` = o Catálogo não informa a quantidade. */
  stock: number | null;
  out_of_stock: boolean;
  lead_time_days: number | null;
  price: number | null;
}

/**
 * Prefixo opcional, 3 a 6 dígitos, sufixo opcional: "18737F", "03377", "CO9400P",
 * "KT-9029H". Preço, data e telefone ficam de fora; número que não é de produto
 * passa, e é descartado na resposta do Catálogo.
 */
const CODIGO = /(?<![\p{L}\p{N}.,/-])(?:[A-Z]{1,4}-?)?\d{3,6}[A-Z]{0,4}(?![\p{L}\p{N}]|[.,/]\d|-\d{4})/giu;
const MAX_CODIGOS = 5;
const PRAZO_MS = 4000;

/** Códigos citados, do texto mais importante para o menos, sem repetir. */
export function extrairCodigos(textos: readonly unknown[]): string[] {
  const codigos = new Set<string>();
  for (const texto of textos) {
    for (const [codigo] of String(texto ?? "").matchAll(CODIGO)) codigos.add(codigo.toUpperCase());
  }
  return [...codigos].slice(0, MAX_CODIGOS);
}

/** O código da conversa é o do produto ou o da família ("18737F" e "18737F-AZU"). */
const mesmoCodigo = (sku: string, codigo: string) => sku === codigo || sku.startsWith(`${codigo}-`);

const numero = (v: unknown) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

export interface ConsultaCatalogoOpcoes {
  supabaseUrl: string;
  apikey: string;
  /** JWT do próprio chamador. */
  authHeader: string;
  fetchImpl?: typeof fetch;
}

/** Um produto por código encontrado. Nunca lança; código que não é de produto não volta. */
export async function consultarCatalogo(codigos: readonly string[], opcoes: ConsultaCatalogoOpcoes): Promise<DadoDoCatalogo[]> {
  const fetcher = opcoes.fetchImpl ?? fetch;
  const achados = await Promise.all(codigos.map(async (codigo): Promise<DadoDoCatalogo | null> => {
    try {
      const resposta = await fetcher(`${opcoes.supabaseUrl}/functions/v1/promogifts-catalog`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: opcoes.authHeader, apikey: opcoes.apikey },
        body: JSON.stringify({ action: "list_products", params: { search: codigo, limit: 8, compact: true } }),
        signal: AbortSignal.timeout(PRAZO_MS),
      });
      if (!resposta.ok) {
        await resposta.body?.cancel();
        return null;
      }
      const corpo = await resposta.json() as { data?: unknown };
      const produtos = Array.isArray(corpo?.data) ? corpo.data as Record<string, unknown>[] : [];
      const produto = produtos.find((p) => mesmoCodigo(String(p?.sku ?? "").toUpperCase(), codigo));
      if (!produto) return null;
      return {
        sku: String(produto.sku),
        name: String(produto.name ?? ""),
        stock: numero(produto.stock_quantity),
        out_of_stock: produto.is_stockout === true,
        lead_time_days: numero(produto.lead_time_days),
        price: numero(produto.sale_price),
      };
    } catch {
      return null;
    }
  }));
  return achados.filter((d): d is DadoDoCatalogo => d !== null);
}
