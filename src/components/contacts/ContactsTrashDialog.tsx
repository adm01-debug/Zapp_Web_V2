import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { RotateCcw, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { mensagemDeErro, type ContactTrashRow } from '@/services/contactTrash.service';
import { useContactsTrash, useContactsTrashActions } from '@/hooks/contacts/useContactsTrash';

interface ContactsTrashDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Refetch do módulo Contatos: restaurar devolve o contato à lista. */
  onChanged?: () => void;
}

function excluidoHa(deletedAt: string): string {
  try {
    return formatDistanceToNow(new Date(deletedAt), { addSuffix: true, locale: ptBR });
  } catch {
    return 'data desconhecida';
  }
}

/**
 * CT-086 — Lixeira de contatos.
 *
 * Antes disso o único caminho de volta de um contato excluído era SQL manual
 * (`restore_contact` tinha zero ocorrências no código). Aqui ficam as duas ações
 * do desenho de retenção: restaurar (mesma permissão de quem excluiu) e nada mais.
 * O dono decidiu guardar tudo: não existe expurgo, então não há botão de apagar
 * de vez nem prazo na tela — o contato excluído fica guardado para sempre.
 */
export function ContactsTrashDialog({ open, onOpenChange, onChanged }: ContactsTrashDialogProps) {
  const [busca, setBusca] = useState('');
  const { rows, isLoading, isError, refetch } = useContactsTrash(busca);
  const { restaurar } = useContactsTrashActions(onChanged);

  const aoRestaurar = (row: ContactTrashRow) => {
    restaurar.mutate([row.id], {
      onSuccess: () => toast.success(`${row.name} voltou para a lista de contatos.`),
      onError: (erro) => toast.error(mensagemDeErro(erro)),
    });
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl" data-testid="lixeira-contatos">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5" aria-hidden="true" />
              Lixeira de contatos
            </DialogTitle>
            <DialogDescription>
              Contatos excluídos ficam guardados aqui para sempre e podem ser restaurados a qualquer momento.
              Nada é apagado de vez: o histórico do cliente não se perde.
            </DialogDescription>
          </DialogHeader>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Buscar por nome, telefone ou empresa"
              aria-label="Buscar na lixeira"
              className="pl-9"
            />
          </div>

          {isLoading && (
            <p role="status" className="py-6 text-sm text-muted-foreground">Carregando a lixeira…</p>
          )}

          {isError && !isLoading && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-3">
              <p className="m-0 text-sm text-destructive">Não foi possível carregar a lixeira.</p>
              <Button variant="outline" size="sm" onClick={() => void refetch()}>Tentar de novo</Button>
            </div>
          )}

          {!isLoading && !isError && rows.length === 0 && (
            <p className="py-6 text-sm text-muted-foreground">
              {busca.trim() ? 'Nenhum contato na lixeira com esse termo.' : 'Lixeira vazia.'}
            </p>
          )}

          {!isLoading && !isError && rows.length > 0 && (
            <ul className="m-0 max-h-[52vh] list-none space-y-2 overflow-y-auto p-0">
              {rows.map((row) => {
                const restaurando = restaurar.isPending && restaurar.variables?.[0] === row.id;
                return (
                  <li
                    key={row.id}
                    data-testid={`lixeira-linha-${row.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[hsl(var(--contacts-line))] bg-[hsl(var(--contacts-raised))] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="m-0 truncate text-sm font-medium text-foreground">{row.name}</p>
                      <p className="m-0 truncate text-xs text-muted-foreground">
                        {[row.phone, row.company].filter(Boolean).join(' · ') || 'Sem telefone ou empresa'}
                      </p>
                      <p className="m-0 mt-1 text-xs text-muted-foreground">
                        Excluído {excluidoHa(row.deleted_at)} · guardado na lixeira
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => aoRestaurar(row)}
                        disabled={restaurando}
                      >
                        <RotateCcw className="mr-1 h-4 w-4" aria-hidden="true" />
                        {restaurando ? 'Restaurando…' : 'Restaurar'}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}