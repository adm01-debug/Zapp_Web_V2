import { useMemo } from 'react';
import { diffWords } from '@/lib/textDiff';

interface AITextDiffPreviewProps {
  original: string;
  reescrito: string;
}

/** Comparação original × reescrita (IA-072): removido riscado, incluído destacado. */
export function AITextDiffPreview({ original, reescrito }: AITextDiffPreviewProps) {
  const partes = useMemo(() => diffWords(original, reescrito), [original, reescrito]);

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-foreground">Original × reescrita</p>
      <div
        className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted/30 p-2 text-xs text-foreground"
        data-testid="ai-text-diff"
      >
        {partes.map((parte, idx) => {
          if (parte.type === 'del') {
            return (
              <del key={idx} className="line-through text-destructive/80 bg-destructive/10">
                {parte.text}
              </del>
            );
          }
          if (parte.type === 'add') {
            return (
              <ins key={idx} className="no-underline text-success bg-success/10">
                {parte.text}
              </ins>
            );
          }
          return <span key={idx}>{parte.text}</span>;
        })}
      </div>
    </div>
  );
}
