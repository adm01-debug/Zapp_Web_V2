import { Bookmark } from 'lucide-react';
import type { InboxFilterPresetContent } from '@/hooks/inbox/useInboxFilterPresets';
import type { InboxSavedFiltersIntegration } from './InboxFilters';

interface InboxSavedFilterChipsProps {
  savedFilters?: InboxSavedFiltersIntegration;
  presets: { id: string; name: string; filters: InboxFilterPresetContent }[];
  isLoading?: boolean;
}

/**
 * Chips rápidos dos filtros salvos do inbox, SEMPRE VISÍVEIS acima da busca.
 *
 * Ponto 1 da peça 5 (backup Hermes): a lista de filtros salvos só aparecia
 * dentro do popover "Filtra". Cada chip reaplica o preset com o MESMO
 * `savedFilters.onApply` que o popover usa (mesmos setters de chipTab, tipo
 * de contato e fila), sem caminho novo. Sem preset salvo, não renderiza nada.
 */
export function InboxSavedFilterChips({
  savedFilters,
  presets,
  isLoading,
}: InboxSavedFilterChipsProps) {
  if (!savedFilters || isLoading || presets.length === 0) return null;

  const current = savedFilters.current;
  const isActive = (filters: InboxFilterPresetContent) =>
    filters.chipTab === current.chipTab &&
    (filters.contactType ?? null) === (current.contactType ?? null) &&
    (filters.queueId ?? null) === (current.queueId ?? null);

  return (
    <div className="px-4 pb-2" data-testid="inbox-saved-filter-chips">
      <div
        className="flex gap-2 overflow-x-auto pb-1 scrollbar-none"
        role="group"
        aria-label="Filtros salvos"
      >
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => savedFilters.onApply(preset.filters)}
            title={preset.name}
            aria-pressed={isActive(preset.filters)}
            className={
              isActive(preset.filters)
                ? 'shrink-0 inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors'
                : 'shrink-0 inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground'
            }
          >
            <Bookmark className="h-3 w-3" aria-hidden="true" />
            {preset.name}
          </button>
        ))}
      </div>
    </div>
  );
}
