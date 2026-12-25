import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface LoadErrorNoticeProps {
  /** O que não carregou, em frase completa. */
  message: string;
  onRetry?: () => void;
}

/** Aviso de leitura que falhou, para a tela não parecer vazia. */
export function LoadErrorNotice({ message, onRetry }: LoadErrorNoticeProps) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
      <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}
