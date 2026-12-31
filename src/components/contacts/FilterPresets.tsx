import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Bookmark, Plus, X, Filter, Check, Pencil, RefreshCw, Star, MoreHorizontal } from 'lucide-react';
import { useContactFilterPresets } from '@/hooks/contacts/useContactFilterPresets';

export interface FilterPreset {
  id: string;
  name: string;
  /** CT-018 — preset aplicado automaticamente ao abrir a lista. */
  isDefault?: boolean;
  filters: {
    type?: string;
    company?: string;
    jobTitle?: string;
    tag?: string;
    dateRange?: string;
  };
}

interface FilterPresetsProps {
  onApplyPreset: (preset: FilterPreset) => void;
  currentFilters: FilterPreset['filters'];
}

export function FilterPresets({ onApplyPreset, currentFilters }: FilterPresetsProps) {
  const {
    presets, isLoading, isError, isSaving, saveFilter, updateFilter, deleteFilter, setDefault,
  } = useContactFilterPresets();
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState('');
  const defaultCheckedRef = useRef(false);

  const hasActiveFilters = Object.values(currentFilters).some(v => v && v !== 'all');

  const handleSave = () => {
    const name = newName.trim();
    if (!name || isSaving) return;
    // O campo só fecha depois de gravado: se falhar, o nome digitado continua ali.
    saveFilter({ name, filters: { ...currentFilters } }, {
      onSuccess: () => { setNewName(''); setSaving(false); },
    });
  };

  /** CT-018 — renomear mantém os filtros; só o rótulo muda. */
  const handleRename = (preset: FilterPreset, name: string) => {
    const nome = name.trim();
    if (!nome) return;
    updateFilter({ id: preset.id, name: nome, filters: preset.filters }, {
      onSuccess: () => { setRenamingId(null); setRenameName(''); },
    });
  };

  /** CT-018 — só um padrão por vez; marcar o mesmo de novo o desmarca. */
  const handleToggleDefault = (preset: FilterPreset) => {
    if (preset.isDefault) {
      updateFilter({ id: preset.id, name: preset.name, filters: preset.filters, is_default: false });
    } else {
      setDefault(preset.id);
    }
  };

  // Padrão: uma vez por abertura, e nunca por cima de filtro que a pessoa já escolheu.
  useEffect(() => {
    if (isLoading || isError || defaultCheckedRef.current) return;
    defaultCheckedRef.current = true;
    const padrao = presets.find(p => p.isDefault);
    if (padrao && !hasActiveFilters) onApplyPreset(padrao);
  }, [isLoading, isError, presets, hasActiveFilters, onApplyPreset]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        {/* ZD-099 — no celular o rótulo some e sobrava um botão sem nome acessível;
            `aria-label` mantém o gatilho identificável nos dois tamanhos. */}
        <Button variant="outline" aria-label="Filtros Salvos" className="h-10 min-h-10 px-[11px] rounded-[9px] bg-input border border-border text-[11px] font-medium gap-[7px] shrink-0">
          <Bookmark className="w-[15px] h-[15px]" />
          <span className="hidden sm:inline">Filtros Salvos</span>
          {presets.length > 0 && (
            <span className="grid place-items-center min-w-[19px] min-h-[19px] px-[5px] rounded-[5px] bg-muted text-muted-foreground text-[11px] font-medium">{presets.length}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3 rounded-[11px]" align="start">
        <div className="space-y-3">
          <p className="text-xs font-semibold text-foreground">Filtros Salvos</p>

          {isError ? (
            <p role="alert" className="text-xs text-destructive py-2 text-center">Não foi possível carregar seus filtros</p>
          ) : presets.length === 0 && !saving && (
            <p className="text-xs text-muted-foreground py-2 text-center">
              {isLoading ? 'Carregando filtros...' : 'Nenhum filtro salvo'}
            </p>
          )}

          <AnimatePresence>
            {presets.map(preset => (
              <motion.div
                key={preset.id}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-center gap-2"
              >
                {renamingId === preset.id ? (
                  <div className="flex items-center gap-1.5 flex-1">
                    <Input
                      value={renameName}
                      onChange={e => setRenameName(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleRename(preset, renameName);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      aria-label={`Novo nome do filtro ${preset.name}`}
                      className="h-7 text-xs"
                      autoFocus
                    />
                    <button
                      onClick={() => handleRename(preset, renameName)}
                      aria-label="Confirmar novo nome"
                      className="p-1 text-primary hover:text-primary/80"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setRenamingId(null)}
                      aria-label="Cancelar renomeação"
                      className="p-1 text-muted-foreground hover:text-foreground"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="flex-1 justify-start h-7 text-xs gap-1.5 min-w-0"
                      onClick={() => onApplyPreset(preset)}
                    >
                      {preset.isDefault
                        ? <Star className="w-3 h-3 shrink-0 fill-current text-primary" />
                        : <Filter className="w-3 h-3 shrink-0 text-primary" />}
                      <span className="truncate">{preset.name}</span>
                      {preset.isDefault && (
                        <span className="text-[10px] font-normal text-muted-foreground shrink-0">padrão</span>
                      )}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          aria-label={`Ações do filtro ${preset.name}`}
                          className="p-1 text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44 rounded-[9px]">
                        <DropdownMenuItem
                          className="text-xs gap-1.5"
                          onSelect={() => { setRenamingId(preset.id); setRenameName(preset.name); }}
                        >
                          <Pencil className="w-3 h-3" />
                          Renomear
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-xs gap-1.5"
                          disabled={!hasActiveFilters}
                          onSelect={() => updateFilter({ id: preset.id, name: preset.name, filters: { ...currentFilters } })}
                        >
                          <RefreshCw className="w-3 h-3" />
                          Atualizar com filtros atuais
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-xs gap-1.5"
                          onSelect={() => handleToggleDefault(preset)}
                        >
                          <Star className="w-3 h-3" />
                          {preset.isDefault ? 'Remover padrão' : 'Definir como padrão'}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-xs gap-1.5 text-destructive focus:text-destructive"
                          onSelect={() => deleteFilter(preset.id)}
                        >
                          <X className="w-3 h-3" />
                          Excluir
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </>
                )}
              </motion.div>
            ))}
          </AnimatePresence>

          {saving ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-1.5"
            >
              <Input aria-label="Nome do filtro"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') setSaving(false); }}
                placeholder="Nome do filtro..."
                className="h-7 text-xs"
                autoFocus
              />
              <button aria-label="Salvar filtro" onClick={handleSave} disabled={isSaving} className="p-1 text-primary hover:text-primary/80">
                <Check className="w-3.5 h-3.5" />
              </button>
              <button aria-label="Cancelar" onClick={() => setSaving(false)} className="p-1 text-muted-foreground hover:text-foreground">
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="w-full h-7 text-xs gap-1.5"
              onClick={() => setSaving(true)}
              disabled={!hasActiveFilters}
            >
              <Plus className="w-3 h-3" />
              {hasActiveFilters ? 'Salvar Filtro Atual' : 'Aplique filtros primeiro'}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
