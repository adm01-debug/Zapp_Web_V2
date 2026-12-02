import { useState } from 'react';
import { Loader2, SlidersHorizontal } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { toast } from '@/hooks/ui/use-toast';
import {
  CAPABILITY_KEYS, readCapabilityState, useConnectionCapabilities,
  type CapabilityState, type CapabilityStates, type SaveCapabilitiesResult,
} from '@/hooks/connections/useConnectionCapabilities';

interface ConnectionCapabilitiesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  connectionId: string;
  connectionName: string;
}

/**
 * F60 — o admin DECLARA o que a conexão entrega nos disparos do Multiplix. O padrão
 * de cada capacidade é "Não declarado" (nunca `false`): o worker só recusa o que
 * foi negado explicitamente. Monte só quando abrir: cada abertura relê o jsonb.
 */
export function ConnectionCapabilitiesDialog({ open, onOpenChange, connectionId, connectionName }: ConnectionCapabilitiesDialogProps) {
  const { current, loading, loadError, save } = useConnectionCapabilities(connectionId);

  const handleSave = async (states: CapabilityStates, maxChars: number | null) => {
    let result: SaveCapabilitiesResult;
    try {
      result = await save(states, maxChars);
    } catch {
      result = 'error';
    }
    if (result === 'saved') {
      toast({ title: 'Capacidades salvas', description: connectionName });
      onOpenChange(false);
    } else {
      toast({
        title: 'Capacidades não salvas',
        description: result === 'denied' ? 'Sem permissão para alterar esta conexão.' : 'Não foi possível salvar. Tente de novo.',
        variant: 'destructive',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
            Capacidades de envio — {connectionName}
          </DialogTitle>
          <DialogDescription>
            O que esta conexão entrega nos disparos do Multiplix. "Não declarado" não limita nada;
            "Não suporta" faz o disparo pular o item com o motivo na tela.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-muted-foreground">
            <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
            <span className="ml-2 text-sm">Carregando capacidades…</span>
          </div>
        ) : loadError || !current ? (
          <p role="alert" className="py-8 text-center text-sm text-destructive">{loadError}</p>
        ) : (
          <CapabilitiesForm initial={current} onCancel={() => onOpenChange(false)} onSave={handleSave} />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface CapabilitiesFormProps {
  initial: Record<string, unknown>;
  onCancel: () => void;
  onSave: (states: CapabilityStates, maxChars: number | null) => Promise<void>;
}

function CapabilitiesForm({ initial, onCancel, onSave }: CapabilitiesFormProps) {
  const [states, setStates] = useState<CapabilityStates>(() => ({
    ptt: readCapabilityState(initial.ptt),
    image: readCapabilityState(initial.image),
    video: readCapabilityState(initial.video),
    document: readCapabilityState(initial.document),
  }));
  const [maxCharsText, setMaxCharsText] = useState(() => (typeof initial.max_chars === 'number' ? String(initial.max_chars) : ''));
  const [saving, setSaving] = useState(false);

  const maxCharsTrim = maxCharsText.trim();
  const maxChars = maxCharsTrim === '' ? null : Number(maxCharsTrim);
  const maxCharsInvalid = maxChars !== null && (!Number.isInteger(maxChars) || maxChars < 1);

  const submit = async () => {
    if (maxCharsInvalid || saving) return;
    setSaving(true);
    try {
      await onSave(states, maxChars);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-3">
        {CAPABILITY_KEYS.map(({ cap, label }) => (
          <div key={cap} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">{label}</span>
            <ToggleGroup
              type="single"
              size="sm"
              variant="outline"
              value={states[cap]}
              onValueChange={(v) => { if (v) setStates((prev) => ({ ...prev, [cap]: v as CapabilityState })); }}
              aria-label={label}
            >
              <ToggleGroupItem value="unset" aria-label={`${label}: não declarado`}>Não declarado</ToggleGroupItem>
              <ToggleGroupItem value="yes" aria-label={`${label}: suporta`}>Suporta</ToggleGroupItem>
              <ToggleGroupItem value="no" aria-label={`${label}: não suporta`}>Não suporta</ToggleGroupItem>
            </ToggleGroup>
          </div>
        ))}
        <div className="flex flex-col gap-1">
          <span className="text-sm">Máximo de caracteres por mensagem</span>
          <Input
            aria-label="Máximo de caracteres por mensagem"
            inputMode="numeric"
            value={maxCharsText}
            onChange={(e) => setMaxCharsText(e.target.value)}
            placeholder="Não declarado"
          />
          {maxCharsInvalid && <p className="text-xs text-destructive">Informe um número inteiro maior que zero, ou deixe vazio.</p>}
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={saving}>Cancelar</Button>
        <Button onClick={() => void submit()} disabled={maxCharsInvalid || saving}>
          {saving ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
          Salvar
        </Button>
      </DialogFooter>
    </>
  );
}
