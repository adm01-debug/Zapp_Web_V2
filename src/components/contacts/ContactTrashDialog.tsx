import { useMemo, useState } from 'react';
import { ArchiveRestore, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { useContactTrash, type TrashContact } from '@/hooks/crm/useContactTrash';
import { getAvatarColor, getInitials } from '@/lib/avatar-colors';
import { cn } from '@/lib/utils';

interface ContactTrashDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Chamado depois de restaurar: a tela de contatos refaz lista e agregados. */
  onRestored?: () => void;
}

/** A RPC pode nao existir no ambiente antes da migration CT-086 ser aplicada. */
function mensagemDeErro(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (/could not find the function|does not exist|PGRST202/i.test(msg)) {
    return 'A lixeira ainda nao esta disponivel neste ambiente: a migration CT-086 precisa ser aplicada.';
  }
  if (/permission|permissao|insufficient_privilege/i.test(msg)) {
    return 'Somente admin ou supervisor pode abrir a lixeira de contatos.';
  }
  return 'Nao foi possivel carregar a lixeira agora. Tente novamente.';
}

function formatarExclusao(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function TrashRow({
  contact, checked, onToggle, onRestore, restoring,
}: {
  contact: TrashContact;
  checked: boolean;
  onToggle: (checked: boolean) => void;
  onRestore: () => void;
  restoring: boolean;
}) {
  const palette = getAvatarColor(contact.name || contact.phone);
  return (
    <li className="flex items-center gap-3 rounded-lg border border-border/60 p-3">
      <Checkbox
        checked={checked}
        onCheckedChange={(value) => onToggle(value === true)}
        aria-label={`Selecionar ${contact.name}`}
      />
      <span
        className={cn('grid size-9 shrink-0 place-items-center rounded-full text-xs font-medium', palette.bg, palette.text)}
        aria-hidden="true"
      >
        {contact.avatar_url
          ? <img src={contact.avatar_url} alt="" className="size-9 rounded-full object-cover" />
          : getInitials(contact.name || contact.phone)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{contact.name || contact.phone}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[contact.phone, contact.company].filter(Boolean).join(' · ')}
        </p>
        <p className="truncate text-[11px] text-muted-foreground">
          Excluido em {formatarExclusao(contact.deleted_at)}
          {contact.deleted_by_name ? ` por ${contact.deleted_by_name}` : ''}
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="gap-2 shrink-0"
        onClick={onRestore}
        disabled={restoring}
        aria-label={`Restaurar ${contact.name}`}
      >
        <ArchiveRestore className="size-4" />
        Restaurar
      </Button>
    </li>
  );
}

/**
 * CT-086 -- Tela da lixeira de contatos.
 *
 * O que existia antes: excluir contato era irreversivel pela UI (so soft delete no banco; voltar
 * exigia SQL manual). Esta tela devolve o contato para a listagem normal.
 *
 * Nao existe expurgo definitivo aqui: apagar de vez aos 30 dias e uma decisao de negocio ainda
 * aberta (registrada no card CT-086), entao a tela so restaura.
 */
export function ContactTrashDialog({ open, onOpenChange, onRestored }: ContactTrashDialogProps) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const { contacts, isLoading, error, restore } = useContactTrash(open ? search : '');

  const todasSelecionadas = contacts.length > 0 && selected.length === contacts.length;
  const selecionadas = useMemo(() => new Set(selected), [selected]);

  const restaurar = (ids: string[]) => {
    restore.mutate(ids, {
      onSuccess: () => {
        setSelected([]);
        onRestored?.();
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) setSelected([]); onOpenChange(next); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trash2 className="size-5" />
            Lixeira de contatos
          </DialogTitle>
          <DialogDescription>
            Contatos excluidos continuam guardados e podem voltar para a lista. Restaurar devolve
            o contato com todo o historico.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, telefone, e-mail ou empresa"
              className="pl-9"
              aria-label="Buscar na lixeira"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => restaurar(contacts.map((c) => c.id))}
            disabled={contacts.length === 0 || restore.isPending}
          >
            Restaurar todos
          </Button>
        </div>

        {error ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            {mensagemDeErro(error)}
          </p>
        ) : isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Carregando lixeira…</p>
        ) : contacts.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground" data-trash-empty="">
            Nenhum contato na lixeira{search.trim() ? ' para esta busca' : ''}.
          </p>
        ) : (
          <>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox
                checked={todasSelecionadas}
                onCheckedChange={(value) => setSelected(value === true ? contacts.map((c) => c.id) : [])}
                aria-label="Selecionar todos os contatos da lixeira"
              />
              <span>{contacts.length} na lixeira</span>
              {selected.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{selected.length} selecionado(s)</span>
                  <Button
                    size="sm"
                    className="ml-auto gap-2"
                    onClick={() => restaurar(selected)}
                    disabled={restore.isPending}
                  >
                    <ArchiveRestore className="size-4" />
                    Restaurar selecionados
                  </Button>
                </>
              )}
            </div>

            <ul className="max-h-[52vh] space-y-2 overflow-y-auto pr-1">
              {contacts.map((contact) => (
                <TrashRow
                  key={contact.id}
                  contact={contact}
                  checked={selecionadas.has(contact.id)}
                  onToggle={(checked) => setSelected((prev) => (
                    checked ? [...prev, contact.id] : prev.filter((id) => id !== contact.id)
                  ))}
                  onRestore={() => restaurar([contact.id])}
                  restoring={restore.isPending}
                />
              ))}
            </ul>
          </>
        )}

        {restore.isError && (
          <p role="alert" className="text-sm text-destructive">{mensagemDeErro(restore.error)}</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
