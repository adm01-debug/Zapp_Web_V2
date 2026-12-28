import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Zap, Plus, History } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useAuth } from '@/hooks/auth/useAuth';
import { useAutomations, type AutomationRow } from './useAutomations';
import { AutomationCard } from './AutomationCard';
import { AutomationEditorDialog } from './AutomationEditorDialog';
import { AutomationExecutionsPanel } from './AutomationExecutionsPanel';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function AutomationsManager() {
  const { user } = useAuth();
  const { automations, isLoading, createMutation, updateMutation, deleteMutation } = useAutomations();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingAutomation, setEditingAutomation] = useState<AutomationRow | null>(null);
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  // Exclusão é irreversível: um clique só NÃO apaga — abre a confirmação e a
  // mutation só dispara no "Excluir" do diálogo (cancelar não remove nada).
  const [pendingDelete, setPendingDelete] = useState<AutomationRow | null>(null);
  // Histórico de disparos: a tabela automation_executions existia sem leitor
  // nenhum no repositório. run_automations grava uma linha por disparo e nada
  // mostrava o resultado.
  const [historicoOpen, setHistoricoOpen] = useState(false);
  const [historicoAutomacao, setHistoricoAutomacao] = useState<AutomationRow | null>(null);

  const filteredAutomations = useMemo(() => {
    return automations.filter(a => {
      if (filter === 'active') return a.is_active;
      if (filter === 'inactive') return !a.is_active;
      return true;
    });
  }, [automations, filter]);

  const handleToggle = (automation: AutomationRow) => {
    updateMutation.mutate({ id: automation.id, is_active: !automation.is_active } as Partial<AutomationRow> & { id: string });
  };

  // R2-MOD-003 (#386): `mutate` é fire-and-forget — não devolve a confirmação da
  // mutation, então o `await onSave(...)` do diálogo resolvia na hora e o editor
  // fechava antes de o banco responder (o erro só aparecia depois, via toast).
  // `mutateAsync` devolve a Promise da persistência: o diálogo só fecha quando ela
  // resolve e continua aberto (com os campos) quando ela rejeita.
  const handleSave = async (data: Partial<AutomationRow>) => {
    if (editingAutomation) {
      await updateMutation.mutateAsync({ id: editingAutomation.id, ...data });
    } else {
      await createMutation.mutateAsync({ ...data, created_by: user?.id });
    }
  };

  const handleDuplicate = (automation: AutomationRow) => {
    createMutation.mutate({
      name: `${automation.name} (cópia)`,
      description: automation.description,
      trigger_type: automation.trigger_type,
      trigger_config: automation.trigger_config,
      actions: automation.actions,
      is_active: false,
      created_by: user?.id,
    } as Omit<AutomationRow, 'id' | 'created_at' | 'updated_at' | 'trigger_count' | 'last_triggered_at'>);
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader><Skeleton className="h-6 w-48" /></CardHeader>
        <CardContent className="space-y-3">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-24" />)}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2"><Zap className="w-5 h-5 text-primary" />Automações</CardTitle>
            <CardDescription>Configure respostas e ações automáticas</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select value={filter} onValueChange={(v) => setFilter(v as 'all' | 'active' | 'inactive')}>
              <SelectTrigger aria-label="Filtrar automações" className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="active">Ativas</SelectItem>
                <SelectItem value="inactive">Inativas</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => setHistoricoOpen(true)}>
              <History className="w-4 h-4 mr-2" />Histórico
            </Button>
            <Button onClick={() => { setEditingAutomation(null); setEditorOpen(true); }}>
              <Plus className="w-4 h-4 mr-2" />Nova
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-96">
          <div className="space-y-3">
            <AnimatePresence>
              {filteredAutomations.map((automation) => (
                <AutomationCard
                  key={automation.id} automation={automation}
                  onToggle={() => handleToggle(automation)}
                  onEdit={() => { setEditingAutomation(automation); setEditorOpen(true); }}
                  onDelete={() => setPendingDelete(automation)}
                  onDuplicate={() => handleDuplicate(automation)}
                  onHistory={() => { setHistoricoAutomacao(automation); setHistoricoOpen(true); }}
                />
              ))}
            </AnimatePresence>
            {filteredAutomations.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                <Zap className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p className="font-medium">Nenhuma automação encontrada</p>
                <p className="text-sm">Crie sua primeira automação para otimizar o atendimento</p>
              </div>
            )}
          </div>
        </ScrollArea>
      </CardContent>
      <AutomationEditorDialog open={editorOpen} onOpenChange={setEditorOpen} automation={editingAutomation} onSave={handleSave} />

      <Dialog open={historicoOpen} onOpenChange={(open) => { setHistoricoOpen(open); if (!open) setHistoricoAutomacao(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><History className="w-5 h-5 text-primary" />Histórico de disparos</DialogTitle>
            <DialogDescription>
              O que cada automação planejou, aplicou e pulou a cada disparo. Visível para admin e supervisor.
            </DialogDescription>
          </DialogHeader>
          {historicoOpen && <AutomationExecutionsPanel automationId={historicoAutomacao?.id} automationName={historicoAutomacao?.name} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir automação?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete ? <>A automação <span className="font-semibold text-foreground">&quot;{pendingDelete.name}&quot;</span> será removida. </> : null}
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (pendingDelete) deleteMutation.mutate(pendingDelete.id); setPendingDelete(null); }}
            >Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
