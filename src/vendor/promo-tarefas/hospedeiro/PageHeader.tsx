/**
 * Ponte para o hospedeiro: cabeçalho da página.
 * No Zapp é o `PageHeader` de `src/components/layout/PageHeader` (trilha,
 * botão voltar, contexto de layout). Sem `componentes.PageHeader` registrado,
 * usa este cabeçalho simples: título, subtítulo e ações, sem trilha.
 */
import { obterAdaptadorTarefas, type CabecalhoProps } from '../adapter';
import { cn } from '@/lib/utils';

function CabecalhoPadrao({ title, subtitle, actions, variant = 'card', className }: CabecalhoProps) {
  return (
    <header
      className={cn(
        variant === 'plain'
          ? 'flex flex-col gap-2 px-0 pt-0 pb-2'
          : 'flex flex-col gap-2 px-6 py-4 border-b border-border/50 bg-card',
        className,
      )}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1
            className={cn(
              variant === 'plain'
                ? 'text-page-title font-extrabold tracking-[-0.02em] leading-none text-foreground truncate'
                : 'text-xl font-display font-bold text-foreground truncate',
            )}
          >
            {title}
          </h1>
          {subtitle && (
            <p
              className={cn(
                variant === 'plain' ? 'text-lg text-muted-foreground mt-2 truncate' : 'text-sm text-muted-foreground truncate',
              )}
            >
              {subtitle}
            </p>
          )}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
      </div>
    </header>
  );
}

export function PageHeader(props: CabecalhoProps) {
  const Cabecalho = obterAdaptadorTarefas().componentes?.PageHeader ?? CabecalhoPadrao;
  return <Cabecalho {...props} />;
}
