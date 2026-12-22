/**
 * FID-45 — a mensagem de produto vira CARTÃO no balão.
 *
 * O envio de produto pelo catálogo (useSendProduct/CatalogBulkSendDialog) cria
 * mensagens de texto/imagem comuns; até aqui nada na mensagem dizia "isto é o
 * produto X, por R$ Y", então a releitura da conversa nunca mostrava o produto
 * enviado como cartão. O cartão guarda SÓ os campos comerciais do produto dentro
 * de `messages.media_meta.product_card` — coluna jsonb que já existe e é o
 * mesmo lugar onde a recuperação de mídia guarda o carimbo dela
 * (recover-message-media, chave `media_recovery_attempted_at`). Por ser chave
 * própria, nenhum leitor existente de media_meta é afetado.
 *
 * Sem migration: `media_meta` é Json livre no schema gerado e a Edge grava nele
 * com service_role. O cartão é opcional em tudo — mensagem sem ele renderiza
 * exatamente como antes.
 */

/** Chave do cartão dentro de `messages.media_meta`. */
export const PRODUCT_CARD_META_KEY = 'product_card';

/**
 * Preço/estoque ausentes (`catalog_favorites` guarda só o retrato do produto)
 * são `null`, não zero: "R$ 0,00" seria dado comercial falso.
 */
export interface ProductCardData {
  /** Id do produto no catálogo PromoGifts (products.id do DB externo). */
  productId: string;
  name: string;
  sku?: string | null;
  /** Cor/variante enviada, como aparece na mensagem ("Azul · 500 ml"). */
  variantLabel?: string | null;
  salePrice?: number | null;
  imageUrl?: string | null;
  /** Catálogo de onde o id veio; hoje sempre 'promogifts'. */
  catalog?: string | null;
}

function texto(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function numero(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

/**
 * Lê `messages.media_meta` e devolve o cartão, ou `null` quando a mensagem não
 * é de produto (o caso normal). Aceita `unknown` porque media_meta é Json livre
 * no schema e o conteúdo vem do banco, não do tipo.
 */
export function readProductCard(mediaMeta: unknown): ProductCardData | null {
  if (!mediaMeta || typeof mediaMeta !== 'object') return null;
  const raw = (mediaMeta as Record<string, unknown>)[PRODUCT_CARD_META_KEY];
  if (!raw || typeof raw !== 'object') return null;
  const card = raw as Record<string, unknown>;
  const productId = texto(card.productId);
  const name = texto(card.name);
  // Sem id E nome não há cartão: um balão vazio no lugar da mensagem seria pior
  // que o texto original.
  if (!productId || !name) return null;
  return {
    productId,
    name,
    sku: texto(card.sku),
    variantLabel: texto(card.variantLabel),
    salePrice: numero(card.salePrice),
    imageUrl: texto(card.imageUrl),
    catalog: texto(card.catalog),
  };
}

/** Objeto `media_meta` do envio: o cartão do produto, sem nenhum outro dado. */
export function buildProductCardMeta(card: ProductCardData): Record<string, unknown> {
  return {
    [PRODUCT_CARD_META_KEY]: {
      productId: card.productId,
      name: card.name,
      sku: card.sku ?? null,
      variantLabel: card.variantLabel ?? null,
      salePrice: card.salePrice ?? null,
      imageUrl: card.imageUrl ?? null,
      catalog: card.catalog ?? 'promogifts',
    },
  };
}
