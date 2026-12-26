import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, Loader2, Pencil, Tag, Trash2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  useGmail, normalizeGmailLabelName, GMAIL_LABEL_MAX_NAME_LENGTH,
  type EmailLabel, type GmailLabelColor,
} from '@/hooks/integrations/useGmail';
import { useGmailLabelsList } from '@/hooks/integrations/useGmailLabelsList';

/** Recorte da paleta de marcadores do Gmail (a API recusa cor fora da paleta dela). */
const LABEL_COLORS: ReadonlyArray<GmailLabelColor & { name: string }> = [
  { name: 'Vermelho', backgroundColor: '#fb4c2f', textColor: '#ffffff' },
  { name: 'Laranja', backgroundColor: '#ffad47', textColor: '#000000' },
  { name: 'Amarelo', backgroundColor: '#fad165', textColor: '#000000' },
  { name: 'Verde', backgroundColor: '#16a766', textColor: '#ffffff' },
  { name: 'Azul', backgroundColor: '#4a86e8', textColor: '#ffffff' },
  { name: 'Roxo', backgroundColor: '#a479e2', textColor: '#ffffff' },
  { name: 'Rosa', backgroundColor: '#f691b3', textColor: '#000000' },
  { name: 'Cinza', backgroundColor: '#666666', textColor: '#ffffff' },
];

function colorFor(backgroundColor: string): GmailLabelColor | undefined {
  const found = LABEL_COLORS.find((color) => color.backgroundColor === backgroundColor);
  return found && { backgroundColor: found.backgroundColor, textColor: found.textColor };
}

/** Devolve o nome aparado ou a mensagem de recusa (vazio, longo demais ou repetido). */
function checkName(raw: string, labels: EmailLabel[], ignoreId?: string): { name: string } | { error: string } {
  try {
    const name = normalizeGmailLabelName(raw);
    const repeated = labels.some(
      (label) => label.id !== ignoreId && label.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'),
    );
    return repeated ? { error: 'Já existe um marcador com esse nome.' } : { name };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

interface ColorSelectProps {
  label: string;
  emptyOption: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}

function ColorSelect({ label, emptyOption, value, disabled, onChange }: ColorSelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 rounded-md border bg-background px-2 text-sm disabled:opacity-50"
    >
      <option value="">{emptyOption}</option>
      {LABEL_COLORS.map((color) => (
        <option key={color.backgroundColor} value={color.backgroundColor}>{color.name}</option>
      ))}
    </select>
  );
}

function GmailLabelsManager({ onDeleted }: { onDeleted?: (gmailLabelId: string) => void }) {
  const { activeAccount, accountsLoading, accountsError, refetchAccounts, needsReconnect, labelsManagement } = useGmail();
  const accountId = activeAccount?.id;

  const labelsQuery = useGmailLabelsList(accountId);
  const labels = labelsQuery.data ?? [];
  const userLabels = labels.filter((label) => label.label_type === 'user');

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ label: EmailLabel; name: string; color: string; error?: string } | null>(null);
  const [toDelete, setToDelete] = useState<EmailLabel | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = busy || needsReconnect;
  const rootRef = useRef<HTMLDivElement>(null);
  const deleteButtonRef = useRef<HTMLButtonElement | null>(null);

  /** A confirmação não tem gatilho do Radix: sem isto o foco cai no body e o teclado sai do diálogo. */
  const restoreFocus = (event: Event) => {
    event.preventDefault();
    const button = deleteButtonRef.current;
    (button?.isConnected && !button.disabled ? button : rootRef.current)?.focus();
  };

  /** O hook já avisa a falha por toast; aqui só se preserva o que foi digitado. */
  const run = async (mutation: () => Promise<unknown>, onSuccess: () => void) => {
    setBusy(true);
    try {
      await mutation();
      onSuccess();
    } catch {
      // Toast de erro emitido por `useGmailLabelsManagement`.
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (locked) return;
    const checked = checkName(newName, labels);
    if ('error' in checked) { setCreateError(checked.error); return; }
    const color = colorFor(newColor);
    void run(
      () => labelsManagement.createLabel({ name: checked.name, ...(color ? { color } : {}) }),
      () => { setNewName(''); setNewColor(''); },
    );
  };

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    if (!editing || locked) return;
    const checked = checkName(editing.name, labels, editing.label.id);
    if ('error' in checked) { setEditing({ ...editing, error: checked.error }); return; }
    const name = checked.name !== editing.label.name ? checked.name : undefined;
    const color = colorFor(editing.color);
    if (!name && !color) { setEditing(null); return; }
    void run(
      () => labelsManagement.renameLabel(editing.label.gmail_label_id, { ...(name ? { name } : {}), ...(color ? { color } : {}) }),
      () => setEditing(null),
    );
  };

  const handleDelete = (label: EmailLabel) => {
    setToDelete(null);
    void run(
      () => labelsManagement.deleteLabel(label.gmail_label_id),
      () => onDeleted?.(label.gmail_label_id),
    );
  };

  const loadFailed = (!accountId && Boolean(accountsError)) || (labelsQuery.isError && !labelsQuery.data);

  if (loadFailed) {
    return (
      <div role="alert" className="flex flex-col items-center gap-2 py-6 text-center text-sm">
        <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden="true" />
        <p>Não foi possível carregar os marcadores.</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => { void (accountId ? labelsQuery.refetch() : refetchAccounts()); }}
        >
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (accountsLoading || labelsQuery.isLoading) {
    return (
      <div role="status" aria-label="Carregando marcadores" className="flex justify-center py-8">
        <Loader2 className="h-5 w-5 motion-safe:animate-spin text-muted-foreground" aria-hidden="true" />
      </div>
    );
  }

  if (!accountId) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma conta do Gmail ativa.</p>;
  }

  return (
    // `min-w-0`: o DialogContent é grid e, sem isto, um nome comprido alarga a coluna para fora da tela.
    <div ref={rootRef} tabIndex={-1} className="min-w-0 space-y-4 outline-none">
      {needsReconnect && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          A sessão do Gmail expirou. Reconecte a conta para alterar os marcadores.
        </p>
      )}

      <form onSubmit={handleCreate} className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Nome do novo marcador"
            placeholder="Novo marcador"
            value={newName}
            maxLength={GMAIL_LABEL_MAX_NAME_LENGTH}
            disabled={locked}
            onChange={(event) => { setNewName(event.target.value); setCreateError(null); }}
            className="h-9 min-w-0 flex-1 text-sm"
          />
          <ColorSelect label="Cor do novo marcador" emptyOption="Sem cor" value={newColor} disabled={locked} onChange={setNewColor} />
          <Button type="submit" size="sm" disabled={locked || !newName.trim()}>Criar</Button>
        </div>
        {createError && <p role="alert" className="text-xs text-destructive">{createError}</p>}
      </form>

      {userLabels.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Você ainda não tem marcadores personalizados.
        </p>
      ) : (
        <ul aria-label="Marcadores personalizados" className="max-h-72 space-y-1 overflow-y-auto">
          {userLabels.map((label) => (
            <li key={label.id}>
              {editing?.label.id === label.id ? (
                <form onSubmit={handleRename} className="space-y-1 rounded-lg border p-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      autoFocus
                      aria-label={`Novo nome de ${editing.label.name}`}
                      value={editing.name}
                      maxLength={GMAIL_LABEL_MAX_NAME_LENGTH}
                      disabled={locked}
                      onChange={(event) => setEditing({ ...editing, name: event.target.value, error: undefined })}
                      className="h-9 min-w-0 flex-1 text-sm"
                    />
                    <ColorSelect
                      label={`Nova cor de ${editing.label.name}`}
                      emptyOption="Manter cor"
                      value={editing.color}
                      disabled={locked}
                      onChange={(color) => setEditing({ ...editing, color })}
                    />
                  </div>
                  {editing.error && <p role="alert" className="text-xs text-destructive">{editing.error}</p>}
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setEditing(null)}>Cancelar</Button>
                    <Button type="submit" size="sm" disabled={locked}>{busy ? 'Salvando…' : 'Salvar'}</Button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-muted">
                  <Tag className="h-4 w-4 shrink-0" aria-hidden="true" style={label.color ? { color: label.color } : undefined} />
                  <span className="min-w-0 flex-1 truncate text-sm">{label.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0"
                    aria-label={`Editar marcador ${label.name}`}
                    disabled={locked}
                    onClick={() => setEditing({ label, name: label.name, color: '' })}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                    aria-label={`Apagar marcador ${label.name}`}
                    disabled={locked}
                    onClick={(event) => { deleteButtonRef.current = event.currentTarget; setToDelete(label); }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => { if (!open) setToDelete(null); }}>
        <AlertDialogContent onCloseAutoFocus={restoreFocus}>
          <AlertDialogHeader className="min-w-0">
            <AlertDialogTitle>Apagar marcador?</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              O marcador "{toDelete?.name}" será apagado no Gmail e removido de todas as conversas. Os emails não são
              apagados. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { if (toDelete) handleDelete(toDelete); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface GmailLabelsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Avisa quem chamou para sair da pasta de um marcador que deixou de existir. */
  onDeleted?: (gmailLabelId: string) => void;
}

/** Criar, renomear e apagar marcadores do Gmail (só os do usuário, nunca os do sistema). */
export function GmailLabelsDialog({ open, onOpenChange, onDeleted }: GmailLabelsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Gerenciar marcadores</DialogTitle>
          <DialogDescription>As alterações valem também no seu Gmail.</DialogDescription>
        </DialogHeader>
        <GmailLabelsManager onDeleted={onDeleted} />
      </DialogContent>
    </Dialog>
  );
}
