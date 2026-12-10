/**
 * IA-151 — BriefingComercialCard
 *
 * Card de briefing comercial extraído por IA da conversa. Mesmo desenho do
 * `ProductRecommendationCard` (CV-105): custa uma chamada de IA por uso, então o
 * estado ocioso é um botão, não um resultado automático.
 */
import { ClipboardList, Loader2, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface BriefingComercialCardProps {
  finalidade: string;
  publico: string;
  quantidade: string;
  orcamento: string;
  isLoading: boolean;
  error: string | null;
  /** Dispara a chamada de IA. O painel monta o payload. */
  onGerar: () => void;
  /** Sem mensagem do cliente não há o que extrair. */
  disabled?: boolean;
  className?: string;
}

export function BriefingComercialCard({
  finalidade,
  publico,
  quantidade,
  orcamento,
  isLoading,
  error,
  onGerar,
  disabled = false,
  className,
}: BriefingComercialCardProps) {
  const jaGerou = Boolean(finalidade || publico || quantidade || orcamento);
  const vazio = !isLoading && !error && !jaGerou;

  return (
    <div
      className={cn(
        'rounded-lg border border-sky-500/30 bg-sky-50/50 p-3 dark:bg-sky-900/10',
        className,
      )}
      data-testid="ia151-briefing-comercial"
    >
      <div className="flex items-center gap-1.5">
        <ClipboardList className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
        <span className="text-xs font-medium text-sky-700 dark:text-sky-300">
          Briefing comercial
        </span>
        {jaGerou && !isLoading && (
          <button
            type="button"
            className="ml-auto inline-flex items-center gap-1 text-xs text-primary hover:underline"
            onClick={onGerar}
            disabled={disabled}
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Recalcular
          </button>
        )}
      </div>

      {isLoading && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
          <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
          Montando o briefing…
        </p>
      )}

      {!isLoading && error && (
        <div className="mt-2">
          <p className="text-xs text-red-600 dark:text-red-400" role="alert">
            Não deu para montar o briefing agora: {error}
          </p>
          <button
            type="button"
            className="mt-1 text-xs text-primary hover:underline"
            onClick={onGerar}
            disabled={disabled}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {vazio && (
        <div className="mt-2">
          <p className="text-xs text-muted-foreground">
            A IA lê a conversa e monta finalidade, público, quantidade e orçamento citados pelo cliente.
          </p>
          <button
            type="button"
            className="mt-1.5 inline-flex items-center gap-1 text-xs text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
            onClick={onGerar}
            disabled={disabled}
          >
            <ClipboardList className="h-3 w-3" aria-hidden="true" />
            Gerar briefing
          </button>
        </div>
      )}

      {!isLoading && jaGerou && (
        <dl className="mt-2 space-y-1 text-xs">
          <div className="flex gap-1">
            <dt className="font-medium text-foreground/80">Finalidade:</dt>
            <dd className="text-muted-foreground">{finalidade}</dd>
          </div>
          <div className="flex gap-1">
            <dt className="font-medium text-foreground/80">Público:</dt>
            <dd className="text-muted-foreground">{publico}</dd>
          </div>
          <div className="flex gap-1">
            <dt className="font-medium text-foreground/80">Quantidade:</dt>
            <dd className="text-muted-foreground">{quantidade}</dd>
          </div>
          <div className="flex gap-1">
            <dt className="font-medium text-foreground/80">Orçamento:</dt>
            <dd className="text-muted-foreground">{orcamento}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
