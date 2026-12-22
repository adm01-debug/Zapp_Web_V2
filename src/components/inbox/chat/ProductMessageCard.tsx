/**
 * FID-45 — cartão do produto enviado, exibido DENTRO do balão da mensagem.
 *
 * Reusa o que o catálogo já tem (ProductThumb com fallback/skeleton e
 * formatBRL) em vez de um card paralelo: o mesmo componente de imagem que a
 * grade usa é quem garante que uma foto do Cloudflare Images que falhe caia no
 * ícone, sem quebrar o balão.
 *
 * O clique abre o MESMO ProductDetailDialog do catálogo, buscando o produto sob
 * demanda (useExternalProduct com enabled só quando o cartão está aberto): o
 * balão nunca dispara chamada ao catálogo só por estar na tela.
 */
import { useState } from 'react';
import { ProductThumb, UNKNOWN_PRICE_LABEL } from '@/components/catalog/catalogShared';
import { ProductDetailDialog } from '@/components/catalog/ProductDetailDialog';
import { useExternalProduct } from '@/hooks/integrations/useExternalCatalog';
import { formatBRL } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { ProductCardData } from './productCardMessage';

interface ProductMessageCardProps {
  card: ProductCardData;
  isSent: boolean;
}

export function ProductMessageCard({ card, isSent }: ProductMessageCardProps) {
  const [aberto, setAberto] = useState(false);
  const { data: produto } = useExternalProduct(card.productId, { enabled: aberto });
  const subtitulo = [card.variantLabel, card.sku].filter(Boolean).join(' · ');
  const preco = card.salePrice === null || card.salePrice === undefined ? null : formatBRL(card.salePrice);

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className={cn(
          'flex items-stretch gap-2.5 rounded-lg border p-2 text-left w-full transition-colors hover:border-current/40',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          isSent ? 'bg-primary-foreground/10 border-primary-foreground/20' : 'bg-background/60 border-border/60',
        )}
        title={`Abrir ${card.name} no catálogo`}
      >
        <div className="w-14 h-14 shrink-0 rounded-md overflow-hidden bg-white border border-border/40">
          <ProductThumb src={card.imageUrl ?? null} alt={card.name} ratio="square" iconSize="w-5 h-5" sizes="56px" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight line-clamp-2">{card.name}</p>
          {subtitulo && <p className="text-2xs opacity-80 leading-tight truncate">{subtitulo}</p>}
          <p className={cn('text-sm font-bold leading-tight tabular-nums', preco ? '' : 'opacity-80 font-medium')}>
            {preco ?? UNKNOWN_PRICE_LABEL}
          </p>
        </div>
      </button>
      {aberto && produto && (
        <ProductDetailDialog product={produto} open onOpenChange={(v) => { if (!v) setAberto(false); }} />
      )}
    </>
  );
}
