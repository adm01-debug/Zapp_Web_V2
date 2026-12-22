/**
 * FID-45 — cartão do produto enviado, exibido DENTRO do balão da mensagem.
 *
 * Reusa o que o catálogo já tem (ProductThumb com fallback/skeleton e
 * formatBRL) em vez de um card paralelo: o mesmo componente de imagem que a
 * grade usa é quem garante que uma foto do Cloudflare Images que falhe caia no
 * ícone, sem quebrar o balão.
 *
 * O cartão é só apresentação: clicar abre o detalhe do produto pelo
 * `onOpenProduct` que o balão injeta (mesmo ProductDetailDialog do catálogo).
 */
import { ProductThumb, UNKNOWN_PRICE_LABEL } from '@/components/catalog/catalogShared';
import { formatBRL } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { ProductCardData } from './productCardMessage';

interface ProductMessageCardProps {
  card: ProductCardData;
  isSent: boolean;
  onOpenProduct?: (productId: string) => void;
}

export function ProductMessageCard({ card, isSent, onOpenProduct }: ProductMessageCardProps) {
  const interativo = typeof onOpenProduct === 'function';
  const subtitulo = [card.variantLabel, card.sku].filter(Boolean).join(' · ');
  const preco = card.salePrice === null || card.salePrice === undefined ? null : formatBRL(card.salePrice);

  const conteudo = (
    <>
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
    </>
  );

  const classes = cn(
    'flex items-stretch gap-2.5 rounded-lg border p-2 text-left w-full',
    isSent ? 'bg-primary-foreground/10 border-primary-foreground/20' : 'bg-background/60 border-border/60',
  );

  if (!interativo) {
    return <div className={classes}>{conteudo}</div>;
  }

  return (
    <button
      type="button"
      onClick={() => onOpenProduct!(card.productId)}
      className={cn(classes, 'transition-colors hover:border-current/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}
      title={`Abrir ${card.name} no catálogo`}
    >
      {conteudo}
    </button>
  );
}
