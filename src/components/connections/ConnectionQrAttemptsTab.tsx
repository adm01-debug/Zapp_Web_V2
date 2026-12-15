import { Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { qrAttemptStatusLabel, useQrAttempts } from '@/hooks/inbox/useQrAttempts';

/**
 * Aba "Tentativas de QR" do diálogo de auditoria da conexão: cada geração de QR
 * com o desfecho (aguardando, pareada, expirou, erro). Serve ao suporte para
 * responder "o cliente tentou? quantas vezes? o erro foi do provedor?".
 * A mensagem de erro já vem sanitizada da edge (frase fixa, sem token/telefone).
 */
interface ConnectionQrAttemptsTabProps {
  connectionId: string | null;
  /** Só consulta quando a aba está ativa e o diálogo aberto. */
  enabled: boolean;
}

export function ConnectionQrAttemptsTab({ connectionId, enabled }: ConnectionQrAttemptsTabProps) {
  const { entries, total, failed, page, pageCount, loading, error, setPage } =
    useQrAttempts(connectionId, enabled);

  return (
    <>
      {!loading && !error && total > 0 && (
        <p className="pb-2 text-sm" aria-live="polite">
          {failed} de {total} tentativa{total > 1 ? 's' : ''} falharam nos últimos 30 dias
        </p>
      )}

      <ScrollArea className="h-[330px] pr-3">
        {loading ? (
          <div className="flex items-center justify-center py-10 text-muted-foreground">
            <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
            <span className="ml-2 text-sm">Carregando tentativas…</span>
          </div>
        ) : error ? (
          <p role="alert" className="py-10 text-center text-sm text-destructive">{error}</p>
        ) : entries.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Nenhuma tentativa de QR registrada nos últimos 30 dias.
          </p>
        ) : (
          <ul className="space-y-2">
            {entries.map((entry) => (
              <li key={entry.id} className="rounded-lg bg-muted/30 p-3">
                <p className="text-sm font-medium">{qrAttemptStatusLabel(entry.status)}</p>
                {entry.error_message && (
                  <p className="text-xs text-destructive">{entry.error_message}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  <time dateTime={entry.created_at}>
                    {format(new Date(entry.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                  </time>
                </p>
              </li>
            ))}
          </ul>
        )}
      </ScrollArea>

      <div className="flex items-center justify-between gap-3 pt-2">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {total === 0
            ? 'Nenhuma tentativa'
            : `${total} tentativa${total > 1 ? 's' : ''} — página ${page + 1} de ${pageCount}`}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 0 || loading}
            onClick={() => setPage(page - 1)}
            aria-label="Página anterior das tentativas de QR"
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page + 1 >= pageCount || loading}
            onClick={() => setPage(page + 1)}
            aria-label="Próxima página das tentativas de QR"
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </>
  );
}
