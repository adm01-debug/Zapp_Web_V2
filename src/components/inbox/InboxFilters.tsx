import { useState, useCallback } from 'react';
import { SlidersHorizontal, X, Calendar, User, MessageCircle, Users, Headphones, Inbox, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { appDayEnd, appDayStart, appMonthStart } from '@/lib/localDay';
import { ptBR } from 'date-fns/locale';
import { useAgents } from '@/hooks/crm/useAgents';
import { useQueues } from '@/hooks/business/useQueues';
import { FILTER_OPTIONS } from './ContactTypeFilter';
import { InboxSavedFiltersMenu } from './InboxSavedFiltersMenu';
import type { InboxFilterPresetContent } from '@/hooks/inbox/useInboxFilterPresets';

/**
 * Ligação do menu "Filtros salvos": o dono da tela entrega o filtro que está
 * aplicado agora (`current`) e recebe de volta o conteúdo do preset escolhido.
 * Enquanto não for passado, o menu não é renderizado (nada de salvar um
 * "filtro atual" adivinhado).
 */
export interface InboxSavedFiltersIntegration {
  current: InboxFilterPresetContent;
  onApply: (content: InboxFilterPresetContent) => void;
}

export interface InboxFiltersState {
  status: string[];
  agentId: string | null;
  dateRange: {
    from: Date | null;
    to: Date | null;
  };
}

interface InboxFiltersProps {
  filters: InboxFiltersState;
  onFiltersChange: (filters: InboxFiltersState) => void;
  showAll?: boolean;
  /**
   * Permissão `inbox.view_all` (não o papel): libera "Mostrar todos" e o filtro por agente.
   * Sem ela os dois controles não aparecem.
   */
  canViewAll?: boolean;
  onShowAllChange?: (v: boolean) => void;
  selectedContactType?: string | null;
  onContactTypeChange?: (v: string | null) => void;
  selectedQueueId?: string | null;
  onQueueChange?: (v: string | null) => void;
  onRefetch?: () => void;
  isRefetching?: boolean;
  /** Menu "Filtros salvos" (status, tipo de contato e fila). Sem ele o menu não aparece. */
  savedFilters?: InboxSavedFiltersIntegration;
}

const STATUS_OPTIONS = [
  { value: 'unread', label: 'Não lidas', icon: '🔵' },
  { value: 'read', label: 'Lidas', icon: '✓' },
  { value: 'pending', label: 'Pendentes', icon: '⏳' },
  { value: 'resolved', label: 'Resolvidas', icon: '✅' },
];

const DATE_PRESETS = [
  { label: 'Hoje', getValue: () => ({ from: appDayStart(0), to: appDayEnd(0) }) },
  { label: '7 dias', getValue: () => ({ from: appDayStart(7), to: appDayEnd(0) }) },
  { label: '30 dias', getValue: () => ({ from: appDayStart(30), to: appDayEnd(0) }) },
  { label: 'Mês', getValue: () => ({ from: appMonthStart(), to: appDayEnd(0) }) },
];

/** Lê as filas só com o painel de filtros aberto: a lista não aparece antes disso. */
function SeletorDeFila({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { queues } = useQueues();
  if (queues.length === 0) return null;
  return (
    <>
      <div className="space-y-2">
        <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1">
          <Headphones className="h-3 w-3" /> Fila
        </Label>
        <Select value={value ?? 'all'} onValueChange={v => onChange(v === 'all' ? null : v)}>
          <SelectTrigger className="h-8 text-xs" aria-label="Fila">
            <SelectValue placeholder="Todas as filas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as filas</SelectItem>
            {queues.map(q => (
              <SelectItem key={q.id} value={q.id}>{q.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Separator />
    </>
  );
}

/** Idem para os atendentes: `useAgents` lê perfis, filas, membros e todos os contatos em atendimento. */
function SeletorDeAgente({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { agents } = useAgents();
  return (
    <div className="space-y-2">
      <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1">
        <User className="h-3 w-3" /> Agente
      </Label>
      <Select value={value ?? 'all'} onValueChange={v => onChange(v === 'all' ? null : v)}>
        <SelectTrigger className="h-8 text-xs" aria-label="Agente">
          <SelectValue placeholder="Todos os agentes" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos os agentes</SelectItem>
          {agents.map(a => (
            <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function InboxFilters({
  filters, onFiltersChange,
  showAll = false, canViewAll = false, onShowAllChange,
  selectedContactType = null, onContactTypeChange,
  selectedQueueId = null, onQueueChange,
  onRefetch, isRefetching = false,
  savedFilters,
}: InboxFiltersProps) {
  const [isOpen, setIsOpen] = useState(false);
  const canShowAll = canViewAll;

  const activeFiltersCount =
    filters.status.length +
    (filters.agentId ? 1 : 0) +
    (filters.dateRange.from ? 1 : 0) +
    (selectedContactType && selectedContactType !== 'all' ? 1 : 0) +
    (selectedQueueId ? 1 : 0) +
    (showAll ? 1 : 0);

  // 'Todos os tipos' (valor 'all') é ausência de filtro: o botão fica marcado
  // com `null` (estado inicial) e a URL legada com `'all'` também é reconhecida.
  const isContactTypeSelected = (value: string) =>
    (selectedContactType ?? 'all') === value;

  const isDatePresetSelected = (preset: typeof DATE_PRESETS[number]) => {
    if (!filters.dateRange.from || !filters.dateRange.to) return false;
    const range = preset.getValue();
    return (
      !!range.from &&
      !!range.to &&
      range.from.getTime() === filters.dateRange.from.getTime() &&
      range.to.getTime() === filters.dateRange.to.getTime()
    );
  };

  const triggerBadgeCount = activeFiltersCount;

  const toggleStatus = useCallback((status: string) => {
    const newStatus = filters.status.includes(status)
      ? filters.status.filter(s => s !== status)
      : [...filters.status, status];
    onFiltersChange({ ...filters, status: newStatus });
  }, [filters, onFiltersChange]);

  const clearFilters = useCallback(() => {
    onFiltersChange({ status: [], agentId: null, dateRange: { from: null, to: null } });
    if (onShowAllChange) onShowAllChange(false);
    if (onContactTypeChange) onContactTypeChange(null);
    if (onQueueChange) onQueueChange(null);
  }, [onFiltersChange, onShowAllChange, onContactTypeChange, onQueueChange]);

  return (
    <div className="flex items-center gap-2">
      {savedFilters && (
        <InboxSavedFiltersMenu current={savedFilters.current} onApply={savedFilters.onApply} />
      )}
      {onRefetch && (
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={onRefetch}
          disabled={isRefetching}
          title="Atualizar"
        >
          <RefreshCw className={cn('h-4 w-4', isRefetching && 'animate-spin')} />
        </Button>
      )}
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="relative">
            <SlidersHorizontal className="h-4 w-4 mr-2" />
            Filtros
            {triggerBadgeCount > 0 && (
              <Badge variant="default" className="ml-1 h-4 min-w-4 px-1 text-xs">
                {triggerBadgeCount}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-4" align="end">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-medium text-sm">Filtros</h4>
              {activeFiltersCount > 0 && (
                <Button variant="ghost" size="sm" onClick={clearFilters} className="h-6 text-xs">
                  <X className="h-3 w-3 mr-1" /> Limpar
                </Button>
              )}
            </div>

            <Separator />

            {/* Status */}
            <div className="space-y-2">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                <MessageCircle className="h-3 w-3" /> Status
              </Label>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Status">
                {STATUS_OPTIONS.map(opt => (
                  <Button
                    key={opt.value}
                    variant={filters.status.includes(opt.value) ? 'default' : 'outline'}
                    size="sm"
                    className="h-7 text-xs"
                    aria-pressed={filters.status.includes(opt.value)}
                    onClick={() => toggleStatus(opt.value)}
                  >
                    {opt.icon} {opt.label}
                  </Button>
                ))}
              </div>
            </div>

            <Separator />

            {/* Tipo de contato */}
            {onContactTypeChange && (
              <>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                    <Users className="h-3 w-3" /> Tipo de Contato
                  </Label>
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Tipo de Contato">
                    {FILTER_OPTIONS.map(opt => (
                      <Button
                        key={opt.value ?? 'all'}
                        variant={isContactTypeSelected(opt.value) ? 'default' : 'outline'}
                        size="sm"
                        className="h-7 text-xs"
                        aria-pressed={isContactTypeSelected(opt.value)}
                        onClick={() => onContactTypeChange(opt.value === 'all' ? null : opt.value)}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>
                <Separator />
              </>
            )}

            {/* Fila */}
            {onQueueChange && <SeletorDeFila value={selectedQueueId} onChange={onQueueChange} />}

            {/* Agente */}
            {canShowAll && (
              <>
                <SeletorDeAgente value={filters.agentId} onChange={(agentId) => onFiltersChange({ ...filters, agentId })} />
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                    <Inbox className="h-3 w-3" /> Mostrar todos
                  </Label>
                  <Switch
                    checked={showAll}
                    onCheckedChange={onShowAllChange}
                    className="scale-75"
                    aria-label="Mostrar todos"
                  />
                </div>
                <Separator />
              </>
            )}

            {/* Data */}
            <div className="space-y-2">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                <Calendar className="h-3 w-3" /> Período
              </Label>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Período">
                {DATE_PRESETS.map(preset => (
                  <Button
                    key={preset.label}
                    variant={isDatePresetSelected(preset) ? 'default' : 'outline'}
                    size="sm"
                    className="h-7 text-xs"
                    aria-pressed={isDatePresetSelected(preset)}
                    onClick={() => onFiltersChange({ ...filters, dateRange: preset.getValue() })}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
              {filters.dateRange.from && (
                <p className="text-xs text-muted-foreground">
                  {format(filters.dateRange.from, "dd/MM/yyyy", { locale: ptBR })}
                  {filters.dateRange.to && ` — ${format(filters.dateRange.to, "dd/MM/yyyy", { locale: ptBR })}`}
                </p>
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
