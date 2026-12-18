import { Lock, LockOpen, Loader2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import {
  SCREEN_PROTECTION_CHANGE_EVENT,
  alternarProtecaoDeTela,
  lerProtecaoDeTela,
} from '@/lib/security/screenProtection';


/**
 * Quick toggle for screen protection (anti-screenshot, blur overlay, etc.)
 */
export function ScreenProtectionToggle({ className }: { className?: string }) {
  const [enabled, setEnabled] = useState(lerProtecaoDeTela);

  useEffect(() => {
    const handler = () => setEnabled(lerProtecaoDeTela());
    window.addEventListener(SCREEN_PROTECTION_CHANGE_EVENT, handler);
    return () => window.removeEventListener(SCREEN_PROTECTION_CHANGE_EVENT, handler);
  }, []);

  // SEC-SAIDAS_DE_INFORMACAO-07: toda troca vai para `audit_logs` com origem, para
  // o admin saber quem desligou a protecao. O registro e best-effort: a troca
  // local ja valeu e nao volta atras se o log falhar.
  const toggle = () => {
    // SEC-SAIDAS_DE_INFORMACAO-07: mesma trilha do hook — ligar/desligar fica registrado.
    void alternarProtecaoDeTela('sino-protecao-de-tela').then(setEnabled);
  };

  // Padrão "Nome: estado — ação" (plano D03), igual ao sino e aos outros controles rápidos.
  const label = enabled
    ? 'Proteção de tela: ligada — clique para desligar'
    : 'Proteção de tela: desligada — clique para ligar';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            'relative h-9 w-9 rounded-lg transition-colors',
            enabled && 'text-primary',
            className,
          )}
          onClick={toggle}
          aria-label={label}
        >
          {enabled ? (
            <>
              <Lock className="h-4 w-4" />
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-background" />
            </>
          ) : (
            <LockOpen className="h-4 w-4 text-muted-foreground" />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        <p>{label}</p>
        {enabled && <p className="text-muted-foreground text-xs">ponto = ligado</p>}
      </TooltipContent>
    </Tooltip>
  );
}
