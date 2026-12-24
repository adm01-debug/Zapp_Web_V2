import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Wifi, WifiOff, RefreshCw, AlertCircle, Inbox, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/auth/useAuth';
import {
  discardOfflineQueuedMessage,
  listOfflineQueueForCurrentUser,
  retryOfflineQueuedMessage,
  subscribeOfflineQueue,
} from '@/services/outbound-message.service';
import type { OfflineQueuedMessage } from '@/lib/offlineQueue';

interface OfflineIndicatorProps {
  className?: string;
}

export function OfflineIndicator({ className }: OfflineIndicatorProps) {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showReconnecting, setShowReconnecting] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setShowReconnecting(false);
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleRetry = useCallback(() => {
    setShowReconnecting(true);
    // Check connection by trying to fetch a small resource
    fetch('/favicon.ico', { method: 'HEAD', cache: 'no-store' })
      .then(() => {
        setIsOnline(true);
        setShowReconnecting(false);
      })
      .catch(() => {
        setShowReconnecting(false);
      });
  }, []);

  if (isOnline) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -50 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -50 }}
        className={cn(
          "fixed top-0 left-0 right-0 z-50 flex items-center justify-center gap-3 py-2 px-4",
          "bg-destructive text-destructive-foreground shadow-lg",
          className
        )}
      >
        {showReconnecting ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span className="text-sm font-medium">Reconectando...</span>
          </>
        ) : (
          <>
            <WifiOff className="w-4 h-4" />
            <span className="text-sm font-medium">Você está offline</span>
            <button
              onClick={handleRetry}
              className="ml-2 px-2 py-0.5 bg-destructive-foreground/20 hover:bg-destructive-foreground/30 rounded text-xs transition-colors"
            >
              Tentar novamente
            </button>
          </>
        )}
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * E009: fila de envio pendente do usu?rio. Antes a fila era invis?vel: a mensagem
 * que n?o saia ficava no IndexedDB sem o atendente saber, e a que desistia
 * (erro permanente ou tentativas esgotadas) ficava presa para sempre. Aqui o
 * pendente aparece e o item que desistiu ganha "Reenviar" e "Descartar".
 */
const QUEUE_STATUS_LABEL: Record<string, string> = {
  failed: 'n?o enviada',
  pending: 'aguardando envio',
};

export function OfflineQueueIndicator({ className }: OfflineIndicatorProps) {
  const { session } = useAuth();
  const userId = session?.user?.id ?? null;
  const [itens, setItens] = useState<OfflineQueuedMessage[]>([]);
  const [aberto, setAberto] = useState(false);
  const [processando, setProcessando] = useState<string | null>(null);

  useEffect(() => {
    // Sem sess?o n?o h? fila a mostrar: a lista fica vazia pela leitura abaixo.
    if (!userId) return;
    let ativo = true;
    const recarregar = () => {
      void listOfflineQueueForCurrentUser()
        .then((fila) => {
          if (ativo) setItens(fila);
        })
        .catch(() => {
          // Leitura da fila falhou: o indicador apenas n?o aparece.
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
      className={cn('fixed bottom-4 right-4 z-40 w-80 max-w-[calc(100vw-2rem)]', className)}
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
              ? `${falhados} mensagem(ns) n?o enviada(s)`
              : `${itens.length} mensagem(ns) aguardando envio`}
          </span>
        </button>

        {aberto && (
          <div className="border-t max-h-64 overflow-y-auto">
            <ul className="divide-y">
              {itens.map((item) => (
                <li key={item.clientMessageId} className="px-3 py-2 space-y-1">
                  <p className="text-xs text-muted-foreground truncate">
                    {item.content || item.caption || '(m?dia)'}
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
                        onClick={() => void agir(item.clientMessageId, () => discardOfflineQueuedMessage(item.clientMessageId))}
                        aria-label="Descartar mensagem da fila"
                        className="p-0.5 rounded hover:bg-muted disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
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

// Hook for offline detection
export function useOfflineStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [wasOffline, setWasOffline] = useState(false);
  // O aviso "Conexão restaurada" se esconde sozinho depois de 3 s. O id vai para uma ref
  // limpa no unmount: sem isso o temporizador do handler sobrevivia ao componente e
  // chamava `setWasOffline` nele já desmontado.
  const wasOfflineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // ?ltimo `onLine` visto: o handler `online` precisa saber se ANTES estava offline.
  const isOnlineRef = useRef(navigator.onLine);

  useEffect(
    () => () => {
      if (wasOfflineTimerRef.current) {
        clearTimeout(wasOfflineTimerRef.current);
        wasOfflineTimerRef.current = null;
      }
    },
    []
  );

  useEffect(() => {
    const handleOnline = () => {
      // `isOnlineRef`, n?o o estado: com o estado na depend?ncia o efeito remontava
      // no pr?prio `setIsOnline` e o listener `online` aparecia duas vezes no mesmo
      // tick (dois prazos de 3 s).
      if (navigator.onLine || !isOnlineRef.current) {
        setWasOffline(true);
        // Um prazo novo SUBSTITUI o anterior: limpar e trocar o id na mesma ref
        // garante que s? o ?ltimo aviso tenha prazo vivo para o unmount limpar.
        if (wasOfflineTimerRef.current) {
          clearTimeout(wasOfflineTimerRef.current);
          wasOfflineTimerRef.current = null;
        }
        const prazo = setTimeout(() => {
          if (wasOfflineTimerRef.current === prazo) wasOfflineTimerRef.current = null;
          setWasOffline(false);
        }, 3000);
        wasOfflineTimerRef.current = prazo;
        isOnlineRef.current = true;
        setIsOnline(true);
        return;
      }
      isOnlineRef.current = true;
      setIsOnline(true);
    };

    const handleOffline = () => {
      isOnlineRef.current = false;
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return { isOnline, wasOffline };
}

// Toast notification for connection changes
export function ConnectionToast() {
  const { isOnline, wasOffline } = useOfflineStatus();

  return (
    <AnimatePresence>
      {wasOffline && isOnline && (
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 50 }}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 bg-success text-success-foreground rounded-full shadow-lg"
        >
          <Wifi className="w-4 h-4" />
          <span className="text-sm font-medium">Conexão restaurada</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
