import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, Inbox, RefreshCw, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/auth/useAuth';
import {
  discardOfflineQueuedMessage,
  listOfflineQueueForCurrentUser,
  retryOfflineQueuedMessage,
  subscribeOfflineQueue,
} from '@/services/outbound-message.service';
import type { OfflineQueuedMessage } from '@/lib/offlineQueue';

interface OfflineQueueIndicatorProps {
  className?: string;
}

/**
 * E009: fila de envio pendente do usuário. Antes a fila era invisível: a mensagem
 * que não saia ficava no IndexedDB sem o atendente saber, e a que desistia
 * (erro permanente ou tentativas esgotadas) ficava presa para sempre. Aqui o
 * pendente aparece e o item que desistiu ganha "Reenviar" e "Descartar".
 */
const QUEUE_STATUS_LABEL: Record<string, string> = {
  failed: 'não enviada',
  pending: 'aguardando envio',
};

export function OfflineQueueIndicator({ className }: OfflineQueueIndicatorProps) {
  const { session } = useAuth();
  const userId = session?.user?.id ?? null;
  const [itens, setItens] = useState<OfflineQueuedMessage[]>([]);
  const [aberto, setAberto] = useState(false);
  const [processando, setProcessando] = useState<string | null>(null);
  // Descartar joga fora o texto do atendente: pede um segundo clique.
  const [confirmando, setConfirmando] = useState<string | null>(null);

  useEffect(() => {
    // Sem sessão não h? fila a mostrar: a lista fica vazia pela leitura abaixo.
    if (!userId) return;
    let ativo = true;
    const recarregar = () => {
      void listOfflineQueueForCurrentUser()
        .then((fila) => {
          if (ativo) setItens(fila);
        })
        .catch(() => {
          // Leitura da fila falhou: o indicador apenas não aparece.
        });
    };
    recarregar();
    const cancelar = subscribeOfflineQueue(recarregar);
    return () => {
      ativo = false;
      cancelar();
    };
  }, [userId]);

  if (!userId || itens.length === 0) return null;

  const falhados = itens.filter((item) => item.failed).length;

  const agir = async (id: string, acao: () => Promise<void>) => {
    setProcessando(id);
    try {
      await acao();
    } finally {
      setProcessando(null);
      setItens(await listOfflineQueueForCurrentUser().catch(() => []));
    }
  };

  return (
    <div
      className={cn('fixed bottom-28 right-4 z-40 w-80 max-w-[calc(100vw-2rem)]', className)}
      data-testid="offline-queue-indicator"
    >
      <div
        className={cn(
          'rounded-lg border shadow-lg bg-card text-card-foreground',
          falhados > 0 ? 'border-destructive/50' : 'border-border'
        )}
      >
        <button
          type="button"
          onClick={() => setAberto((valor) => !valor)}
          aria-expanded={aberto}
          className="w-full flex items-center gap-2 px-3 py-2 text-left"
        >
          {falhados > 0 ? <AlertCircle className="w-4 h-4 text-destructive" /> : <Inbox className="w-4 h-4" />}
          <span className="text-sm font-medium">
            {falhados > 0
              ? `${falhados} mensagem(ns) não enviada(s)`
              : `${itens.length} mensagem(ns) aguardando envio`}
          </span>
        </button>

        {aberto && (
          <div className="border-t max-h-64 overflow-y-auto">
            <ul className="divide-y">
              {itens.map((item) => (
                <li key={item.clientMessageId} className="px-3 py-2 space-y-1">
                  <p className="text-xs text-muted-foreground truncate">
                    {item.content || item.caption || '(mídia)'}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn('text-xs', item.failed ? 'text-destructive' : 'text-muted-foreground')}>
                      {QUEUE_STATUS_LABEL[item.failed ? 'failed' : 'pending']}
                      {item.failureReason ? `: ${item.failureReason}` : ''}
                    </span>
                    <div className="flex items-center gap-1">
                      {item.failed && (
                        <button
                          type="button"
                          disabled={processando === item.clientMessageId}
                          onClick={() => void agir(item.clientMessageId, () => retryOfflineQueuedMessage(item.clientMessageId))}
                          className="px-2 py-0.5 rounded text-xs bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                        >
                          Reenviar
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={processando === item.clientMessageId}
                        onClick={() => {
                          if (confirmando !== item.clientMessageId) { setConfirmando(item.clientMessageId); return; }
                          setConfirmando(null);
                          void agir(item.clientMessageId, () => discardOfflineQueuedMessage(item.clientMessageId));
                        }}
                        aria-label={confirmando === item.clientMessageId ? 'Confirmar: descartar a mensagem' : 'Descartar mensagem da fila'}
                        className="p-0.5 rounded text-xs hover:bg-muted disabled:opacity-50"
                      >
                        {confirmando === item.clientMessageId ? 'Descartar?' : <X className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
