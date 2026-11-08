/**
 * #2002 — Painel de sugestões ao vivo do Copiloto RADAR.
 *
 * Exibe as WinningPlays do estágio atual + insights em tempo real.
 * Split button por tom (direto / empático / consultivo).
 */
import React, { useState } from 'react';
import { Copy, ChevronDown, Zap, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useLiveSuggestions } from '@/hooks/copilot/useLiveSuggestions';
import type { SaleStage, ReplyTone, WinningPlay } from '@/data/copilot/winning-plays';
import { cn } from '@/lib/utils';

const TONE_LABELS: Record<ReplyTone, string> = {
  direto: 'Direto',
  empatico: 'Empático',
  consultivo: 'Consultivo',
};

const STAGE_LABELS: Record<SaleStage, string> = {
  qualificacao: 'Qualificação',
  apresentacao: 'Apresentação',
  negociacao: 'Negociação',
  fechamento: 'Fechamento',
  pos_venda: 'Pós-venda',
};

interface LiveSuggestionsProps {
  sessionId: string | null;
  stage?: SaleStage;
  onUseText?: (text: string) => void;
  className?: string;
}

export function LiveSuggestions({ sessionId, stage, onUseText, className }: LiveSuggestionsProps) {
  const { plays, insights, isConnected, activeTone, setActiveTone, markUsed, markDismissed } =
    useLiveSuggestions({ sessionId, stage });

  const [copiedId, setCopiedId] = useState<string | null>(null);

  function handleUse(playId: string, text: string) {
    onUseText?.(text);
    setCopiedId(playId);
    navigator.clipboard.writeText(text).catch(() => {});
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function handleInsightUse(insightId: string, text: string) {
    onUseText?.(text);
    setCopiedId(insightId);
    navigator.clipboard.writeText(text).catch(() => {});
    await markUsed(insightId);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {/* Header com indicador de conexão e seletor de tom */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Circle
            className={cn(
              'h-2 w-2 fill-current',
              isConnected ? 'text-green-500' : 'text-muted-foreground/40',
            )}
          />
          {isConnected ? 'Ao vivo' : 'Offline'}
          {stage && (
            <>
              <span className="mx-1">·</span>
              <span>{STAGE_LABELS[stage]}</span>
            </>
          )}
        </div>

        <div className="flex gap-1">
          {(Object.keys(TONE_LABELS) as ReplyTone[]).map((tone) => (
            <button
              key={tone}
              onClick={() => setActiveTone(tone)}
              className={cn(
                'rounded px-2 py-0.5 text-xs font-medium transition-colors',
                activeTone === tone
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80',
              )}
            >
              {TONE_LABELS[tone]}
            </button>
          ))}
        </div>
      </div>

      {/* Insights em tempo real (vindos do AI) */}
      {insights.length > 0 && (
        <div className="space-y-1.5">
          <p className="flex items-center gap-1 text-xs font-medium text-amber-500">
            <Zap className="h-3 w-3" />
            Sugestão ao vivo
          </p>
          {insights.map((insight) => (
            <InsightCard
              key={insight.id}
              text={insight.content}
              isCopied={copiedId === insight.id}
              onUse={() => handleInsightUse(insight.id, insight.content)}
              onDismiss={() => markDismissed(insight.id)}
            />
          ))}
        </div>
      )}

      {/* Plays estáticas do estágio */}
      {plays.length > 0 && (
        <div className="space-y-2">
          {plays.map((play) => (
            <PlayCard
              key={play.id}
              play={play}
              tone={activeTone}
              isCopied={copiedId === play.id}
              onUse={(text) => handleUse(play.id, text)}
              onToneChange={setActiveTone}
            />
          ))}
        </div>
      )}

      {plays.length === 0 && insights.length === 0 && (
        <p className="py-4 text-center text-xs text-muted-foreground">
          Nenhuma sugestão disponível para este estágio.
        </p>
      )}
    </div>
  );
}

/* ——— sub-componentes ——— */

interface PlayCardProps {
  play: WinningPlay;
  tone: ReplyTone;
  isCopied: boolean;
  onUse: (text: string) => void;
  onToneChange: (tone: ReplyTone) => void;
}

function PlayCard({ play, tone, isCopied, onUse, onToneChange }: PlayCardProps) {
  const text = play.paths[tone];
  return (
    <div className="rounded-lg border bg-card p-3 text-sm">
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-bold">
            {play.brindeLetter}
          </Badge>
          <span className="font-medium leading-tight">{play.title}</span>
        </div>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="shrink-0 text-[10px] text-muted-foreground">{play.trigger}</span>
            </TooltipTrigger>
            <TooltipContent side="left" className="max-w-[200px] text-xs">
              <strong>Coaching:</strong> {play.coaching}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      <p className="mb-2 text-xs leading-relaxed text-muted-foreground">{text}</p>

      {/* Split button: usar (tom ativo) + dropdown para outros tons */}
      <div className="flex items-center gap-1">
        <Button
          size="sm"
          variant="secondary"
          className="h-7 flex-1 gap-1.5 text-xs"
          onClick={() => onUse(text)}
        >
          <Copy className="h-3 w-3" />
          {isCopied ? 'Copiado!' : `Usar (${TONE_LABELS[tone]})`}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="secondary" className="h-7 w-7 p-0">
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {(Object.keys(TONE_LABELS) as ReplyTone[])
              .filter((t) => t !== tone)
              .map((t) => (
                <DropdownMenuItem
                  key={t}
                  onClick={() => {
                    onToneChange(t);
                    onUse(play.paths[t]);
                  }}
                  className="text-xs"
                >
                  <Copy className="mr-2 h-3 w-3" />
                  {TONE_LABELS[t]}
                </DropdownMenuItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

interface InsightCardProps {
  text: string;
  isCopied: boolean;
  onUse: () => void;
  onDismiss: () => void;
}

function InsightCard({ text, isCopied, onUse, onDismiss }: InsightCardProps) {
  return (
    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
      <p className="mb-2 text-xs leading-relaxed">{text}</p>
      <div className="flex gap-1">
        <Button size="sm" variant="secondary" className="h-7 flex-1 gap-1.5 text-xs" onClick={onUse}>
          <Copy className="h-3 w-3" />
          {isCopied ? 'Copiado!' : 'Usar'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 w-7 p-0 text-muted-foreground"
          onClick={onDismiss}
        >
          ×
        </Button>
      </div>
    </div>
  );
}
