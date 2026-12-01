/**
 * IA-142 — selo padronizado de ORIGEM de uma informação.
 *
 * Diz ao usuário de onde veio o número/texto que ele está lendo: gerado por IA,
 * calculado por regra, informado manualmente ou importado — com a data. Um
 * selo de IA só pode aparecer quando um modelo de fato gerou o dado: regra
 * simples ou score manual NÃO viram "previsão" por causa do rótulo.
 *
 * Traz o próprio `TooltipProvider` (não há provedor global; o Radix lança erro
 * sem ele). O gatilho é um `span` focável, para o detalhe abrir pelo teclado.
 */
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type InfoOrigin = 'gerado' | 'calculado' | 'manual' | 'importado';

const INFO_ORIGIN_LABEL: Record<InfoOrigin, string> = {
  gerado: 'Gerado por IA',
  calculado: 'Calculado por regra',
  manual: 'Informado manualmente',
  importado: 'Importado',
};

interface InfoOriginBadgeProps {
  origin: InfoOrigin;
  /** Quando o dado foi gerado/calculado/informado. */
  at?: string | Date | null;
  /** Explicação curta: de que regra/fonte veio. */
  detail?: string;
  className?: string;
}

function formatarData(at: string | Date | null | undefined): string | null {
  if (!at) return null;
  const d = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  return format(d, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
}

export function InfoOriginBadge({ origin, at, detail, className }: InfoOriginBadgeProps) {
  const rotulo = INFO_ORIGIN_LABEL[origin];
  const data = formatarData(at);
  const ariaLabel = [rotulo, data ? `em ${data}` : null, detail].filter(Boolean).join(' — ');

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} aria-label={ariaLabel} className="inline-flex shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Badge
              variant="outline"
              data-origin={origin}
              className={cn('text-3xs px-1 py-0 font-normal text-muted-foreground', className)}
            >
              {rotulo}
            </Badge>
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-[260px] text-xs">
          <p>{detail ?? rotulo}</p>
          {data && <p className="text-3xs text-muted-foreground">{data}</p>}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
