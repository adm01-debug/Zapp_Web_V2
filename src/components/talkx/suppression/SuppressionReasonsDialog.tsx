import React, { useState } from 'react';
import { toast } from 'sonner';
import { Check, Pencil, Plus, Power, PowerOff, X } from 'lucide-react';
import { TalkXDialogShell } from '../kit/dialogs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GhostButton, Pill, PrimaryButton } from '@/components/dashboard/overview/DashboardCard';
import { TalkXSkeletonRows, fmtInt } from '../talkxShared';
import { useUserRole } from '@/hooks/system/useUserRole';
import {
  suppressionReasonErrorMessage,
  type SuppressionReasonTone,
  type useTalkXSuppressionReasons,
} from '@/hooks/integrations/useTalkXSuppressionReasons';

const TONE_PILL: Record<SuppressionReasonTone, { label: string; tone: 'info' | 'warning' | 'danger' }> = {
  informativo: { label: 'Informativo', tone: 'info' },
  alerta: { label: 'Alerta', tone: 'warning' },
  'crítico': { label: 'Crítico', tone: 'danger' },
};

/**
 * X070 — "Gerenciar motivos": lista o catálogo `talkx_suppression_reasons` com
 * o uso de cada motivo. Admin/supervisor criam, renomeiam e desativam os
 * motivos que não são do sistema; os do sistema e os demais perfis só leem
 * (a RLS e a guarda do banco aplicam a mesma regra).
 */
export function SuppressionReasonsDialog({ open, onClose, catalog, usage }: {
  open: boolean;
  onClose: () => void;
  catalog: ReturnType<typeof useTalkXSuppressionReasons>;
  /** Registros ativos da lista por `code` do motivo. */
  usage: ReadonlyMap<string, number>;
}) {
  const { isAdmin, isSupervisor } = useUserRole();
  const canEdit = (isAdmin || isSupervisor) && !catalog.isFallback;
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newTone, setNewTone] = useState<SuppressionReasonTone>('alerta');
  const busy = catalog.create.isPending || catalog.update.isPending;

  const saveRename = (code: string) => {
    catalog.update.mutate({ code, patch: { label: editLabel } }, {
      onSuccess: () => { setEditingCode(null); toast.success('Motivo renomeado'); },
      onError: (e) => toast.error(suppressionReasonErrorMessage(e)),
    });
  };

  const toggleActive = (code: string, active: boolean) => {
    catalog.update.mutate({ code, patch: { active } }, {
      onSuccess: () => toast.success(active ? 'Motivo reativado' : 'Motivo desativado'),
      onError: (e) => toast.error(suppressionReasonErrorMessage(e)),
    });
  };

  const createReason = () => {
    catalog.create.mutate({ label: newLabel, tone: newTone }, {
      onSuccess: () => { setNewLabel(''); toast.success('Motivo criado'); },
      onError: (e) => toast.error(suppressionReasonErrorMessage(e)),
    });
  };

  return (
    <TalkXDialogShell
      open={open}
      onClose={onClose}
      title="Motivos de supressão"
      className="max-w-md"
      footer={<GhostButton onClick={onClose}>Fechar</GhostButton>}
    >
      {catalog.isLoading ? (
        <TalkXSkeletonRows rows={4} />
      ) : (
        <>
          {catalog.isFallback && (
            <div role="alert" className="rounded-xl border border-dash-red/40 bg-dash-red/5 p-3">
              <p className="text-xs text-foreground">Não foi possível carregar o catálogo de motivos. Mostrando os motivos do sistema.</p>
              <button type="button" onClick={() => { void catalog.refetch(); }} className="mt-1 text-2xs font-semibold text-foreground-secondary hover:text-foreground">Tentar novamente</button>
            </div>
          )}
          <ul className="divide-y divide-border/50 rounded-lg border border-border/60 max-h-72 overflow-auto">
            {catalog.reasons.map((r) => {
              const usos = usage.get(r.code) ?? 0;
              const editable = canEdit && !r.is_system;
              const renaming = editingCode === r.code;
              return (
                <li key={r.code} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    {renaming ? (
                      <Input
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        aria-label={`Novo nome de ${r.label}`}
                        className="h-8 bg-input/40 border-border/70"
                      />
                    ) : (
                      <p className={`text-[13px] font-medium truncate ${r.active ? 'text-foreground' : 'text-muted-foreground line-through'}`}>{r.label}</p>
                    )}
                    <p className="text-2xs text-foreground-secondary">{usos === 1 ? '1 registro' : `${fmtInt(usos)} registros`}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {r.is_system ? <Pill label="Sistema" tone="muted" /> : <Pill label={TONE_PILL[r.tone].label} tone={TONE_PILL[r.tone].tone} />}
                    {!r.active && <Pill label="Inativo" tone="muted" />}
                    {editable && (renaming ? (
                      <>
                        <button type="button" aria-label={`Salvar nome de ${r.label}`} disabled={busy || !editLabel.trim()} onClick={() => saveRename(r.code)} className="h-7 w-7 inline-flex items-center justify-center rounded-md hover:bg-muted/50 disabled:opacity-50"><Check className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label="Cancelar renomear" onClick={() => setEditingCode(null)} className="h-7 w-7 inline-flex items-center justify-center rounded-md hover:bg-muted/50"><X className="w-3.5 h-3.5" /></button>
                      </>
                    ) : (
                      <>
                        <button type="button" aria-label={`Renomear ${r.label}`} disabled={busy} onClick={() => { setEditingCode(r.code); setEditLabel(r.label); }} className="h-7 w-7 inline-flex items-center justify-center rounded-md hover:bg-muted/50 disabled:opacity-50"><Pencil className="w-3.5 h-3.5" /></button>
                        <button type="button" aria-label={`${r.active ? 'Desativar' : 'Reativar'} ${r.label}`} disabled={busy} onClick={() => toggleActive(r.code, !r.active)} className="h-7 w-7 inline-flex items-center justify-center rounded-md hover:bg-muted/50 disabled:opacity-50">{r.active ? <PowerOff className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}</button>
                      </>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          {canEdit ? (
            <div className="space-y-2 pt-1">
              <Label htmlFor="talkx-new-reason" className="text-xs text-foreground-secondary">Novo motivo</Label>
              <div className="flex gap-2">
                <Input id="talkx-new-reason" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Ex.: Cliente sem interesse" className="bg-input/40 border-border/70" />
                <Select value={newTone} onValueChange={(v) => setNewTone(v as SuppressionReasonTone)}>
                  <SelectTrigger aria-label="Tom do novo motivo" className="w-32 bg-input/40 border-border/70"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(TONE_PILL) as SuppressionReasonTone[]).map((t) => <SelectItem key={t} value={t}>{TONE_PILL[t].label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <PrimaryButton size="sm" icon={Plus} onClick={createReason} disabled={busy || !newLabel.trim()}>Criar motivo</PrimaryButton>
            </div>
          ) : !catalog.isFallback && (
            <p className="text-2xs text-foreground-secondary">Só administradores e supervisores criam, renomeiam ou desativam motivos. Os do sistema não mudam.</p>
          )}
        </>
      )}
    </TalkXDialogShell>
  );
}
