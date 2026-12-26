import { useState } from 'react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { Bookmark, Loader2, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { fmtInt } from '@/components/talkx/talkxShared';
import type { MultiplixSearchFilters } from '@/hooks/integrations/useMultiplixAudience';
import {
  MultiplixDispatchEdgeError, useMultiplixAudienceApply, useMultiplixAudienceSave,
} from '@/hooks/integrations/useMultiplixDispatches';
import {
  MULTIPLIX_AUDIENCE_UNCHANGED, MULTIPLIX_SAVED_AUDIENCES_KEY, useMultiplixAudienceDelete,
  useMultiplixAudienceRename, useMultiplixSavedAudiences, type MultiplixSavedAudience,
} from '@/hooks/integrations/useMultiplixSavedAudiences';

const KIND_LABEL = { rule: 'Regra', static_list: 'Lista' } as const;

function hasAnyFilter(f: MultiplixSearchFilters): boolean {
  return Boolean((f.roles && f.roles.length > 0) || f.ramo || f.uf || f.search);
}

function audienceErrorText(error: unknown, fallback: string): string {
  if (error instanceof MultiplixDispatchEdgeError) {
    if (error.code === 'multiplix_over_policy_limit') return 'O público passa do teto de 10.000 empresas por disparo. Refine o público salvo.';
    if (error.code === 'multiplix_audience_not_found') return 'Público não encontrado. Ele pode ter sido apagado.';
  }
  if (error instanceof Error && error.message === MULTIPLIX_AUDIENCE_UNCHANGED) {
    return 'Nada foi alterado: o público já foi apagado ou você não tem permissão.';
  }
  return fallback;
}

interface MultiplixSavedAudiencesProps {
  /** Filtros da última busca (viram a `definition` de um público tipo regra). */
  ruleFilters: MultiplixSearchFilters;
  /** Empresas marcadas agora (viram os membros de um público tipo lista). */
  selectedIds: string[];
  /** Empresas excluídas do disparo: o servidor as tira ao aplicar (exclusão vence inclusão). */
  excludedIds: string[];
  /** Recebe os `company_id` do público aplicado, para unir à seleção. */
  onApply: (companyIds: string[]) => void;
}

/**
 * F75 — salvar a seleção/filtro atual como público e aplicar um público salvo.
 * Salvar e aplicar passam pela edge `multiplix-dispatch` (`audience.save`/`audience.apply`):
 * o público salvo viaja por REFERÊNCIA e é resolvido no servidor sob o JWT.
 * Renomear e excluir vão direto na tabela (a RLS exige dono + admin/supervisor).
 */
export function MultiplixSavedAudiences({ ruleFilters, selectedIds, excludedIds, onApply }: MultiplixSavedAudiencesProps) {
  const queryClient = useQueryClient();
  const saved = useMultiplixSavedAudiences();
  const save = useMultiplixAudienceSave();
  const apply = useMultiplixAudienceApply();
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveKind, setSaveKind] = useState<'rule' | 'static_list'>('static_list');
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const rename = useMultiplixAudienceRename();
  const remove = useMultiplixAudienceDelete();
  const [renaming, setRenaming] = useState<MultiplixSavedAudience | null>(null);
  const [newName, setNewName] = useState('');
  const [deleting, setDeleting] = useState<MultiplixSavedAudience | null>(null);

  const ruleOk = hasAnyFilter(ruleFilters);
  const listOk = selectedIds.length > 0;
  const canConfirmSave = saveName.trim().length > 0 && (saveKind === 'rule' ? ruleOk : listOk) && !save.isPending;

  const submitSave = async () => {
    if (!canConfirmSave) return;
    try {
      const result = await save.mutateAsync(saveKind === 'rule'
        ? { name: saveName.trim(), kind: 'rule', definition: ruleFilters }
        : { name: saveName.trim(), kind: 'static_list', members: { companyIds: selectedIds } });
      toast.success(`Público "${result.name || saveName.trim()}" salvo.`);
      setSaveOpen(false);
      setSaveName('');
      void queryClient.invalidateQueries({ queryKey: MULTIPLIX_SAVED_AUDIENCES_KEY });
    } catch (e) {
      toast.error(audienceErrorText(e, 'Não foi possível salvar o público. Tente de novo.'));
    }
  };

  const applyAudience = async (audienceId: string, audienceName: string) => {
    setApplyingId(audienceId);
    try {
      const result = await apply.mutateAsync({
        audienceId,
        exclude: { companyIds: excludedIds },
      });
      const ids = [...new Set(result.recipients.map((r) => r.company_id).filter(Boolean))];
      if (ids.length === 0) {
        toast.info(`O público "${audienceName}" não trouxe nenhuma empresa elegível agora.`);
        return;
      }
      onApply(ids);
    } catch (e) {
      toast.error(audienceErrorText(e, 'Não foi possível aplicar o público. Tente de novo.'));
    } finally {
      setApplyingId(null);
    }
  };

  const canConfirmRename = renaming !== null && newName.trim().length > 0
    && newName.trim() !== renaming.name && !rename.isPending;

  const submitRename = async () => {
    if (!renaming || !canConfirmRename) return;
    try {
      await rename.mutateAsync({ id: renaming.id, name: newName.trim() });
      toast.success(`Público renomeado para "${newName.trim()}".`);
      setRenaming(null);
    } catch (e) {
      toast.error(audienceErrorText(e, 'Não foi possível renomear o público. Tente de novo.'));
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      toast.success(`Público "${deleting.name}" excluído.`);
    } catch (e) {
      toast.error(audienceErrorText(e, 'Não foi possível excluir o público. Tente de novo.'));
    } finally {
      setDeleting(null);
    }
  };

  const audiences = saved.data?.audiences ?? [];

  return (
    <div className="flex flex-col gap-2 border-b border-border p-4" data-testid="multiplix-publicos-salvos">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
          Públicos salvos
        </span>
        {saved.data?.canSave && (
          <Button variant="outline" size="sm" onClick={() => setSaveOpen(true)}>
            Salvar público
          </Button>
        )}
      </div>

      {saved.isLoading ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" /> Carregando públicos…
        </p>
      ) : saved.isError ? (
        <p role="alert" className="text-xs text-destructive">
          Não foi possível carregar os públicos salvos.{' '}
          <button type="button" className="underline" onClick={() => void saved.refetch()}>Tentar de novo</button>
        </p>
      ) : audiences.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum público salvo ainda.</p>
      ) : (
        <ul className="flex max-h-40 flex-col gap-1 overflow-auto">
          {audiences.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-2 rounded-md px-1 py-1 hover:bg-muted/30">
              <span className="min-w-28 flex-1 truncate text-sm" title={a.name}>{a.name}</span>
              <div className="ml-auto flex items-center gap-1">
                <Badge variant="outline" className="text-3xs">{KIND_LABEL[a.kind]}</Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Aplicar público ${a.name}`}
                  disabled={applyingId !== null}
                  onClick={() => void applyAudience(a.id, a.name)}
                >
                  {applyingId === a.id ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" /> : null}
                  Aplicar
                </Button>
                {saved.data?.canSave && (
                  <>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      aria-label={`Renomear público ${a.name}`}
                      onClick={() => { setNewName(a.name); setRenaming(a); }}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                      aria-label={`Excluir público ${a.name}`}
                      onClick={() => setDeleting(a)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Salvar público</DialogTitle>
            <DialogDescription>
              Regra guarda os filtros da última busca (a lista de empresas é refeita a cada uso).
              Lista guarda as {fmtInt(selectedIds.length)} empresa(s) marcadas agora.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Input aria-label="Nome do público" value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Ex.: Fornecedores SP" maxLength={200} />
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={saveKind}
              onValueChange={(v) => { if (v === 'rule' || v === 'static_list') setSaveKind(v); }}
              aria-label="Tipo do público"
              className="justify-start"
            >
              <ToggleGroupItem value="static_list" aria-label="Lista (empresas marcadas)">Lista (empresas marcadas)</ToggleGroupItem>
              <ToggleGroupItem value="rule" aria-label="Regra (filtros da busca)">Regra (filtros da busca)</ToggleGroupItem>
            </ToggleGroup>
            {saveKind === 'rule' && !ruleOk && (
              <p className="text-xs text-destructive">Busque com ao menos um filtro (público, ramo, UF ou nome) para salvar uma regra.</p>
            )}
            {saveKind === 'static_list' && !listOk && (
              <p className="text-xs text-destructive">Marque ao menos uma empresa para salvar uma lista.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveOpen(false)} disabled={save.isPending}>Cancelar</Button>
            <Button onClick={() => void submitSave()} disabled={!canConfirmSave}>
              {save.isPending ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renaming !== null} onOpenChange={(open) => { if (!open && !rename.isPending) setRenaming(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Renomear público</DialogTitle>
            <DialogDescription>Só o nome muda; as empresas e os filtros salvos continuam os mesmos.</DialogDescription>
          </DialogHeader>
          <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submitRename(); }}>
            <Input aria-label="Novo nome do público" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={200} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenaming(null)} disabled={rename.isPending}>Cancelar</Button>
              <Button type="submit" disabled={!canConfirmRename}>
                {rename.isPending ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
                Renomear
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => { if (!open && !remove.isPending) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir público salvo?</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              O público "{deleting?.name}" será apagado de vez. As empresas e os disparos já criados não mudam.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => { e.preventDefault(); void confirmDelete(); }}
            >
              {remove.isPending ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
