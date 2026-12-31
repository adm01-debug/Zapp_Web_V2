import { FileText, Check, X, Pencil } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { EmptyState } from '@/components/ui/empty-state';
import { formatBRL } from '@/lib/formatters';
import type { Crm360Deal } from '@/hooks/crm/useContactCrm360';

export interface OpenDealsListActions {
  onWin: (deal: Crm360Deal) => void;
  onLose: (deal: Crm360Deal) => void;
  onEdit?: (deal: Crm360Deal) => void;
  disabled?: boolean;
}

interface OpenDealsListProps {
  deals: Crm360Deal[];
  /** Corta a lista (usado no resumo do CRM 360°); omitido = lista completa (aba SalesView). */
  limit?: number;
  emptyMessage?: string;
  /** Habilita as acoes de fechar ganho/perdido e editar por item. */
  actions?: OpenDealsListActions;
}

/**
 * Lista de "Propostas em aberto" — compartilhada entre a aba SalesView e a
 * aba CRM 360° (2.5 item 5) para não duplicar a mesma leitura de sales_deals.
 * Sem `actions` a lista e somente leitura (comportamento anterior preservado).
 */
export function OpenDealsList({ deals, limit, emptyMessage = 'Nenhuma proposta em aberto', actions }: OpenDealsListProps) {
  const items = limit ? deals.slice(0, limit) : deals;

  if (items.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title={emptyMessage}
        description="Propostas em negociação aparecem aqui."
        size="sm"
      />
    );
  }

  return (
    <ul className="space-y-2" data-testid="open-deals-list">
      {items.map((deal) => (
        <li
          key={deal.id}
          className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{deal.title}</p>
            {deal.expected_close_date && (
              <p className="text-xs text-muted-foreground">
                Previsão: {format(new Date(deal.expected_close_date), 'dd MMM yyyy', { locale: ptBR })}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {deal.value != null && (
              <span className="text-sm font-semibold text-foreground tabular-nums">{formatBRL(deal.value)}</span>
            )}
            {!actions && (
              <span className="h-6 px-2.5 rounded-full border text-2xs font-semibold inline-flex items-center bg-warning/15 text-warning border-warning/30">
                Em aberto
              </span>
            )}
          </div>
          {actions && (
            <div className="flex items-center gap-1 shrink-0">
              {actions.onEdit && (
                <button
                  type="button"
                  aria-label={`Editar negocio ${deal.title}`}
                  title="Editar"
                  disabled={actions.disabled}
                  onClick={() => actions.onEdit!(deal)}
                  className="w-7 h-7 rounded-lg border border-border bg-background text-muted-foreground inline-flex items-center justify-center hover:text-foreground disabled:opacity-50"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                aria-label={`Marcar como ganho: ${deal.title}`}
                title="Marcar como ganho"
                disabled={actions.disabled}
                onClick={() => actions.onWin(deal)}
                className="w-7 h-7 rounded-lg border border-success/30 bg-success/15 text-success inline-flex items-center justify-center hover:bg-success/25 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Marcar como perdido: ${deal.title}`}
                title="Marcar como perdido"
                disabled={actions.disabled}
                onClick={() => actions.onLose(deal)}
                className="w-7 h-7 rounded-lg border border-destructive/30 bg-destructive/15 text-destructive inline-flex items-center justify-center hover:bg-destructive/25 disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}