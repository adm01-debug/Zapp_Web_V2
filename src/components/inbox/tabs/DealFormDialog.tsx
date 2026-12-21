import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { useCreateDeal, useUpdateDeal } from '@/hooks/crm/useDealMutations';
import type { Crm360Deal, Crm360Stage } from '@/hooks/crm/useContactCrm360';

interface DealFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactId: string;
  stages: Crm360Stage[];
  /** Presente = edicao; ausente = criacao. */
  deal?: Crm360Deal | null;
}

const PRIORITIES = [
  { value: 'low', label: 'Baixa' },
  { value: 'medium', label: 'Media' },
  { value: 'high', label: 'Alta' },
] as const;

/**
 * Criacao e edicao de negocio dentro do CRM 360. Sem este formulario o funil
 * interno (sales_deals) nunca recebia registros e o Zapp nao conseguia registrar
 * uma venda - o motivo pelo qual a substituicao do Bitrix24 ficava incompleta.
 */
export function DealFormDialog({ open, onOpenChange, contactId, stages, deal }: DealFormDialogProps) {
  const isEdit = !!deal;
  const createDeal = useCreateDeal(contactId);
  const updateDeal = useUpdateDeal(contactId);
  const pending = createDeal.isPending || updateDeal.isPending;
  const error = createDeal.error ?? updateDeal.error;

  const [title, setTitle] = useState('');
  const [value, setValue] = useState('');
  const [stageId, setStageId] = useState<string>('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [expectedCloseDate, setExpectedCloseDate] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle(deal?.title ?? '');
    setValue(deal?.value != null ? String(deal.value) : '');
    setStageId(deal?.stage_id ?? stages[0]?.id ?? '');
    setPriority('medium');
    setExpectedCloseDate(deal?.expected_close_date ?? '');
    setNotes('');
    createDeal.reset();
    updateDeal.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deal?.id]);

  const parsedValue = value.trim() === '' ? null : Number(value.replace(',', '.'));
  const valueInvalid = parsedValue != null && (!Number.isFinite(parsedValue) || parsedValue < 0);
  const canSubmit = title.trim().length > 0 && !valueInvalid && stages.length > 0 && !pending;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    const payload = {
      title,
      value: parsedValue,
      expectedCloseDate: expectedCloseDate || null,
      priority,
      notes: notes.trim() || null,
    };
    if (isEdit && deal) {
      await updateDeal.mutateAsync({ dealId: deal.id, ...payload });
    } else {
      await createDeal.mutateAsync({ contactId, ...payload, stageId: stageId || null });
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="deal-form-dialog">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar negocio' : 'Novo negocio'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Atualize os dados da negociacao deste contato.'
              : 'Registre uma negociacao para acompanhar o funil comercial.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deal-title">Titulo</Label>
            <Input
              id="deal-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: 500 canecas personalizadas"
              maxLength={200}
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="deal-value">Valor (R$)</Label>
              <Input
                id="deal-value"
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="0,00"
                aria-invalid={valueInvalid}
              />
              {valueInvalid && <p className="text-xs text-destructive">Valor invalido</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="deal-date">Previsao de fechamento</Label>
              <Input
                id="deal-date"
                type="date"
                value={expectedCloseDate}
                onChange={(e) => setExpectedCloseDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {!isEdit && (
              <div className="flex flex-col gap-1.5">
                <Label>Etapa</Label>
                <Select value={stageId} onValueChange={setStageId}>
                  <SelectTrigger aria-label="Etapa do funil">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {stages.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <Label>Prioridade</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as 'low' | 'medium' | 'high')}>
                <SelectTrigger aria-label="Prioridade">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deal-notes">Observacoes</Label>
            <Textarea
              id="deal-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              maxLength={2000}
              placeholder="Contexto da negociacao"
            />
          </div>

          {stages.length === 0 && (
            <p className="text-xs text-destructive">
              Nenhuma etapa de funil configurada - nao e possivel criar negocio.
            </p>
          )}
          {error && <p className="text-xs text-destructive">{(error as Error).message}</p>}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {pending ? 'Salvando...' : isEdit ? 'Salvar' : 'Criar negocio'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}