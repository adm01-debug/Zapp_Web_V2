/**
 * ContactCustomFieldsSection — "Campos personalizados" do painel do contato.
 *
 * A tabela `contact_custom_fields` (índice único em contact_id + field_name, RLS
 * de dono do contato ou admin/supervisor) e o hook `useContactCustomFields` já
 * existiam, mas só a pré-visualização do Talk X lia os campos: nenhuma tela
 * gravava. Aqui o atendente lista, adiciona, edita e remove.
 *
 * Gravar é upsert por (contact_id, field_name), então editar trava o nome:
 * renomear criaria um segundo campo e deixaria o antigo para trás.
 */
import { useState, type FormEvent } from 'react';
import { AlertCircle, ListPlus, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useContactCustomFields, type CustomField } from '@/hooks/crm/useContactCustomFields';
import { RESERVED_PLACEHOLDER_KEYS } from '@/components/talkx/kit/personalize';
import { SidebarSection } from './sidebar/SidebarSection';
import { SidebarEmpty } from './sidebar/SidebarEmpty';

interface ContactCustomFieldsSectionProps {
  contactId: string;
  /** posição no stagger de entrada do accordion */
  index: number;
}

/** `{`, `}` e `|` quebram a gramática de `{{nome|padrão}}` do Talk X. */
const INVALID_NAME_CHARS = /[{}|]/;

interface Draft {
  /** campo sendo editado; null = campo novo */
  editing: CustomField | null;
  name: string;
  value: string;
}

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' && err.message) {
    return err.message;
  }
  return fallback;
}

/** Corpo da seção: só monta (e só lê o banco) quando o accordion está aberto. */
function ContactCustomFieldsBody({ contactId }: { contactId: string }) {
  const { fields, isLoading, isError, addField, removeField, refetch } = useContactCustomFields(contactId);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<CustomField | null>(null);
  const [deleting, setDeleting] = useState(false);

  const trimmedName = draft?.name.trim() ?? '';
  const nameHasInvalidChar = INVALID_NAME_CHARS.test(trimmedName);
  const nameIsReserved = RESERVED_PLACEHOLDER_KEYS.has(trimmedName.toLowerCase());
  const nameAlreadyExists = !draft?.editing && fields.some((f) => f.field_name === trimmedName);
  const canSave = !!draft && trimmedName.length > 0 && !nameHasInvalidChar && !saving;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft || !canSave) return;
    setSaving(true);
    try {
      await addField(trimmedName, draft.value.trim(), draft.editing?.field_type ?? 'text');
      toast.success(draft.editing ? 'Campo atualizado' : 'Campo adicionado');
      setDraft(null);
    } catch (err) {
      toast.error(errorMessage(err, 'Não foi possível salvar o campo.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await removeField(pendingDelete.id);
      toast.success('Campo removido');
      if (draft?.editing?.id === pendingDelete.id) setDraft(null);
    } catch (err) {
      toast.error(errorMessage(err, 'Não foi possível remover o campo.'));
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  if (isLoading && fields.length === 0) {
    return (
      <div className="space-y-2" data-testid="campos-carregando">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-6 w-full" />)}
      </div>
    );
  }

  // Falha de leitura não abre o formulário: o atendente não sabe o que já existe.
  if (isError) {
    return (
      <div role="alert" className="space-y-2 rounded-lg border border-destructive/20 bg-destructive/5 p-2.5" data-testid="campos-erro">
        <div className="flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-destructive mt-0.5 shrink-0" aria-hidden="true" />
          <p className="text-xs text-destructive leading-relaxed">
            Não foi possível ler os campos personalizados deste contato.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void refetch()} className="h-7 gap-1 text-xs">
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          Tentar de novo
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {fields.length === 0 && !draft ? (
        <SidebarEmpty cause="campos-vazio" icon={<ListPlus />} message="Nenhum campo personalizado" />
      ) : (
        <ul className="space-y-1.5" data-testid="campos-lista">
          {fields.map((field) => (
            <li key={field.id} className="flex items-start gap-2 rounded-lg bg-background/60 px-2.5 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground truncate">{field.field_name}</p>
                <p className="text-sm text-foreground break-words">{field.field_value || '—'}</p>
              </div>
              <Button
                type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0"
                aria-label={`Editar ${field.field_name}`}
                onClick={() => setDraft({ editing: field, name: field.field_name, value: field.field_value ?? '' })}
                disabled={saving}
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0 text-destructive"
                aria-label={`Remover ${field.field_name}`}
                onClick={() => setPendingDelete(field)}
                disabled={saving || deleting}
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {draft ? (
        <form onSubmit={save} className="space-y-2 rounded-lg border border-border p-2.5" data-testid="campos-form">
          <div className="space-y-1">
            <Label htmlFor="campo-nome" className="text-xs">Nome do campo</Label>
            <Input
              id="campo-nome" value={draft.name} maxLength={100}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              disabled={!!draft.editing || saving}
              placeholder="ex.: cargo, aniversario"
              className="h-8 text-sm"
            />
            {nameHasInvalidChar && (
              <p role="alert" className="text-xs text-destructive">O nome não pode ter {'{'}, {'}'} nem |.</p>
            )}
            {!nameHasInvalidChar && nameIsReserved && (
              <p className="text-xs text-muted-foreground">
                Esse nome já é uma variável do Talk X: o valor fica salvo, mas não substitui {`{{${trimmedName.toLowerCase()}}}`}.
              </p>
            )}
            {nameAlreadyExists && (
              <p className="text-xs text-muted-foreground">Já existe um campo com esse nome: salvar substitui o valor.</p>
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor="campo-valor" className="text-xs">Valor</Label>
            <Input
              id="campo-valor" value={draft.value} maxLength={1000}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              disabled={saving}
              className="h-8 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={!canSave} className="h-7 text-xs">
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)} disabled={saving} className="h-7 text-xs">
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <Button
          type="button" size="sm" variant="outline" className="h-7 gap-1 text-xs"
          onClick={() => setDraft({ editing: null, name: '', value: '' })}
        >
          <Plus className="w-3 h-3" aria-hidden="true" />
          Adicionar campo
        </Button>
      )}

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open && !deleting) setPendingDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover campo?</AlertDialogTitle>
            <AlertDialogDescription>
              O campo "{pendingDelete?.field_name}" sai deste contato e deixa de ser usado nas campanhas do Talk X.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void confirmDelete(); }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Removendo...' : 'Remover'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function ContactCustomFieldsSection({ contactId, index }: ContactCustomFieldsSectionProps) {
  return (
    <SidebarSection
      index={index}
      value="campos"
      tone="purple"
      icon={<ListPlus />}
      title="Campos personalizados"
      subtitle="Dados próprios do cliente"
    >
      {/* key: troca de contato remonta o corpo, sem reaproveitar estado do anterior. */}
      <ContactCustomFieldsBody key={contactId} contactId={contactId} />
    </SidebarSection>
  );
}
