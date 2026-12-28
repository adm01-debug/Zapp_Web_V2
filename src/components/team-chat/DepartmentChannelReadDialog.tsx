import { Eye, Paperclip, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { formatSmartDate } from '@/lib/formatters';
import type { ActiveDepartment } from '@/hooks/team-chat/useActiveDepartments';
import { departmentChannelErrorMessage, useDepartmentChannelRead } from '@/hooks/team-chat/useDepartmentChannelRead';

interface Props {
  department: ActiveDepartment;
  onClose: () => void;
}

/** Canal de um departamento, só para ler. Não há campo de escrever, reagir nem baixar anexo. */
export function DepartmentChannelReadDialog({ department, onClose }: Props) {
  const { data, isLoading, isError, error, refetch, hasNextPage, fetchNextPage, isFetching } =
    useDepartmentChannelRead(department.id, true);
  const messages = (data?.pages ?? []).flat().reverse();

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-border">
          <DialogTitle className="text-lg">Canal {department.name}</DialogTitle>
          <DialogDescription className="flex items-center gap-2">
            <Eye className="w-4 h-4 shrink-0" aria-hidden />
            Só leitura. A sua abertura deste canal ficou registrada na auditoria.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-6 space-y-3">
          {isLoading && [1, 2, 3].map((i) => <Skeleton key={i} className="h-14" data-testid="canal-carregando" />)}

          {isError && (
            <div role="alert" className="text-center py-8 space-y-3">
              <p className="text-sm text-muted-foreground">{departmentChannelErrorMessage(error)}</p>
              <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
                <RefreshCw className="w-4 h-4 mr-2" aria-hidden />Tentar de novo
              </Button>
            </div>
          )}

          {!isLoading && !isError && messages.length === 0 && (
            <p className="text-center py-8 text-sm text-muted-foreground">Nenhuma mensagem neste canal</p>
          )}

          {hasNextPage && !isError && (
            <div className="text-center">
              <Button variant="ghost" size="sm" onClick={() => void fetchNextPage()} disabled={isFetching}>
                Ver mensagens anteriores
              </Button>
            </div>
          )}

          {messages.length > 0 && (
            <ul className="space-y-3" aria-label={`Mensagens do canal ${department.name}`}>
              {messages.map((message) => (
                <li key={message.message_id} className="rounded-md border border-border bg-card p-3 text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium truncate">{message.sender_name ?? 'Colaborador removido'}</span>
                    <time className="text-xs text-muted-foreground shrink-0" dateTime={message.created_at}>
                      {formatSmartDate(message.created_at)}
                    </time>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words">
                    {message.is_deleted ? <em className="text-muted-foreground">Mensagem apagada</em> : message.content}
                  </p>
                  {message.has_attachment && !message.is_deleted && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <Paperclip className="w-3 h-3" aria-hidden />Com anexo, visível só para quem participa do canal
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
