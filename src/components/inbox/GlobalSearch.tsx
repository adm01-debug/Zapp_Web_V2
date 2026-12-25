import React, { useMemo, useCallback, useEffect } from 'react';
import {
  Search, X, Plus, Command, Filter, Clock, History, Tag, Trash2,
  Inbox, Zap, ArrowRight, Settings, LayoutDashboard,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { HOVER_REVEAL_TAP } from './hoverActions';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useGlobalSearchData, type SearchResult, type TagSuggestion } from './useGlobalSearchData';
import { GlobalSearchFilters } from './search/GlobalSearchFilters';
import { GlobalSearchResults } from './search/GlobalSearchResults';
import { navigateToView } from '@/hooks/system/useNavigationHistory';

interface QuickAction {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  action: () => void;
  keywords: string[];
}

interface GlobalSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectResult: (result: SearchResult) => void;
  /**
   * R2-INB-018: operação REAL do host para as ações rápidas que não são apenas
   * navegação de view. A ação só entra no seletor quando o host oferece a
   * operação — antes "Nova conversa" e "Respostas rápidas" existiam fixas e
   * apenas fechavam a busca, sem abrir conversa nem gestão de respostas.
   */
  onNewConversation?: () => void;
  onManageQuickReplies?: () => void;
}

/** Um item alcançável pelas setas — na ordem em que a tela o renderiza. */
type NavigationTarget =
  | { kind: 'tag'; tag: TagSuggestion }
  | { kind: 'action'; action: QuickAction }
  | { kind: 'result'; result: SearchResult };

/**
 * Índice válido para a lista atual. Qualquer outra coisa — fora da faixa ou `NaN`
 * (vindo de um total zero) — volta para o começo, em vez de deixar a navegação morta.
 */
function normalizeNavIndex(index: number, total: number): number {
  return Number.isInteger(index) && index >= 0 && index < total ? index : 0;
}

export function GlobalSearch({ open, onOpenChange, onSelectResult, onNewConversation, onManageQuickReplies }: GlobalSearchProps) {
  const {
    search, isLoading, results, setResults, selectedIndex, setSelectedIndex,
    allTags, tagSuggestions, selectedTags, activeTypes, dateFilter, setDateFilter,
    mediaTypeFilter, setMediaTypeFilter, showFilters, setShowFilters,
    history, removeFromHistory, clearHistory,
    toggleType, handleSearch, handleTagSelect, removeTag, resetFilters, registerResultClick,
  } = useGlobalSearchData(open);

  const quickActions: QuickAction[] = useMemo(() => {
    const actions: QuickAction[] = [];
    if (onNewConversation) {
      actions.push({ id: 'new-conversation', title: 'Nova conversa', description: 'Iniciar uma nova conversa', icon: <Plus className="h-4 w-4" />, action: () => { onOpenChange(false); onNewConversation(); }, keywords: ['nova', 'novo', 'conversa', 'chat', 'iniciar', 'criar'] });
    }
    actions.push(
      { id: 'go-inbox', title: 'Ir para Inbox', description: 'Abrir caixa de entrada', icon: <Inbox className="h-4 w-4" />, action: () => { onOpenChange(false); navigateToView('inbox'); }, keywords: ['inbox', 'caixa', 'entrada', 'mensagens'] },
      { id: 'go-dashboard', title: 'Ir para Dashboard', description: 'Ver métricas e estatísticas', icon: <LayoutDashboard className="h-4 w-4" />, action: () => { onOpenChange(false); navigateToView('dashboard'); }, keywords: ['dashboard', 'métricas', 'estatísticas', 'painel'] },
      { id: 'go-settings', title: 'Configurações', description: 'Ajustar preferências do sistema', icon: <Settings className="h-4 w-4" />, action: () => { onOpenChange(false); navigateToView('settings'); }, keywords: ['config', 'configurações', 'preferências', 'ajustes', 'settings'] },
    );
    if (onManageQuickReplies) {
      actions.push({ id: 'quick-reply', title: 'Respostas rápidas', description: 'Gerenciar templates de resposta', icon: <Zap className="h-4 w-4" />, action: () => { onOpenChange(false); onManageQuickReplies(); }, keywords: ['resposta', 'rápida', 'template', 'templates', 'atalho'] });
    }
    return actions;
  }, [onOpenChange, onNewConversation, onManageQuickReplies]);

  const filteredActions = useMemo(() => {
    if (!search || search.startsWith('#')) return quickActions;
    const q = search.toLowerCase();
    return quickActions.filter(a => a.title.toLowerCase().includes(q) || a.description.toLowerCase().includes(q) || a.keywords.some(k => k.includes(q)));
  }, [search, quickActions]);

  const handleSelect = useCallback((result: SearchResult) => {
    // O clique é registrado ANTES de a busca ser limpa: o evento pertence à busca
    // que produziu o resultado. Mouse e Enter (teclado) passam por aqui.
    registerResultClick(result.type);
    onSelectResult(result);
    onOpenChange(false);
    handleSearch('');
    setResults([]);
  }, [registerResultClick, onSelectResult, onOpenChange, handleSearch, setResults]);

  const handleHistorySelect = useCallback((query: string) => {
    handleSearch(query);
  }, [handleSearch]);

  const showActions = activeTypes.has('action') && filteredActions.length > 0 && (search.length === 0 || search.length >= 1);

  // R2-INB-019: as setas percorrem UMA sequência — a mesma que a tela renderiza
  // (tags sugeridas > ações rápidas > resultados). Antes o `total` era só
  // `tagSuggestions.length`/`results.length`: com a lista vazia o módulo dava `NaN`
  // e as ações rápidas visíveis ficavam fora da navegação e do Enter.
  const navigationTargets = useMemo<NavigationTarget[]>(() => {
    if (tagSuggestions.length > 0) return tagSuggestions.map((tag) => ({ kind: 'tag', tag }));
    const targets: NavigationTarget[] = [];
    if (showActions) filteredActions.forEach((action) => targets.push({ kind: 'action', action }));
    results.forEach((result) => targets.push({ kind: 'result', result }));
    return targets;
  }, [tagSuggestions, showActions, filteredActions, results]);

  // O `GlobalSearchResults` destaca pelo índice DELE: quantos alvos vêm antes dos resultados.
  const resultsOffset = tagSuggestions.length > 0 ? 0 : showActions ? filteredActions.length : 0;

  // A lista muda (chegada assíncrona de resultados, troca de filtro, tag escolhida) sem
  // passar por `handleSearch`: o índice não pode sobrar fora dela.
  useEffect(() => {
    setSelectedIndex((prev) => normalizeNavIndex(prev, navigationTargets.length));
  }, [navigationTargets.length, setSelectedIndex]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      const total = navigationTargets.length;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (total === 0) return;
        setSelectedIndex((p) => (normalizeNavIndex(p, total) + 1) % total);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (total === 0) return;
        setSelectedIndex((p) => (normalizeNavIndex(p, total) - 1 + total) % total);
      } else if (e.key === 'Enter' && total > 0) {
        e.preventDefault();
        const target = navigationTargets[normalizeNavIndex(selectedIndex, total)];
        if (target.kind === 'tag') handleTagSelect(target.tag);
        else if (target.kind === 'action') target.action.action();
        else handleSelect(target.result);
      } else if (e.key === 'Escape') onOpenChange(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, navigationTargets, selectedIndex, handleSelect, handleTagSelect, onOpenChange, setSelectedIndex]);

  const activeFiltersCount = (activeTypes.size < 5 ? 1 : 0) + (dateFilter !== 'all' ? 1 : 0) + (selectedTags.length > 0 ? 1 : 0) + (mediaTypeFilter !== 'all' ? 1 : 0);
  const showHistory = search.length === 0 && history.length > 0 && tagSuggestions.length === 0;

  const handleClearFilters = useCallback(() => {
    resetFilters();
  }, [resetFilters]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-2xl p-0 overflow-hidden">
        <DialogTitle className="sr-only">Busca de mensagens</DialogTitle>
        <div className="p-4 border-b border-border">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Command className="h-3 w-3" />
              <span>Pressione</span>
              <kbd className="px-1.5 py-0.5 bg-muted rounded text-3xs font-mono">Ctrl</kbd>
              <span>+</span>
              <kbd className="px-1.5 py-0.5 bg-muted rounded text-3xs font-mono">K</kbd>
              <span>para abrir a busca</span>
            </div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <kbd className="px-1.5 py-0.5 bg-muted rounded text-3xs font-mono">↑↓</kbd>
              <span>navegar</span>
              <kbd className="px-1.5 py-0.5 bg-muted rounded text-3xs font-mono">Enter</kbd>
              <span>selecionar</span>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input aria-label="Buscar mensagens, imagens, vídeos, links... Use # para tags"
              value={search}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Buscar mensagens, imagens, vídeos, links... Use # para tags"
              className="pl-10 pr-20 h-12 text-lg"
              autoFocus
            />
            <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {search && (
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Limpar busca" onClick={() => { handleSearch(''); setResults([]); }}>
                  <X className="h-4 w-4" />
                </Button>
              )}
              <Button variant={showFilters ? 'secondary' : 'ghost'} size="icon" className="h-8 w-8 relative" aria-label="Filtros" onClick={() => setShowFilters(!showFilters)}>
                <Filter className="h-4 w-4" />
                {activeFiltersCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 w-4 bg-primary text-primary-foreground text-3xs rounded-full flex items-center justify-center">
                    {activeFiltersCount}
                  </span>
                )}
              </Button>
            </div>
          </div>

          {selectedTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {selectedTags.map((tagId) => {
                const tag = allTags.find(t => t.id === tagId);
                if (!tag) return null;
                return (
                  <Badge key={tagId} variant="secondary" className="gap-1 pr-1" style={{ backgroundColor: `${tag.color}20`, color: tag.color, borderColor: tag.color }}>
                    <Tag className="h-3 w-3" />
                    {tag.name}
                    <Button variant="ghost" size="icon" className="h-4 w-4 ml-0.5 hover:bg-transparent" aria-label={`Remover tag ${tag.name}`} onClick={() => removeTag(tagId)}>
                      <X className="h-3 w-3" />
                    </Button>
                  </Badge>
                );
              })}
            </div>
          )}

          <GlobalSearchFilters
            show={showFilters}
            activeTypes={activeTypes}
            dateFilter={dateFilter}
            mediaTypeFilter={mediaTypeFilter}
            activeFiltersCount={activeFiltersCount}
            onToggleType={toggleType}
            onSetDateFilter={setDateFilter}
            onSetMediaTypeFilter={setMediaTypeFilter}
            onClearFilters={handleClearFilters}
          />
        </div>

        <ScrollArea className="max-h-96">
          {tagSuggestions.length > 0 && (
            <div className="p-2 border-b border-border">
              <div className="px-2 pb-2 text-xs text-muted-foreground flex items-center gap-1">
                <Tag className="h-3 w-3" /> Tags sugeridas
              </div>
              {tagSuggestions.map((tag, index) => (
                <button key={tag.id} onClick={() => handleTagSelect(tag)} className={`w-full text-left p-2 rounded-lg flex items-center gap-2 transition-colors ${index === selectedIndex ? 'bg-muted' : 'hover:bg-muted/50'}`}>
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: tag.color }} />
                  <span className="text-sm">{tag.name}</span>
                </button>
              ))}
            </div>
          )}

          {showActions && tagSuggestions.length === 0 && (
            <div className="p-2 border-b border-border">
              <div className="px-2 pb-2 text-xs text-muted-foreground flex items-center gap-1">
                <Zap className="h-3 w-3" /> Ações rápidas
              </div>
              {filteredActions.map((action, index) => (
                <button key={action.id} onClick={() => action.action()} className={`w-full text-left p-2 rounded-lg flex items-center gap-3 transition-colors ${index === selectedIndex ? 'bg-muted' : 'hover:bg-muted/50'}`}>
                  <div className="p-2 rounded-full bg-accent/10 text-accent">{action.icon}</div>
                  <div className="flex-1">
                    <span className="text-sm font-medium">{action.title}</span>
                    <p className="text-xs text-muted-foreground">{action.description}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </button>
              ))}
            </div>
          )}

          {showHistory && (
            <div className="p-2">
              <div className="px-2 pb-2 flex items-center justify-between">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <History className="h-3 w-3" /> Buscas recentes
                </span>
                <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={clearHistory}>
                  <Trash2 className="h-3 w-3 mr-1" /> Limpar
                </Button>
              </div>
              {history.map((item) => (
                <button key={item.timestamp} onClick={() => handleHistorySelect(item.query)} className="w-full text-left p-2 rounded-lg hover:bg-muted/50 transition-colors flex items-center justify-between group">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">{item.query}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.resultCount !== undefined && <span className="text-xs text-muted-foreground">{item.resultCount} resultados</span>}
                    <Button variant="ghost" size="icon" className={`h-6 w-6 ${HOVER_REVEAL_TAP}`} aria-label="Remover do histórico" onClick={(e) => { e.stopPropagation(); removeFromHistory(item.query); }}>
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                </button>
              ))}
            </div>
          )}

          <GlobalSearchResults
            results={results}
            isLoading={isLoading}
            search={search}
            selectedIndex={selectedIndex - resultsOffset}
            hasTagSuggestions={tagSuggestions.length > 0}
            onSelect={handleSelect}
          />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
