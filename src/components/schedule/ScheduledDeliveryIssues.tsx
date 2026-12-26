/**
 * Agendadas que não saíram (falha ou expiração) ou ainda aguardam confirmação do
 * WhatsApp. O calendário só mostra as pendentes: sem este cartão a falha ficaria
 * invisível para quem agendou.
 */
import { format } from 'date-fns';
import { AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  SCHEDULED_ISSUES_DAYS,
  useScheduledDeliveryIssues,
  type ScheduledDeliveryIssue,
} from '@/hooks/chat/useScheduledDeliveryIssues';
import { ScheduleCalendarView } from './ScheduleCalendarView';

const MOTIVOS: Record<string, string> = {
  envio_falhou: 'O WhatsApp não aceitou o envio. Confira a conversa antes de reagendar.',
  conexao_invalida: 'A conexão do WhatsApp estava desconectada ou indisponível.',
  contato_invalido: 'Contato removido ou sem acesso para quem agendou.',
  contato_bloqueado: 'O contato está bloqueado ou a conversa arquivada.',
  sem_permissao: 'Quem agendou não tem mais permissão para enviar mensagens.',
  autor_inativo: 'O usuário que agendou está inativo.',
};

function explicacao(item: ScheduledDeliveryIssue): string {
  if (item.status === 'sending') return 'Enviando: aguardando a confirmação do WhatsApp.';
  if (item.status === 'expired') return 'Não enviada: passou mais de 15 minutos do horário.';
  return MOTIVOS[item.error_message ?? ''] ?? 'Não foi possível enviar.';
}

export function ScheduledDeliveryIssues() {
  const { data = [], isLoading, isError, refetch } = useScheduledDeliveryIssues();

  return (
    <Card>
      <CardHeader className="border-b border-border/50">
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertCircle className="h-4 w-4 text-destructive" />
          Falhas e envios em andamento (últimos {SCHEDULED_ISSUES_DAYS} dias)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 p-4">
        {isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : isError ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Não foi possível carregar os envios com falha</p>
            <Button variant="outline" size="sm" onClick={() => { void refetch(); }}>
              Tentar novamente
            </Button>
          </div>
        ) : data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum envio com falha ou aguardando confirmação.</p>
        ) : (
          data.map((item) => (
            <div key={item.id} className="rounded-lg border bg-card p-3">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-sm">
                <Badge variant={item.status === 'sending' ? 'secondary' : 'destructive'}>
                  {item.status === 'sending' ? 'Enviando' : item.status === 'expired' ? 'Expirada' : 'Falhou'}
                </Badge>
                <span className="font-medium">{item.contacts?.name ?? 'Contato'}</span>
                <span className="text-muted-foreground">{format(new Date(item.scheduled_at), 'dd/MM HH:mm')}</span>
              </div>
              <p className="line-clamp-1 text-sm text-muted-foreground">{item.content}</p>
              <p className="text-xs">{explicacao(item)}</p>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

export function ScheduleView() {
  return (
    <div className="space-y-4">
      <ScheduleCalendarView />
      <ScheduledDeliveryIssues />
    </div>
  );
}
