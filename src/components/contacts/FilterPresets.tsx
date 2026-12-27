import { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Bookmark, Plus, X, Filter, Check, Pencil, RefreshCw, Star, MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { VALID_TAB_TYPES } from './contactTypeOrder';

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

const STORAGE_KEY = 'contact-filter-presets';

function isValidPreset(p: unknown): p is FilterPreset {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
  const o = p as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.name !== 'string') return false;
  if (o.isDefault !== undefined && typeof o.isDefault !== 'boolean') return false;
  if (!o.filters || typeof o.filters !== 'object' || Array.isArray(o.filters)) return false;
  const f = o.filters as Record<string, unknown>;
  const filterKeys = ['type', 'company', 'jobTitle', 'tag', 'dateRange'] as const;
  return filterKeys.every(k => f[k] === undefined || typeof f[k] === 'string');
}

const hasValidType = (p: FilterPreset) => p.filters.type === undefined || VALID_TAB_TYPES.has(p.filters.type);

/** Lê os presets salvos; `dropped` conta os malformados ou com tipo de contato extinto. */
function readPresets(): { presets: FilterPreset[]; dropped: number } {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return { presets: [], dropped: 0 };
    const presets = parsed.filter(isValidPreset).filter(hasValidType);
    return { presets, dropped: parsed.length - presets.length };
  } catch { return { presets: [], dropped: 0 }; }
}

function savePresets(presets: FilterPreset[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
}

export function FilterPresets({ onApplyPreset, currentFilters }: FilterPresetsProps) {
  const [initial] = useState(readPresets);
  const [presets, setPresets] = useState<FilterPreset[]>(initial.presets);

  useEffect(() => {
    if (initial.dropped === 0) return;
    savePresets(initial.presets);
    toast.info(
      initial.dropped === 1
        ? '1 filtro salvo inválido foi removido'
        : `${initial.dropped} filtros salvos inválidos foram removidos`,
    );
  }, [initial]);
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState('');
  const appliedDefaultRef = useRef(false);

  const hasActiveFilters = Object.values(currentFilters).some(v => v && v !== 'all');

  const handleSave = useCallback(() => {
    if (!newName.trim()) return;
    const preset: FilterPreset = {
      id: crypto.randomUUID(),
      name: newName.trim(),
      filters: { ...currentFilters },
    };
    const updated = [...presets, preset];
    setPresets(updated);
    savePresets(updated);
    setNewName('');
    setSaving(false);
    toast.success(`Filtro "${preset.name}" salvo!`);
  }, [newName, currentFilters, presets]);

  const handleDelete = (id: string) => {
    const updated = presets.filter(p => p.id !== id);
    setPresets(updated);
    savePresets(updated);
    toast.success('Filtro removido');
  };

  /** CT-018 — renomear mantém os filtros; só o rótulo muda. */
  const handleRename = (id: string, name: string) => {
    const nome = name.trim();
    if (!nome) return;
    const updated = presets.map(p => (p.id === id ? { ...p, name: nome } : p));
    setPresets(updated);
    savePresets(updated);
    setRenamingId(null);
    setRenameName('');
    toast.success(`Filtro renomeado para "${nome}"`);
  };

  /** CT-018 — atualizar grava os filtros atuais por cima dos do preset. */
  const handleUpdate = (id: string) => {
    const updated = presets.map(p => (p.id === id ? { ...p, filters: { ...currentFilters } } : p));
    setPresets(updated);
    savePresets(updated);
    const nome = presets.find(p => p.id === id)?.name ?? '';
    toast.success(`Filtro "${nome}" atualizado com os filtros atuais`);
  };

  /** CT-018 — só um padrão por vez; marcar o mesmo de novo o desmarca. */
  const handleToggleDefault = (id: string) => {
    const atual = presets.find(p => p.id === id)?.isDefault === true;
    const updated = presets.map(p => ({ ...p, isDefault: p.id === id ? !atual : false }));
    setPresets(updated);
    savePresets(updated);
    toast.success(atual ? 'Filtro padrão removido' : 'Filtro definido como padrão');
  };

  useEffect(() => {
    if (appliedDefaultRef.current) return;
    const padrao = initial.presets.find(p => p.isDefault);
    if (!padrao) return;
    appliedDefaultRef.current = true;
    onApplyPreset(padrao);
  }, [initial.presets, onApplyPreset]);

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

          {presets.length === 0 && !saving && (
            <p className="text-xs text-muted-foreground py-2 text-center">Nenhum filtro salvo</p>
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
                        if (e.key === 'Enter') handleRename(preset.id, renameName);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      aria-label={`Novo nome do filtro ${preset.name}`}
                      className="h-7 text-xs"
                      autoFocus
                    />
                    <button
                      onClick={() => handleRename(preset.id, renameName)}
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
                          onSelect={() => handleUpdate(preset.id)}
                        >
                          <RefreshCw className="w-3 h-3" />
                          Atualizar com filtros atuais
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-xs gap-1.5"
                          onSelect={() => handleToggleDefault(preset.id)}
                        >
                          <Star className="w-3 h-3" />
                          {preset.isDefault ? 'Remover padrão' : 'Definir como padrão'}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-xs gap-1.5 text-destructive focus:text-destructive"
                          onSelect={() => handleDelete(preset.id)}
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
              <button aria-label="Salvar filtro" onClick={handleSave} className="p-1 text-primary hover:text-primary/80">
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
