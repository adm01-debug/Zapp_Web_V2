import { useRef, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import { AlertTriangle, Check, Flag, Loader2, MessageSquare, RefreshCw, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import {
  REPORT_REASON_LABELS,
  useMessageReports,
  type MessageReport,
  type MessageReportFilter,
} from '@/hooks/security/useMessageReports';
import { openContactChat } from '@/lib/openContactChat';
import { cn } from '@/lib/utils';

const FILTERS: { value: MessageReportFilter; label: string; empty: string }[] = [
  { value: 'open', label: 'Abertas', empty: 'Nenhuma denúncia aberta' },
  { value: 'resolved', label: 'Resolvidas', empty: 'Nenhuma denúncia resolvida' },
  { value: 'dismissed', label: 'Descartadas', empty: 'Nenhuma denúncia descartada' },
  { value: 'all', label: 'Todas', empty: 'Nenhuma denúncia registrada' },
];

const STATUS_LABELS: Record<string, string> = {
  open: 'Aberta',
  resolved: 'Resolvida',
  dismissed: 'Descartada',
};

const MEDIA_LABELS: Record<string, string> = {
  image: 'Imagem',
  video: 'Vídeo',
  audio: 'Áudio',
  document: 'Documento',
  sticker: 'Figurinha',
  location: 'Localização',
};

type Decision = 'resolved' | 'dismissed';

function formatDate(iso: string): string {
  return format(new Date(iso), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
}

function excerpt(report: MessageReport): string {
  // `content` de localização é o JSON das coordenadas.
  if (report.content && report.messageType !== 'location') return report.content;
  return `[${MEDIA_LABELS[report.messageType ?? ''] ?? 'Mensagem sem texto'}]`;
}

export function MessageReportsPanel() {
  const [filter, setFilter] = useState<MessageReportFilter>('open');
  const { reports, total, isLoading, isError, isFetching, refetch, decide, isDeciding } =
    useMessageReports(filter);
  // `open` separado: ao fechar, o diálogo mantém o texto da decisão durante a animação.
  const [confirm, setConfirm] = useState<{ id: string; decision: Decision; open: boolean } | null>(null);
  // `isDeciding` só chega no render seguinte; o ref barra o duplo clique antes disso.
  const sending = useRef(false);
  const closeConfirm = () => setConfirm((current) => current && { ...current, open: false });

  const handleDecide = async () => {
    if (!confirm?.open || sending.current) return;
    sending.current = true;
    try {
      await decide({ id: confirm.id, status: confirm.decision });
      toast.success(confirm.decision === 'resolved' ? 'Denúncia resolvida' : 'Denúncia descartada');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível atualizar a denúncia',
      );
    } finally {
      sending.current = false;
      closeConfirm();
    }
  };

  const renderBody = (emptyTitle: string) => {
    if (isLoading) {
      return (
        <div className="space-y-3" aria-label="Carregando denúncias">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      );
    }
    if (isError) {
      return (
        <div className="py-10 text-center" role="alert">
          <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-destructive" />
          <p className="text-sm font-medium">Não foi possível carregar as denúncias</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => void refetch()}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Tentar de novo
          </Button>
        </div>
      );
    }
    if (reports.length === 0) {
      return (
        <div className="py-10 text-center">
          <Flag className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
          <p className="text-sm font-medium">{emptyTitle}</p>
        </div>
      );
    }
    return (
      <div className="space-y-2">
        <ul className="space-y-2">
          {reports.map((report) => {
            const contact = report.contactName ?? 'contato sem nome';
            return (
              <li key={report.id} className="rounded-lg border border-border bg-card/50 p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">
                    {REPORT_REASON_LABELS[report.reason as keyof typeof REPORT_REASON_LABELS] ?? report.reason}
                  </Badge>
                  <Badge variant="secondary">{STATUS_LABELS[report.status] ?? report.status}</Badge>
                  <span className="text-xs text-muted-foreground">
                    Denunciada por {report.reporterName ?? 'usuário desconhecido'} em{' '}
                    {formatDate(report.createdAt)}
                  </span>
                </div>
                <blockquote className="border-l-2 border-border pl-3 text-sm line-clamp-3 break-words">
                  {excerpt(report)}
                </blockquote>
                {report.note && (
                  <p className="text-sm text-muted-foreground break-words">Observação: {report.note}</p>
                )}
                {report.status !== 'open' && report.resolvedAt && (
                  <p className="text-xs text-muted-foreground">
                    Tratada por {report.resolverName ?? 'usuário desconhecido'} em{' '}
                    {formatDate(report.resolvedAt)}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {report.contactId && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="max-w-full"
                      onClick={() => openContactChat(report.contactId as string)}
                      aria-label={`Abrir conversa com ${contact}`}
                    >
                      <MessageSquare className="mr-2 h-4 w-4" />
                      <span className="min-w-0 truncate">Abrir conversa com {contact}</span>
                    </Button>
                  )}
                  {report.status === 'open' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => setConfirm({ id: report.id, decision: 'resolved', open: true })}
                        disabled={isDeciding}
                      >
                        <Check className="mr-2 h-4 w-4" />
                        Resolver
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10"
                        onClick={() => setConfirm({ id: report.id, decision: 'dismissed', open: true })}
                        disabled={isDeciding}
                      >
                        <X className="mr-2 h-4 w-4" />
                        Descartar
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {total > reports.length && (
          <p className="text-xs text-center text-muted-foreground py-2">
            Exibindo {reports.length} de {total} denúncias
          </p>
        )}
      </div>
    );
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Flag className="h-5 w-5 text-primary" />
              Denúncias de mensagens
            </CardTitle>
            <CardDescription>Mensagens reportadas pela equipe nas conversas.</CardDescription>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void refetch()}
            disabled={isFetching}
            aria-label="Atualizar denúncias"
          >
            <RefreshCw className={cn('h-4 w-4', isFetching && 'animate-spin')} />
          </Button>
        </CardHeader>
        <CardContent>
          <Tabs value={filter} onValueChange={(v) => setFilter(v as MessageReportFilter)}>
            <TabsList className="grid h-auto w-full grid-cols-2 sm:grid-cols-4">
              {FILTERS.map((f) => (
                <TabsTrigger key={f.value} value={f.value}>
                  {f.label}
                </TabsTrigger>
              ))}
            </TabsList>
            {FILTERS.map((f) => (
              <TabsContent key={f.value} value={f.value}>
                {renderBody(f.empty)}
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>

      <AlertDialog open={!!confirm?.open} onOpenChange={(open) => !open && !isDeciding && closeConfirm()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.decision === 'dismissed' ? 'Descartar esta denúncia?' : 'Resolver esta denúncia?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.decision === 'dismissed'
                ? 'Ela sai da fila sem providência. Não é possível reabrir por esta tela.'
                : 'Ela será marcada como tratada em seu nome. Não é possível reabrir por esta tela.'}{' '}
              A mensagem denunciada não é alterada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeciding}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleDecide();
              }}
              disabled={isDeciding}
              className={confirm?.decision === 'dismissed' ? 'bg-destructive hover:bg-destructive/90' : undefined}
            >
              {isDeciding ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Salvando" /> : 'Confirmar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
