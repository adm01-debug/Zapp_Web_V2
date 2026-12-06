import { useState, useRef, useLayoutEffect } from 'react';
import { getLogger } from '@/lib/logger';

const log = getLogger('AIRewriteButton');
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Sparkles, Briefcase, MessageCircle, Target, Heart, Scissors, BookOpen, Loader2, Undo2, GitCompare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { mascararParaIA } from '@/hooks/copilot/useDataMasking';
import { AITextDiffPreview } from './AITextDiffPreview';

const tones = [
  { id: 'professional', label: 'Profissional', icon: Briefcase, description: 'Formal e corporativo' },
  { id: 'casual', label: 'Casual', icon: MessageCircle, description: 'Amigável e descontraído' },
  { id: 'persuasive', label: 'Persuasivo', icon: Target, description: 'Impactante e convincente' },
  { id: 'empathetic', label: 'Empático', icon: Heart, description: 'Acolhedor e compreensivo' },
  { id: 'concise', label: 'Conciso', icon: Scissors, description: 'Direto ao ponto' },
  { id: 'detailed', label: 'Detalhado', icon: BookOpen, description: 'Completo e explicativo' },
] as const;

interface AIRewriteButtonProps {
  inputValue: string;
  onRewrite: (newText: string) => void;
  contactName?: string;
}

export function AIRewriteButton({ inputValue, onRewrite, contactName }: AIRewriteButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [loadingTone, setLoadingTone] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // Desfazer/comparar (IA-072): guarda o par (texto do clique, texto aplicado),
  // no mesmo padrão do AIEnhanceButton. O desfazer só restaura se o campo ainda
  // contém exatamente o texto aplicado pela reescrita (R2-INF-025).
  const [desfazer, setDesfazer] = useState<{ original: string; aplicado: string } | null>(null);

  // Rascunho vivo: o campo continua editável enquanto a IA responde. O ref é
  // sincronizado a cada commit (como em useConnectionsManager) para a resposta
  // atrasada comparar contra o texto que está na tela agora (R2-INF-025).
  const rascunhoAtual = useRef(inputValue);
  useLayoutEffect(() => { rascunhoAtual.current = inputValue; }, [inputValue]);

  const handleRewrite = async (tone: string) => {
    const textoDoClique = inputValue;
    if (!textoDoClique.trim()) {
      toast.warning('Digite uma mensagem primeiro para reescrever com IA.');
      return;
    }

    setIsLoading(true);
    setLoadingTone(tone);

    try {
      const { data, error } = await supabase.functions.invoke('ai-enhance-message', {
        body: { message: mascararParaIA(textoDoClique), tone, contactName },
      });

      if (error) throw error;

      if (data?.enhanced) {
        // Resposta de uma versão antiga do rascunho: aplicar aqui apagaria a
        // edição mais nova do mesmo rascunho, então o resultado é descartado.
        if (rascunhoAtual.current !== textoDoClique) {
          toast.warning('A mensagem mudou durante a reescrita. O resultado antigo foi descartado para preservar sua edição.');
          return;
        }
        onRewrite(data.enhanced);
        setDesfazer({ original: textoDoClique, aplicado: data.enhanced });
        setIsOpen(false);
        // IA-073: quando a IA troca um valor, a edge devolve o original com o
        // motivo. Dizer "reescrita com sucesso" esconderia o cancelamento.
        if (data?.reverteuPorNumeros) {
          toast.warning(data.aviso ?? 'A reescrita foi cancelada para não alterar valores como preço, prazo ou data.');
          return;
        }
        toast.success('Mensagem reescrita com IA!');
      } else if (data?.error) {
        toast.error(data.error);
      }
    } catch (err) {
      log.error('AI rewrite error:', err);
      setDesfazer(null);
      toast.error('Erro ao reescrever mensagem. Tente novamente.');
    } finally {
      setIsLoading(false);
      setLoadingTone(null);
    }
  };

  const handleUndo = () => {
    if (!desfazer) return;
    // O campo foi editado depois da reescrita: restaurar o original apagaria a
    // edição nova, então o desfazer é descartado.
    if (rascunhoAtual.current !== desfazer.aplicado) {
      setDesfazer(null);
      toast.warning('A mensagem foi editada. O desfazer foi descartado para não sobrescrever sua edição.');
      return;
    }
    onRewrite(desfazer.original);
    setDesfazer(null);
    toast.success('Mensagem original restaurada');
  };

  const hasText = inputValue.trim().length > 0;
  // Campo vazio (mensagem enviada ou apagada): o par desfazer/comparar pertence à
  // mensagem que saiu e é descartado — senão volta na próxima mensagem digitada
  // onde o botão continua montado (chat interno no desktop). Ajuste de estado no
  // render, sem efeito (padrão do React para estado derivado de prop).
  if (desfazer !== null && !hasText) setDesfazer(null);
  const mostrarControles = desfazer !== null && !isLoading && hasText;

  return (
    <div className="flex items-center gap-0.5">
      {mostrarControles && (
        <>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Desfazer reescrita"
                className="w-8 h-8 shrink-0 text-warning hover:text-warning hover:bg-warning/10"
                onClick={handleUndo}
              >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">Desfazer reescrita</TooltipContent>
          </Tooltip>
          <Popover>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Comparar com o original"
                    className="w-8 h-8 shrink-0 text-muted-foreground hover:text-foreground hover:bg-muted"
                  >
                    <GitCompare className="w-4 h-4" aria-hidden="true" />
                  </Button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent side="top">Comparar com o original</TooltipContent>
            </Tooltip>
            <PopoverContent className="w-80 p-3 bg-popover border-border" align="end" side="top">
              <AITextDiffPreview original={desfazer.original} reescrito={desfazer.aplicado} />
            </PopoverContent>
          </Popover>
        </>
      )}
    <Tooltip>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "w-9 h-9 shrink-0 transition-colors",
                hasText
                  ? "text-primary hover:text-primary hover:bg-primary/10"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
              aria-label="Reescrever com IA"
              disabled={isLoading}
            >
              {isLoading ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin" />
              ) : (
                <Sparkles className="w-[18px] h-[18px]" />
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top">Reescrever com IA</TooltipContent>
      <PopoverContent className="w-64 p-2 bg-popover border-border" align="end" side="top">
        <div className="px-2 py-1.5 mb-1">
          <h4 className="text-sm font-medium text-foreground">✨ Reescrever com IA</h4>
          <p className="text-xs text-muted-foreground mt-0.5">Escolha o tom da mensagem</p>
        </div>
        <div className="space-y-0.5">
          {tones.map((tone) => {
            const Icon = tone.icon;
            const isToneLoading = loadingTone === tone.id;
            return (
              <button
                key={tone.id}
                onClick={() => handleRewrite(tone.id)}
                disabled={isLoading || !hasText}
                className={cn(
                  "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left transition-colors",
                  "hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed",
                  isToneLoading && "bg-primary/10"
                )}
              >
                {isToneLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />
                ) : (
                  <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
                )}
                <div className="min-w-0">
                  <span className="text-sm font-medium text-foreground block">{tone.label}</span>
                  <span className="text-2xs text-muted-foreground">{tone.description}</span>
                </div>
              </button>
            );
          })}
        </div>
        {!hasText && (
          <p className="text-2xs text-warning text-center mt-2 px-2">
            Digite uma mensagem primeiro
          </p>
        )}
      </PopoverContent>
      </Popover>
    </Tooltip>
    </div>
  );
}
