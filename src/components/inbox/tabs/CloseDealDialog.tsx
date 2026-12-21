import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { useCloseDeal } from '@/hooks/crm/useDealMutations';
import type { Crm360Deal } from '@/hooks/crm/useContactCrm360';

interface CloseDealDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactId: string;
  deal: Crm360Deal | null;
  outcome: 'won' | 'lost';
}

/**
 * Fechamento do negocio. "Ganho" e o unico caminho que produz receita atribuida
 * ao contato (o ROI do Talk X depende disso); "perdido" exige motivo para
 * alimentar a analise de perdas que o Bitrix entregava.
 */
export function CloseDealDialog({ open, onOpenChange, contactId, deal, outcome }: CloseDealDialogProps) {
  const closeDeal = useCloseDeal(contactId);
  const [value, setValue] = useState('');
  const [lostReason, setLostReason] = useState('');

  useEffect(() => {
    if (!open) return;
    setValue(deal?.value != null ? String(deal.value) : '');
    setLostReason('');
    closeDeal.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deal?.id]);

  const parsedValue = value.trim() === '' ? null : Number(value.replace(',', '.'));
  const valueInvalid = parsedValue != null && (!Number.isFinite(parsedValue) || parsedValue < 0);
  const needsReason = outcome === 'lost' && lostReason.trim().length === 0;
  const canSubmit = !!deal && !valueInvalid && !needsReason && !closeDeal.isPending;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || !deal) return;
    await closeDeal.mutateAsync({
      dealId: deal.id,
      outcome,
      value: outcome === 'won' ? parsedValue : undefined,
      lostReason: outcome === 'lost' ? lostReason : undefined,
    });
    onOpenChange(false);
  }

  const isWon = outcome === 'won';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="close-deal-dialog">
        <DialogHeader>
          <DialogTitle>{isWon ? 'Fechar como ganho' : 'Fechar como perdido'}</DialogTitle>
          <DialogDescription>
            {isWon
              ? 'Confirme o valor final da venda. O negocio sai do funil e passa a contar como receita.'
              : 'Informe o motivo da perda para alimentar a analise comercial.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <p className="text-sm font-medium truncate">{deal?.title ?? 'Negocio'}</p>

          {isWon ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="deal-final-value">Valor final (R$)</Label>
              <Input
                id="deal-final-value"
                inputMode="decimal"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="0,00"
                aria-invalid={valueInvalid}
                autoFocus
              />
              {valueInvalid && <p className="text-xs text-destructive">Valor invalido</p>}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="deal-lost-reason">Motivo da perda</Label>
              <Textarea
                id="deal-lost-reason"
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value)}
                rows={2}
                maxLength={500}
                placeholder="Ex.: preco acima do orcamento do cliente"
                autoFocus
              />
              {needsReason && <p className="text-xs text-destructive">O motivo e obrigatorio</p>}
            </div>
          )}

          {closeDeal.error && (
            <p className="text-xs text-destructive">{(closeDeal.error as Error).message}</p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={closeDeal.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {closeDeal.isPending ? 'Salvando...' : isWon ? 'Marcar como ganho' : 'Marcar como perdido'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}