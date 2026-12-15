import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { QUEUE_COLORS } from './queueColors';
import { QUEUE_DISTRIBUTIONS, type QueueDistribution } from './queueDistribution';

/** Sentinela do Select de transbordo: o Radix Select não aceita `value=""`. */
const NO_OVERFLOW = 'none';

/** Campos que o formulário de edição precisa conhecer de uma fila existente. */
export interface EditableQueue {
  id: string;
  name: string;
  description: string | null;
  color: string;
  max_wait_time_minutes: number | null;
  /** Roteamento (colunas de `queues`). Opcionais: telas/fixtures antigas não os trazem. */
  distribution?: string;
  sticky_enabled?: boolean;
  max_per_agent?: number | null;
  overflow_queue_id?: string | null;
  paused?: boolean;
}

export type { QueueDistribution };

export interface QueueRoutingUpdates {
  distribution: QueueDistribution;
  sticky_enabled: boolean;
  max_per_agent: number | null;
  overflow_queue_id: string | null;
  paused: boolean;
}

/**
 * Campos de roteamento só entram no payload quando o usuário os altera: uma fila
 * carregada sem eles nunca tem a configuração gravada sobrescrita por um padrão.
 */
export interface QueueUpdates extends Partial<QueueRoutingUpdates> {
  name: string;
  description: string | null;
  color: string;
  max_wait_time_minutes: number | null;
}

export interface OverflowQueueOption {
  id: string;
  name: string;
}

interface EditQueueDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  queue: EditableQueue | null;
  onSubmit: (id: string, updates: QueueUpdates) => Promise<void> | void;
  /**
   * Filas candidatas a transbordo. `undefined` = carregando; `null` = falha ao
   * carregar (o transbordo atual é mantido e o seletor fica bloqueado).
   */
  availableQueues?: OverflowQueueOption[] | null;
}

/**
 * R2-QUE-006 — formulário de edição da fila, usado pelos dois pontos de entrada
 * que anunciavam a ação sem executá-la: o item "Editar" do card (QueuesView) e o
 * botão "Configurar" da página de detalhes (QueueDetails).
 *
 * O formulário só existe enquanto o diálogo está aberto (o conteúdo do Radix
 * desmonta ao fechar), então os campos nascem dos valores atuais da fila e são
 * descartados ao cancelar — sem estado derivado sincronizado por efeito. A
 * gravação é delegada ao `onSubmit` e o diálogo só fecha quando ela resolve.
 */
export function EditQueueDialog({ open, onOpenChange, queue, onSubmit, availableQueues }: EditQueueDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-md max-h-[90vh] overflow-y-auto bg-card border-border/30">
        <DialogHeader>
          <DialogTitle className="text-foreground">Editar Fila</DialogTitle>
        </DialogHeader>
        {queue && (
          <EditQueueForm
            key={queue.id}
            queue={queue}
            onSubmit={onSubmit}
            availableQueues={availableQueues}
            onCancel={() => onOpenChange(false)}
            onSaved={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface EditQueueFormProps {
  queue: EditableQueue;
  onSubmit: (id: string, updates: QueueUpdates) => Promise<void> | void;
  availableQueues?: OverflowQueueOption[] | null;
  onCancel: () => void;
  onSaved: () => void;
}

function toDistribution(value: string | undefined): QueueDistribution {
  const found = QUEUE_DISTRIBUTIONS.find((d) => d.value === value);
  return found ? found.value : 'least_busy';
}

function EditQueueForm({ queue, onSubmit, availableQueues, onCancel, onSaved }: EditQueueFormProps) {
  const [name, setName] = useState(queue.name);
  const [description, setDescription] = useState(queue.description ?? '');
  const [color, setColor] = useState(queue.color || QUEUE_COLORS[0]);
  const [maxWait, setMaxWait] = useState(
    queue.max_wait_time_minutes === null ? '' : String(queue.max_wait_time_minutes)
  );
  const [initialRouting] = useState<QueueRoutingUpdates>(() => ({
    distribution: toDistribution(queue.distribution),
    sticky_enabled: queue.sticky_enabled ?? false,
    max_per_agent: queue.max_per_agent ?? null,
    overflow_queue_id: queue.overflow_queue_id ?? null,
    paused: queue.paused ?? false,
  }));
  const [distribution, setDistribution] = useState<QueueDistribution>(initialRouting.distribution);
  const [sticky, setSticky] = useState(initialRouting.sticky_enabled);
  const [maxPerAgent, setMaxPerAgent] = useState(
    initialRouting.max_per_agent === null ? '' : String(initialRouting.max_per_agent)
  );
  const [overflowId, setOverflowId] = useState<string | null>(initialRouting.overflow_queue_id);
  const [paused, setPaused] = useState(initialRouting.paused);
  const [loading, setLoading] = useState(false);

  const overflowOptions = (availableQueues ?? []).filter((q) => q.id !== queue.id);
  const distributionHelp = QUEUE_DISTRIBUTIONS.find((d) => d.value === distribution)?.help;
  const parsedMaxPerAgent = maxPerAgent.trim() === '' ? null : Number(maxPerAgent);
  const maxPerAgentInvalid =
    parsedMaxPerAgent !== null && (!Number.isInteger(parsedMaxPerAgent) || parsedMaxPerAgent < 1);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const parsedMaxWait = maxWait.trim() === '' ? null : Number(maxWait);
    if (parsedMaxWait !== null && (!Number.isFinite(parsedMaxWait) || parsedMaxWait <= 0)) return;
    if (maxPerAgentInvalid) return;

    const routing: QueueRoutingUpdates = {
      distribution,
      sticky_enabled: sticky,
      max_per_agent: parsedMaxPerAgent,
      overflow_queue_id: overflowId,
      paused,
    };
    const changedRouting: Partial<QueueRoutingUpdates> = {};
    for (const campo of Object.keys(routing) as (keyof QueueRoutingUpdates)[]) {
      if (routing[campo] !== initialRouting[campo]) {
        Object.assign(changedRouting, { [campo]: routing[campo] });
      }
    }

    setLoading(true);
    try {
      await onSubmit(queue.id, {
        name: name.trim(),
        description: description.trim() || null,
        color,
        max_wait_time_minutes: parsedMaxWait,
        ...changedRouting,
      });
      onSaved();
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="edit-queue-name" className="text-foreground">Nome</Label>
        <Input
          id="edit-queue-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex: Suporte Técnico"
          className="bg-muted/20 border-border/30"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="edit-queue-description" className="text-foreground">Descrição</Label>
        <Textarea
          id="edit-queue-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Descreva o propósito desta fila..."
          className="bg-muted/20 border-border/30 resize-none"
          rows={3}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="edit-queue-max-wait" className="text-foreground">Tempo máximo de espera (min)</Label>
        <Input
          id="edit-queue-max-wait"
          type="number"
          min={1}
          value={maxWait}
          onChange={(e) => setMaxWait(e.target.value)}
          placeholder="Ex: 30"
          className="bg-muted/20 border-border/30"
        />
      </div>

      <fieldset className="space-y-3 rounded-md border border-border/30 p-3">
        <legend className="px-1 text-sm font-medium text-foreground">Distribuição automática</legend>

        <div className="space-y-2">
          <Label htmlFor="edit-queue-distribution" className="text-foreground">Método de distribuição</Label>
          <Select value={distribution} onValueChange={(v) => setDistribution(toDistribution(v))}>
            <SelectTrigger id="edit-queue-distribution" className="bg-muted/20 border-border/30">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {QUEUE_DISTRIBUTIONS.map((d) => (
                <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {distributionHelp && <p className="text-xs text-muted-foreground">{distributionHelp}</p>}
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <Label htmlFor="edit-queue-sticky" className="text-foreground">Manter o último atendente do contato</Label>
            <p className="text-xs text-muted-foreground">
              Se ele estiver disponível na fila, o contato volta para quem já o atendeu.
            </p>
          </div>
          <Switch id="edit-queue-sticky" checked={sticky} onCheckedChange={setSticky} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="edit-queue-max-per-agent" className="text-foreground">Limite de conversas por atendente</Label>
          <Input
            id="edit-queue-max-per-agent"
            type="number"
            min={1}
            step={1}
            value={maxPerAgent}
            onChange={(e) => setMaxPerAgent(e.target.value)}
            placeholder="Sem limite"
            aria-invalid={maxPerAgentInvalid}
            className="bg-muted/20 border-border/30"
          />
          <p className={`text-xs ${maxPerAgentInvalid ? 'text-destructive' : 'text-muted-foreground'}`}>
            {maxPerAgentInvalid
              ? 'Use um número inteiro a partir de 1, ou deixe vazio.'
              : 'Vazio = sem limite. Atendente no limite não recebe novas conversas.'}
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="edit-queue-overflow" className="text-foreground">Fila de transbordo</Label>
          <Select
            value={overflowId ?? NO_OVERFLOW}
            onValueChange={(v) => setOverflowId(v === NO_OVERFLOW ? null : v)}
            disabled={!availableQueues}
          >
            <SelectTrigger id="edit-queue-overflow" className="bg-muted/20 border-border/30">
              <SelectValue placeholder="Nenhuma" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_OVERFLOW}>Nenhuma</SelectItem>
              {overflowOptions.map((q) => (
                <SelectItem key={q.id} value={q.id}>{q.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground" role={availableQueues === null ? 'alert' : undefined}>
            {availableQueues === undefined
              ? 'Carregando filas...'
              : availableQueues === null
                ? 'Não foi possível carregar as filas. O transbordo atual é mantido.'
                : 'Sem atendente disponível nesta fila, o contato vai para a fila escolhida.'}
          </p>
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <Label htmlFor="edit-queue-paused" className="text-foreground">Pausar distribuição automática</Label>
            <p className="text-xs text-muted-foreground">
              Novos contatos desta fila ficam sem atendente e não transbordam; a fila também deixa de ser a
              padrão para contatos sem fila.
            </p>
          </div>
          <Switch id="edit-queue-paused" checked={paused} onCheckedChange={setPaused} />
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label className="text-foreground">Cor</Label>
        <div className="flex gap-2 flex-wrap">
          {QUEUE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Cor ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={`w-8 h-8 rounded-full transition-all ${
                color === c ? 'ring-2 ring-offset-2 ring-offset-card ring-primary scale-110' : 'hover:scale-105'
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel} className="text-muted-foreground">
          Cancelar
        </Button>
        <Button type="submit" disabled={loading || !name.trim() || maxPerAgentInvalid}>
          {loading ? 'Salvando...' : 'Salvar Alterações'}
        </Button>
      </DialogFooter>
    </form>
  );
}
