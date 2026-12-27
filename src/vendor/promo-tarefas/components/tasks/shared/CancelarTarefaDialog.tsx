/**
 * A-04: "Cancelar" abre a lista FECHADA de motivos do quadro (a própria ou a
 * padrão: Valor, Prazo, Atendimento, Desistiu). Sem escolher, não cancela — o
 * banco confere de novo (`motivo_cancelamento_obrigatorio`/`_invalido`).
 */
import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useMotivosCancelamento } from '../../../hooks/tasks/usePerda';
import type { WorkItem } from '../../../hooks/tasks/workItem.types';
import type { WorkItemEquipe } from '../../../hooks/tasks/workItemExtra.types';

interface Props {
  item: WorkItem | null;
  onConfirmar: (item: WorkItem, motivo: string) => void;
  onFechar: () => void;
}

export function CancelarTarefaDialog({ item, onConfirmar, onFechar }: Props) {
  const quadroId = (item as WorkItemEquipe | null)?.quadro_id ?? null;
  const { motivos, carregando, erro } = useMotivosCancelamento(quadroId, !!item);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  useEffect(() => { setEscolhido(null); }, [item?.id]);

  return (
    <Dialog open={!!item} onOpenChange={(aberto) => { if (!aberto) onFechar(); }}>
      <DialogContent data-testid="cancelar-tarefa-dialog">
        <DialogTitle>Cancelar tarefa</DialogTitle>
        <DialogDescription>
          {item ? `Por que "${item.title}" foi perdida ou cancelada?` : ''}
        </DialogDescription>
        {carregando && <p className="text-xs text-muted-foreground">Carregando motivos…</p>}
        {erro && <p role="alert" className="text-xs text-destructive">Não deu para carregar os motivos. Tente de novo.</p>}
        {!carregando && !erro && motivos.length === 0 && (
          <p role="alert" className="text-xs text-destructive">Este quadro não tem motivos de cancelamento configurados.</p>
        )}
        <fieldset className="flex flex-col gap-1" aria-label="Motivo">
          {motivos.map((m) => (
            <label key={m} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-muted">
              <input
                type="radio"
                name="motivo-cancelamento"
                aria-label={m}
                value={m}
                checked={escolhido === m}
                onChange={() => setEscolhido(m)}
                data-testid="cancelar-motivo"
              />
              {m}
            </label>
          ))}
        </fieldset>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onFechar}>Voltar</Button>
          <Button
            type="button"
            variant="destructive"
            data-testid="cancelar-confirmar"
            disabled={!escolhido || !item}
            onClick={() => { if (item && escolhido) onConfirmar(item, escolhido); }}
          >
            Cancelar tarefa
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
