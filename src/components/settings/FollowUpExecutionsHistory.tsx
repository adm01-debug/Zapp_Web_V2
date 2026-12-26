import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Clock, CheckCircle2, XCircle, Loader2, History } from 'lucide-react';
import { GenericEmptyState } from '@/components/ui/GenericEmptyState';
import { toast } from '@/hooks/ui/use-toast';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const STATUS_MAP: Record<string, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  pending: { label: 'Pendente', color: 'bg-warning/20 text-warning border-warning/30', icon: Clock },
  running: { label: 'Em andamento', color: 'bg-info/20 text-info border-info/30', icon: Loader2 },
  active: { label: 'Ativo', color: 'bg-info/20 text-info border-info/30', icon: Loader2 },
  completed: { label: 'Concluído', color: 'bg-success/20 text-success border-success/30', icon: CheckCircle2 },
  cancelled: { label: 'Cancelado', color: 'bg-destructive/20 text-destructive border-destructive/30', icon: XCircle },
  paused: { label: 'Pausado', color: 'bg-warning/20 text-warning border-warning/30', icon: Clock },
};

// Os mesmos estados que o cron `run_followup_sequences` ainda envia.
const CANCELLABLE_STATUSES = ['pending', 'running'];

export function FollowUpExecutionsHistory() {
  const queryClient = useQueryClient();
  const [toCancel, setToCancel] = useState<{ id: string; sequence: string; contact: string } | null>(null);
  const { data: executions = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['followup-executions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('followup_executions')
        .select('*, sequence:followup_sequences(name), contact:contacts(name, phone)')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return data || [];
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('followup_executions')
        .update({ status: 'cancelled', next_step_at: null })
        .eq('id', id)
        .in('status', CANCELLABLE_STATUSES)
        .select('id');
      if (error) throw error;
      // RLS ou execução que o cron acabou de concluir: 0 linhas sem erro do banco.
      if (!data?.length) throw new Error('A execução já terminou ou você não tem permissão para cancelá-la.');
    },
    onSuccess: () => toast({ title: 'Follow-up cancelado' }),
    onError: (e: Error) => toast({ title: 'Não foi possível cancelar', description: e.message, variant: 'destructive' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['followup-executions'] }),
  });

  if (isLoading) return <Skeleton className="h-48 w-full" />;

  if (isError && executions.length === 0) {
    return (
      <Card className="bg-card/50 border-border/50">
        <CardContent className="py-0">
          <GenericEmptyState icon={XCircle} title="Erro ao carregar execuções" description="Não foi possível carregar o histórico de follow-up" actionLabel="Tentar novamente" onAction={() => void refetch()} className="py-8" />
        </CardContent>
      </Card>
    );
  }

  if (executions.length === 0) {
    return (
      <Card className="bg-card/50 border-border/50">
        <CardContent className="py-0">
          <GenericEmptyState icon={History} title="Sem execuções" description="Nenhuma execução de follow-up registrada" className="py-8" />
        </CardContent>
      </Card>
    );
  }

  return (
    // Sem a margem, o botão flutuante do celular cobre o Cancelar da última linha (`!` vence o space-y do pai).
    <Card className="bg-card/50 border-border/50 max-md:!mb-20">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <History className="w-5 h-5 text-primary" />
          Histórico de Execuções
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {/* O `display: table` interno do Radix alarga a lista e tira o botão Cancelar da tela no celular. */}
        <ScrollArea className="max-h-[400px] [&>[data-radix-scroll-area-viewport]]:max-h-[400px] [&>[data-radix-scroll-area-viewport]>div]:!block">
          <div className="divide-y divide-border/50">
            {executions.map((exec) => {
              const cfg = STATUS_MAP[exec.status] || STATUS_MAP.active;
              const Icon = cfg.icon;
              const sequenceName = exec.sequence?.name || 'Sequência removida';
              const contactName = exec.contact?.name || exec.contact?.phone || '—';

              return (
                <div key={exec.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm text-foreground truncate">
                        {sequenceName}
                      </span>
                      <Badge variant="outline" className={`shrink-0 text-3xs ${cfg.color}`}>
                        {cfg.label}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground mt-0.5">
                      <span>{contactName}</span>
                      <span>•</span>
                      <span>Etapa {exec.current_step}</span>
                      <span>•</span>
                      <span>{exec.created_at ? format(new Date(exec.created_at), "dd/MM HH:mm", { locale: ptBR }) : '—'}</span>
                    </div>
                  </div>
                  {CANCELLABLE_STATUSES.includes(exec.status) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 text-destructive hover:text-destructive"
                      aria-label={`Cancelar follow-up ${sequenceName} de ${contactName}`}
                      disabled={cancelMutation.isPending && cancelMutation.variables === exec.id}
                      onClick={() => setToCancel({ id: exec.id, sequence: sequenceName, contact: contactName })}
                    >
                      Cancelar
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </CardContent>
      <AlertDialog open={toCancel !== null} onOpenChange={(open) => { if (!open) setToCancel(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar follow-up?</AlertDialogTitle>
            <AlertDialogDescription>
              Os próximos passos da sequência "{toCancel?.sequence}" para {toCancel?.contact} não serão enviados.
              Mensagens que já entraram na fila não são desfeitas. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { if (toCancel) cancelMutation.mutate(toCancel.id); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Cancelar follow-up
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
