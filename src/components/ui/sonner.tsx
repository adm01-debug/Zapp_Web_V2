import { useEffect, useState } from 'react';

import { useTheme } from '@/hooks/ui/useTheme';
import { Toaster as Sonner, toast } from 'sonner';

type ToasterProps = React.ComponentProps<typeof Sonner>;

/**
 * DASH-089: o `<Toaster>` é lazy e o `toast()` da telefonia sai antes de o chunk
 * montar, no boot. O sonner guarda esse aviso e o `<ol>` o desenha no primeiro
 * render do Toaster — antes de o `useEffect` do próprio sonner marcar
 * `data-styled`, que é o que dá cor ao título. Por uma pintura o texto ficava
 * com `color: inherit` sobre o fundo do layout (1,02:1, axe `color-contrast`).
 * Um render sem toast estilizado resolve: o que estava na fila pinta já com
 * estilo, e nada do que chega depois muda.
 */
const aguardarPrimeiraPinturaComEstilo = (): Promise<void> =>
  new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolve, 0);
      return;
    }
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme();
  const [estiloPronto, setEstiloPronto] = useState(false);

  useEffect(() => {
    let vivo = true;
    void aguardarPrimeiraPinturaComEstilo().then(() => {
      if (vivo) setEstiloPronto(true);
    });
    return () => {
      vivo = false;
    };
  }, []);

  if (!estiloPronto) return null;

  return (
    <Sonner
      theme={resolvedTheme}
      className="toaster group"
      position="bottom-right"
      // No celular (<=600px) o sonner alinha o aviso por `--mobile-offset-*` e o
      // padrão dele (16px) deixava o aviso em cima da BottomNavigation e do
      // MobileFAB. A barra ocupa 61px (borda + h-[60px]) e o topo do FAB fica a
      // 132px do rodapé (bottom-[76px] + h-14); 140px = FAB + 8px de folga, mais
      // a mesma área segura que a barra usa (`.safe-area-bottom`). No desktop
      // nada muda: mobileOffset só vale em `max-width: 600px` (§ sonner 2.0.8).
      mobileOffset={{ bottom: 'calc(140px + env(safe-area-inset-bottom, 0px))' }}
      expand={false}
      richColors
      closeButton
      duration={4000}
      gap={8}
      toastOptions={{
        classNames: {
          toast:
            'group toast group-[.toaster]:bg-card/98 group-[.toaster]:backdrop-blur-xl group-[.toaster]:text-foreground group-[.toaster]:border-border/60 group-[.toaster]:shadow-[0_8px_30px_-8px_hsl(var(--foreground)/0.12)] group-[.toaster]:rounded-xl',
          description: 'group-[.toast]:text-muted-foreground group-[.toast]:text-[13px]',
          actionButton: 'group-[.toast]:bg-primary group-[.toast]:text-primary-foreground group-[.toast]:rounded-lg group-[.toast]:font-medium group-[.toast]:shadow-sm',
          cancelButton: 'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground group-[.toast]:rounded-lg',
          closeButton: 'group-[.toast]:bg-card group-[.toast]:border-border/40 group-[.toast]:text-muted-foreground group-[.toast]:hover:text-foreground',
          success: 'group-[.toaster]:!bg-success group-[.toaster]:!border-success group-[.toaster]:!text-success-foreground group-[.toaster]:backdrop-blur-xl [&_[data-title]]:!text-success-foreground [&_[data-description]]:!text-success-foreground',
          error: 'group-[.toaster]:!bg-card group-[.toaster]:!border-destructive/60 group-[.toaster]:!text-[hsl(var(--destructive-text))] group-[.toaster]:backdrop-blur-xl [&_[data-title]]:!text-[hsl(var(--destructive-text))] [&_[data-description]]:!text-[hsl(var(--destructive-text))]',
          warning: 'group-[.toaster]:!bg-card group-[.toaster]:!border-warning/60 group-[.toaster]:!text-[hsl(var(--warning-text))] group-[.toaster]:backdrop-blur-xl [&_[data-title]]:!text-[hsl(var(--warning-text))] [&_[data-description]]:!text-[hsl(var(--warning-text))]',
          info: 'group-[.toaster]:!bg-card group-[.toaster]:!border-info/60 group-[.toaster]:!text-foreground group-[.toaster]:backdrop-blur-xl [&_[data-title]]:!text-foreground [&_[data-description]]:!text-foreground',
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
