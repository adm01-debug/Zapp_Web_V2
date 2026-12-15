import { useState } from 'react';
import { Mail, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton, SkeletonRegion } from '@/components/ui/skeleton';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { EmailRichTextEditor } from '@/components/gmail/EmailRichTextEditor';
import { sanitizeEmailHtml } from '@/lib/emailHtml';
import {
  EMAIL_SIGNATURE_MAX_HTML,
  EMAIL_SIGNATURE_MAX_NAME,
  emailSignatureErrorMessage,
  useEmailSignatures,
  type EmailSignature,
} from '@/hooks/integrations/useEmailSignatures';

/** `null` = lista; 'new' = criando; assinatura = editando. */
type EditingState = null | 'new' | EmailSignature;

export function EmailSignaturesSettings() {
  const { signatures, isLoading, isError, refetch, create, update, remove, setDefault } = useEmailSignatures();
  const [editing, setEditing] = useState<EditingState>(null);
  const [name, setName] = useState('');
  const [html, setHtml] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [htmlError, setHtmlError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<EmailSignature | null>(null);

  const isSaving = create.isPending || update.isPending;

  const openForm = (target: 'new' | EmailSignature) => {
    setEditing(target);
    setName(target === 'new' ? '' : target.name);
    setHtml(target === 'new' ? '' : target.html);
    setNameError(null);
    setHtmlError(null);
  };

  const closeForm = () => setEditing(null);

  const handleSave = async () => {
    if (!editing) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Informe um nome para a assinatura.');
      return;
    }
    setNameError(null);
    const clean = sanitizeEmailHtml(html);
    if (clean.length > EMAIL_SIGNATURE_MAX_HTML) {
      setHtmlError(`A assinatura passa do limite de ${EMAIL_SIGNATURE_MAX_HTML} caracteres.`);
      return;
    }
    setHtmlError(null);
    try {
      if (editing === 'new') await create.mutateAsync({ name: trimmed, html: clean });
      else await update.mutateAsync({ id: editing.id, name: trimmed, html: clean });
      toast.success('Assinatura salva.');
      closeForm();
    } catch (error) {
      toast.error(emailSignatureErrorMessage(error));
    }
  };

  const handleSetDefault = async (signature: EmailSignature) => {
    try {
      await setDefault.mutateAsync(signature.id);
      toast.success(`"${signature.name}" agora é a assinatura padrão.`);
    } catch (error) {
      toast.error(emailSignatureErrorMessage(error));
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    const target = toDelete;
    setToDelete(null);
    try {
      await remove.mutateAsync(target.id);
      toast.success('Assinatura excluída.');
    } catch (error) {
      toast.error(emailSignatureErrorMessage(error));
    }
  };

  if (isLoading) {
    return (
      <SkeletonRegion className="space-y-3" label="Carregando assinaturas">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </SkeletonRegion>
    );
  }

  if (isError) {
    return (
      <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive space-y-3">
        <p>Não foi possível carregar suas assinaturas de e-mail.</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>Tentar de novo</Button>
      </div>
    );
  }

  if (editing) {
    const previewHtml = sanitizeEmailHtml(html);
    return (
      <div className="space-y-4 rounded-xl border border-border bg-card p-4">
        <h3 className="text-base font-semibold">{editing === 'new' ? 'Nova assinatura' : 'Editar assinatura'}</h3>
        <div className="space-y-1.5">
          <Label htmlFor="email-signature-name">Nome</Label>
          <Input
            id="email-signature-name"
            value={name}
            maxLength={EMAIL_SIGNATURE_MAX_NAME}
            onChange={(event) => { setName(event.target.value); setNameError(null); }}
            placeholder="Ex.: Comercial"
            aria-invalid={nameError ? true : undefined}
          />
          {nameError && <p role="alert" className="text-xs text-destructive">{nameError}</p>}
        </div>
        <div className="space-y-1.5">
          <Label>Conteúdo</Label>
          <EmailRichTextEditor
            key={editing === 'new' ? 'new' : editing.id}
            content={html}
            onChange={(value) => { setHtml(value); setHtmlError(null); }}
            onSubmit={() => void handleSave()}
          />
          <p className={`text-xs ${previewHtml.length > EMAIL_SIGNATURE_MAX_HTML ? 'text-destructive' : 'text-muted-foreground'}`}>
            {previewHtml.length} / {EMAIL_SIGNATURE_MAX_HTML} caracteres
          </p>
          {htmlError && <p role="alert" className="text-xs text-destructive">{htmlError}</p>}
        </div>
        <div className="space-y-1.5">
          <Label>Pré-visualização</Label>
          <div
            data-testid="email-signature-preview"
            className="min-h-[48px] rounded-lg border border-border bg-background p-3 text-sm"
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={closeForm} disabled={isSaving}>Cancelar</Button>
          <Button onClick={() => void handleSave()} disabled={isSaving}>
            {isSaving ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold flex items-center gap-2"><Mail className="h-4 w-4" />Assinatura de e-mail</h3>
          <p className="text-sm text-muted-foreground">
            A assinatura padrão entra automaticamente em e-mails novos, respostas e encaminhamentos. Só você vê e edita as suas.
          </p>
        </div>
        <Button size="sm" onClick={() => openForm('new')} className="gap-1 shrink-0">
          <Plus className="h-4 w-4" />Nova assinatura
        </Button>
      </div>

      {signatures.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Você ainda não tem assinatura.
        </div>
      ) : (
        <ul className="space-y-3">
          {signatures.map((signature) => (
            <li key={signature.id} className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{signature.name}</span>
                  {signature.is_default && <Badge variant="secondary">Padrão</Badge>}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {!signature.is_default && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1"
                      disabled={setDefault.isPending}
                      onClick={() => void handleSetDefault(signature)}
                    >
                      <Star className="h-3.5 w-3.5" />Definir como padrão
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" className="gap-1" onClick={() => openForm(signature)} aria-label={`Editar ${signature.name}`}>
                    <Pencil className="h-3.5 w-3.5" />Editar
                  </Button>
                  <Button variant="ghost" size="sm" className="gap-1 text-destructive" onClick={() => setToDelete(signature)} aria-label={`Excluir ${signature.name}`}>
                    <Trash2 className="h-3.5 w-3.5" />Excluir
                  </Button>
                </div>
              </div>
              <div
                className="rounded-lg border border-border bg-background p-3 text-sm"
                dangerouslySetInnerHTML={{ __html: sanitizeEmailHtml(signature.html) }}
              />
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => { if (!open) setToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir assinatura?</AlertDialogTitle>
            <AlertDialogDescription>
              A assinatura "{toDelete?.name}" será removida e não poderá ser recuperada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleDelete()} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
