import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertCircle, BellRing, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useUserRole } from '@/hooks/system/useUserRole';
import {
  useCrisisAlertSync,
  useCrisisRoomAlerts,
  type CrisisAlertRow,
  type CrisisAlertSignal,
} from '@/hooks/business/useCrisisRoomAlerts';

const ERRO_CARGA = 'Não foi possível carregar os alertas de crise. Tente novamente.';

const SEVERIDADE: Record<string, { text: string; border: string; label: string }> = {
  warning: { text: 'text-warning', border: 'border-warning/30', label: 'Atenção' },
  critical: { text: 'text-destructive', border: 'border-destructive/30', label: 'Crítico' },
};

function severidadeDe(alert: CrisisAlertRow) {
  return SEVERIDADE[alert.severity] ?? SEVERIDADE.warning;
}

function haQuanto(iso: string | null): string {
  if (!iso) return '';
  return formatDistanceToNow(new Date(iso), { addSuffix: true, locale: ptBR });
}

interface CrisisAlertsPanelProps {
  /** Métricas da tela; com elas o painel mantém o registro em dia (só supervisor/admin). */
  signals?: CrisisAlertSignal[];
}

/**
 * "Alertas de crise" — registro dos cruzamentos de limiar da Sala de Crise
 * (`public.crisis_room_alerts`): ativos no topo com "Reconhecer", histórico abaixo.
 */
export function CrisisAlertsPanel({ signals }: CrisisAlertsPanelProps) {
  const { isSupervisor } = useUserRole();
  const alerts = useCrisisRoomAlerts();
  useCrisisAlertSync(signals, alerts.active, {
    enabled: isSupervisor && alerts.isReady,
    history: alerts.history,
  });

  const reconhecer = async (id: string) => {
    try {
      const gravou = await alerts.acknowledge(id);
      if (gravou) toast.success('Alerta reconhecido');
      else toast.info('Este alerta já foi encerrado');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erro ao reconhecer o alerta');
    }
  };

  return (
    <section className="space-y-3" aria-label="Alertas de crise">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <BellRing className="w-4 h-4 text-primary" />
        Alertas de crise
      </h3>

      {alerts.isLoading ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : alerts.isError ? (
        <Card>
          <CardContent role="alert" className="p-6 flex flex-col items-center gap-3 text-center">
            <AlertCircle className="w-5 h-5 text-destructive" />
            <p className="text-sm text-destructive">{ERRO_CARGA}</p>
            <Button variant="outline" size="sm" onClick={alerts.refetch}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : alerts.active.length === 0 && alerts.history.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            Nenhum alerta de crise registrado
          </CardContent>
        </Card>
      ) : (
        <>
          {alerts.active.length === 0 ? (
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-success" />
              Nenhum alerta ativo
            </p>
          ) : (
            <ul className="space-y-2">
              {alerts.active.map((alert) => {
                const cfg = severidadeDe(alert);
                return (
                  <li key={alert.id}>
                    <Card className={`border ${cfg.border}`}>
                      <CardContent className="p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className={`text-3xs ${cfg.text}`}>
                              {cfg.label}
                            </Badge>
                            <span className="text-3xs text-muted-foreground">{haQuanto(alert.created_at)}</span>
                          </div>
                          <p className="text-sm">{alert.message}</p>
                        </div>
                        {isSupervisor && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={alerts.acknowledgingId === alert.id}
                            onClick={() => void reconhecer(alert.id)}
                          >
                            Reconhecer
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}

          {alerts.history.length > 0 && (
            <div className="space-y-1">
              <p className="text-3xs uppercase tracking-wide text-muted-foreground">Histórico</p>
              <ul className="divide-y divide-border/40 rounded-lg border border-border/40">
                {alerts.history.map((alert) => (
                  <li key={alert.id} className="p-2 text-xs flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate">{alert.message}</span>
                    <span className="shrink-0 text-3xs text-muted-foreground">
                      {alert.acknowledged_by
                        ? `Reconhecido por ${alerts.names[alert.acknowledged_by] ?? 'supervisor'} ${haQuanto(alert.acknowledged_at)}`
                        : `Normalizou · ${haQuanto(alert.created_at)}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
