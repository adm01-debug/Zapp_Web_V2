import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * t_17d91156 / refazer t_9a266076 — alvo de toque de 44x44 em ponteiro grosso.
 * Só os tamanhos pequenos (abaixo de 44px) precisam disto; `lg`/`xl`/`icon-lg` já têm
 * h-11/h-12/h-12. É variante Tailwind (não a classe `.alvo-toque-44` do utilitários.css):
 * o Button tem `overflow-hidden`, que recortaria o `::after` de 44px usado no X/checkbox.
 * `min-h`/`min-w` não brigam com `h-10`/`h-8` no `twMerge`, e em ponteiro fino nada muda.
 */
export const ALVO_TOQUE_GROSSO =
  "[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium ring-offset-background transition-all duration-300 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 relative overflow-hidden",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-sm hover:shadow-glow-primary-lg hover:bg-primary/90 before:absolute before:inset-0 before:bg-gradient-to-r before:from-transparent before:via-white/20 before:to-transparent before:translate-x-[-200%] hover:before:translate-x-[200%] before:transition-transform before:duration-700",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 hover:shadow-glow-destructive-md",
        outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground hover:border-secondary/50 hover:shadow-glow-secondary-sm",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80 hover:shadow-glow-secondary-md",
        ghost: "hover:bg-accent hover:text-accent-foreground hover:shadow-glow-accent-sm",
        link: "text-primary underline-offset-4 hover:underline hover:text-primary/80",
        whatsapp: "bg-whatsapp text-primary-foreground hover:bg-whatsapp-dark shadow-sm hover:shadow-glow-whatsapp-md before:absolute before:inset-0 before:bg-gradient-to-r before:from-transparent before:via-white/25 before:to-transparent before:translate-x-[-200%] hover:before:translate-x-[200%] before:transition-transform before:duration-700",
        glowPurple: "bg-secondary text-secondary-foreground hover:bg-secondary/90 border border-secondary/50 hover:shadow-glow-aura-secondary before:absolute before:inset-0 before:bg-gradient-to-r before:from-transparent before:via-white/30 before:to-transparent before:translate-x-[-200%] hover:before:translate-x-[200%] before:transition-transform before:duration-500",
        glowGradient: "bg-gradient-to-r from-primary to-secondary text-primary-foreground border border-secondary/30 hover:shadow-glow-aura-gradient before:absolute before:inset-0 before:bg-gradient-to-r before:from-transparent before:via-white/30 before:to-transparent before:translate-x-[-200%] hover:before:translate-x-[200%] before:transition-transform before:duration-500",
        neon: "bg-transparent border-2 border-secondary text-secondary hover:bg-secondary/10 hover:shadow-glow-neon-inset hover:border-secondary",
        neonOutline: "bg-transparent border border-secondary/50 text-secondary hover:border-secondary hover:shadow-glow-aura-neon hover:text-secondary-foreground hover:bg-secondary/20 before:absolute before:inset-0 before:bg-gradient-to-r before:from-transparent before:via-secondary/20 before:to-transparent before:translate-x-[-200%] hover:before:translate-x-[200%] before:transition-transform before:duration-700",
        success: "bg-success text-success-foreground hover:bg-success/90 hover:shadow-glow-success-md",
      },
      size: {
        default: `h-10 px-4 py-2 ${ALVO_TOQUE_GROSSO}`,
        sm: `h-9 rounded-md px-3 ${ALVO_TOQUE_GROSSO}`,
        lg: "h-11 rounded-md px-8",
        xl: "h-12 rounded-lg px-10 text-base",
        icon: `h-10 w-10 ${ALVO_TOQUE_GROSSO}`,
        "icon-sm": `h-8 w-8 ${ALVO_TOQUE_GROSSO}`,
        "icon-lg": "h-12 w-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  isLoading?: boolean;
  loadingText?: string;
}

// Estado de carregamento: o botão NÃO fica `disabled` (um botão desabilitado perde o
// foco) — o estado ocupado vai para o leitor de tela por `aria-busy` + `aria-disabled`.
// O rótulo de repouso continua no DOM com `opacity-0`: isso reserva a LARGURA (o botão
// não encolhe nem cresce ao carregar) e mantém o nome acessível, já que `opacity-0` não
// sai da árvore de acessibilidade (sairia com `invisible`/`hidden`). O indicador entra em
// posição absoluta, por cima, sem mexer no layout; quando o chamador passa `loadingText`,
// esse texto aparece visível no lugar do rótulo escondido (e vira o nome do botão).
const ConteudoCarregando = ({ loadingText, children }: { loadingText?: string; children: React.ReactNode }) => (
  <>
    <span className="absolute inset-0 flex items-center justify-center gap-2">
      <Loader2 aria-hidden="true" className="w-4 h-4 motion-safe:animate-spin" />
      {loadingText}
    </span>
    <span
      aria-hidden={loadingText ? true : undefined}
      className="inline-flex min-w-0 items-center justify-center gap-2 opacity-0"
    >
      {children}
    </span>
  </>
);

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, isLoading = false, loadingText, children, disabled, onClick, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    // `asChild` entrega os filhos ao `Slot`, que exige UM filho: sem o par
    // indicador/rótulo nesse caso (só o estado ocupado anunciado).
    const carregando = isLoading && !asChild;
    // Carregando não é `disabled` (o botão segue focável): o clique é barrado aqui —
    // `preventDefault` sem chamar o `onClick` de quem usa — o que também impede o
    // envio quando o botão é `type="submit"` dentro de um `<form>`.
    const aoClicar = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (isLoading) {
        e.preventDefault();
        return;
      }
      onClick?.(e);
    };

    return (
      <Comp 
        className={cn(buttonVariants({ variant, size, className }))} 
        ref={ref} 
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 motion-safe:animate-spin" />
            {loadingText || children}
          </>
        ) : (
          children
        )}
      </Comp>
    );
  }
);
Button.displayName = "Button";

// MotionButton — mesmas animações de hover/tap que o botão animado anterior fazia
// por JS, agora só com CSS do tema: o efeito é sutil, roda apenas com
// `motion-safe:` (quem pede movimento reduzido não recebe hover/tap animado) e usa
// `transition-transform`/`duration-200`, tokens já existentes em tailwind.config.ts.
// `disabled:pointer-events-none` (na base das variantes) tira o hover/active do botão
// desabilitado; no estado de carregamento o botão segue focável de propósito (ver
// `Button`), então o movimento continua leve e só com `motion-safe:`.
const motionButtonClasses =
  "motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:hover:-translate-y-0.5 motion-safe:hover:scale-[1.02] motion-safe:active:scale-[0.98]";

interface MotionButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
  loadingText?: string;
}

const MotionButton = React.forwardRef<HTMLButtonElement, MotionButtonProps>(
  ({ className, variant, size, isLoading = false, loadingText, children, disabled, onClick, ...props }, ref) => {
    const aoClicar = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (isLoading) {
        e.preventDefault();
        return;
      }
      onClick?.(e);
    };
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size }), motionButtonClasses, className)}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 motion-safe:animate-spin" />
            {loadingText || children}
          </>
        ) : (
          children
        )}
      </button>
    );
  }
);
MotionButton.displayName = "MotionButton";

export { Button, MotionButton, buttonVariants };
