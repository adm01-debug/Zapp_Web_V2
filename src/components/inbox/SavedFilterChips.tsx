import { Bookmark } from "lucide-react";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import {
  useInboxFilterPresets,
  type InboxFilterPresetContent,
} from "@/hooks/inbox/useInboxFilterPresets";

interface SavedFilterChipsProps {
  /** Aplica o conteudo do preset escolhido na lista de conversas. */
  onApply: (content: InboxFilterPresetContent) => void;
}

/**
 * Linha de chips rapidos dos filtros salvos, SEMPRE VISIVEL acima da lista
 * (como a linha de chips de etapa).
 *
 * [refazer 1] ponto 1 (t_82388172): a secao "Filtros salvos" vivia so dentro
 * do popover — quem nunca abria o painel nem sabia que o recurso existia.
 * Cada chip reaplica o snapshot pelo mesmo `onApply` do menu do popover;
 * sem filtro salvo, nada e renderizado (sem bloco vazio no layout).
 *
 * A fonte dos presets e `useInboxFilterPresets` (tabela `saved_filters`,
 * entity_type = "inbox_filters"), a mesma do menu — nunca localStorage.
 */
/**
 * Provider local: a sidebar e montada em dezenas de testes sem QueryClient.
 * O singleton da aplicacao serve para o provider nao mudar o cache (as chaves
 * sao as mesmas do menu do popover).
 */
export function SavedFilterChips(props: SavedFilterChipsProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <SavedFilterChipsList {...props} />
    </QueryClientProvider>
  );
}

function SavedFilterChipsList({ onApply }: SavedFilterChipsProps) {
  const { presets, isLoading } = useInboxFilterPresets();

  if (isLoading || presets.length === 0) return null;

  return (
    <div className="px-4 pb-2">
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none" role="group" aria-label="Filtros salvos">
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onApply(preset.filters)}
            title={preset.name}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            <Bookmark className="h-3 w-3" aria-hidden="true" />
            {preset.name}
          </button>
        ))}
      </div>
    </div>
  );
}