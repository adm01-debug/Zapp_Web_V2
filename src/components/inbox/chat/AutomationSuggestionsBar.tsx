import { Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAutomationSuggestions } from '@/hooks/chat/useAutomationSuggestions';
import { cn } from '@/lib/utils';

interface AutomationSuggestionsBarProps {
  contactId?: string | null;
  lastInboundMessageId?: string | null;
  onSelect: (text: string) => void;
  className?: string;
}

/**
 * Barra das sugestões automáticas de resposta (`automation-suggest-reply`).
 * O hook e a Edge já existiam sem tela — este é o consumo que faltava.
 * Silêncio é o estado normal: sem sugestão, dispensada ou falha de quota/rede
 * não rendem nada, para a barra nunca virar alarme na cara do atendente.
 */
export function AutomationSuggestionsBar({
  contactId,
  lastInboundMessageId,
  onSelect,
  className,
}: AutomationSuggestionsBarProps) {
  const { suggestions, loading, isDismissed, dismiss } = useAutomationSuggestions(
    contactId,
    lastInboundMessageId,
  );

  if (isDismissed) return null;

  if (loading) {
    return (
      <div className={cn('px-3 pb-1', className)} data-testid="automation-suggestions-loading">
        <div className="h-6 w-40 animate-pulse rounded-md bg-muted" />
      </div>
    );
  }

  if (suggestions.length === 0) return null;

  return (
    <div
      className={cn('px-3 pb-1 flex items-center gap-1.5 overflow-x-auto', className)}
      data-testid="automation-suggestions-bar"
      role="group"
      aria-label="Sugestões automáticas de resposta"
    >
      <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
      {suggestions.slice(0, 3).map((suggestion) => (
        <button
          key={suggestion.text}
          type="button"
          onClick={() => onSelect(suggestion.text)}
          title={suggestion.source?.title ?? undefined}
          className="max-w-[22rem] shrink-0 truncate rounded-full border border-border bg-muted/50 px-2.5 py-1 text-left text-[11px] text-foreground hover:bg-muted"
        >
          {suggestion.text}
        </button>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-5 w-5 shrink-0"
        onClick={dismiss}
        aria-label="Dispensar sugestões automáticas"
      >
        <X className="h-3 w-3" />
      </Button>
    </div>
  );
}
