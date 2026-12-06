/**
 * A lista de tentativas de entrega COM O ERRO DO PROVEDOR, por tentativa — o que
 * `messageSendTimeline.ts` registrava como ausente ("o que este cálculo NÃO mostra: o erro do
 * provedor por tentativa"). Os dados vêm de `public.message_attempts` pelas RPCs
 * `list_message_attempts` / `list_message_attempts_admin` (hook `useMessageSendAttempts`).
 *
 * Este arquivo só desenha: quem busca é o `MessageSendHistorySheet`. Estados de carregando,
 * erro e vazio são explícitos — lista vazia é o resultado legítimo de uma mensagem que saiu
 * de primeira (a Edge de envio só grava tentativa quando há claim) e também de quem não pode
 * ver o contato, e a tela não distingue os dois motivos porque a RPC não os distingue.
 *
 * Só tokens de cor do sistema (`--destructive-text` para o par AA em texto de falha).
 */
import { AlertCircle, Check, Clock, Loader2, RotateCcw, type LucideIcon } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import type { MessageSendAttempt } from '@/hooks/inbox/useMessageSendAttempts';

/** Os quatro valores aceitos por `message_attempts_outcome_check`. */
const DESFECHO: Record<string, { label: string; icon: LucideIcon; falha: boolean }> = {
  claimed: { label: 'Tentativa iniciada', icon: Clock, falha: false },
  sent: { label: 'Entregue ao provedor', icon: Check, falha: false },
  failed_retryable: { label: 'Falhou — recolocada na fila', icon: RotateCcw, falha: true },
  failed_final: { label: 'Falhou — não será reenviada', icon: AlertCircle, falha: true },
};

function rotulo(outcome: string) {
  return DESFECHO[outcome] ?? { label: outcome, icon: AlertCircle, falha: true };
}

export interface MessageSendAttemptsListProps {
  attempts: MessageSendAttempt[];
  isLoading: boolean;
  isError: boolean;
  className?: string;
}

export function MessageSendAttemptsList({ attempts, isLoading, isError, className }: MessageSendAttemptsListProps) {
  if (isLoading) {
    return (
      <p className={cn('flex items-center gap-2 text-sm text-muted-foreground', className)} data-testid="attempts-loading">
        <Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" />
        Carregando tentativas…
      </p>
    );
  }

  if (isError) {
    return (
      <p className={cn('text-sm text-[hsl(var(--destructive-text))]', className)} data-testid="attempts-error">
        Não foi possível carregar as tentativas de entrega.
      </p>
    );
  }

  if (attempts.length === 0) {
    return (
      <p className={cn('text-sm text-muted-foreground', className)} data-testid="attempts-empty">
        Nenhuma tentativa registrada para esta mensagem.
      </p>
    );
  }

  return (
    <ol className={cn('space-y-3', className)} data-testid="message-send-attempts">
      {attempts.map((attempt) => {
        const { label, icon: Icon, falha } = rotulo(attempt.outcome);
        const provider = attempt.provider_response;
        return (
          <li key={`${attempt.attempt_no}-${attempt.outcome}-${attempt.created_at}`} className="flex gap-3">
            <Icon
              aria-hidden="true"
              className={cn('mt-0.5 h-4 w-4 shrink-0', falha ? 'text-destructive' : 'text-muted-foreground')}
            />
            <div className="min-w-0 flex-1">
              <p className={cn('text-sm break-words', falha ? 'text-[hsl(var(--destructive-text))]' : 'text-foreground')}>
                Tentativa {attempt.attempt_no} — {label}
              </p>
              <p className="text-2xs text-muted-foreground">{format(new Date(attempt.created_at), 'dd/MM HH:mm:ss')}</p>
              {attempt.error_code && (
                <p className="text-2xs break-words text-muted-foreground">Código: {attempt.error_code}</p>
              )}
              {attempt.error_message && (
                <p className="text-2xs break-words text-muted-foreground">{attempt.error_message}</p>
              )}
              {provider != null && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-2xs text-muted-foreground">Resposta do provedor</summary>
                  <pre className="mt-1 max-h-40 overflow-auto rounded bg-muted/60 p-2 text-2xs whitespace-pre-wrap break-words">
                    {typeof provider === 'string' ? provider : JSON.stringify(provider, null, 2)}
                  </pre>
                </details>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
