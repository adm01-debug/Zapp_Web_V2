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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { QUEUE_DISTRIBUTIONS, type QueueDistribution } from './queueDistribution';
// Paleta do seletor de cor da fila (tokens do `tokens.css`): vive em `queueColors.ts`
// para o `EditQueueDialog` usar a MESMA lista sem depender deste módulo — as telas
// de teste mockam este diálogo inteiro.
import { QUEUE_COLORS } from './queueColors';

interface CreateQueueDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (queue: { name: string; description: string; color: string; distribution: QueueDistribution }) => void;
}


export function CreateQueueDialog({ open, onOpenChange, onSubmit }: CreateQueueDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(QUEUE_COLORS[0]);
  const [distribution, setDistribution] = useState<QueueDistribution>('least_busy');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setLoading(true);
    try {
      await onSubmit({ name, description, color, distribution });
      setName('');
      setDescription('');
      setColor(QUEUE_COLORS[0]);
      setDistribution('least_busy');
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-md bg-card border-border/30">
        <DialogHeader>
          <DialogTitle className="text-foreground">Nova Fila</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name" className="text-foreground">Nome</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Suporte Técnico"
              className="bg-muted/20 border-border/30"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description" className="text-foreground">Descrição</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva o propósito desta fila..."
              className="bg-muted/20 border-border/30 resize-none"
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="create-queue-distribution" className="text-foreground">Método de distribuição</Label>
            <Select
              value={distribution}
              onValueChange={(v) => setDistribution(QUEUE_DISTRIBUTIONS.find((d) => d.value === v)?.value ?? 'least_busy')}
            >
              <SelectTrigger id="create-queue-distribution" className="bg-muted/20 border-border/30">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {QUEUE_DISTRIBUTIONS.map((d) => (
                  <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {QUEUE_DISTRIBUTIONS.find((d) => d.value === distribution)?.help}
            </p>
          </div>

          <div className="space-y-2">
            <Label className="text-foreground">Cor</Label>
            <div className="flex gap-2 flex-wrap">
              {QUEUE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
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
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="text-muted-foreground"
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={loading || !name.trim()}>
              {loading ? 'Criando...' : 'Criar Fila'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
