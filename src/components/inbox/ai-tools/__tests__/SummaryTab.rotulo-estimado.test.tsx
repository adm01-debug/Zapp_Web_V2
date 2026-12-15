import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SummaryTab } from '@/components/inbox/ai-tools/SummaryTab';
import { SentimentTab } from '@/components/inbox/ai-tools/SentimentTab';
import type { AnalysisData } from '@/components/inbox/ai-tools/analysisConfigs';

/**
 * IA-068 — a satisfação que a IA infere da conversa é estimativa e não pode aparecer como
 * se fosse CSAT respondido. As duas abas usam o mesmo rótulo e a mesma explicação.
 */
const base: AnalysisData = {
  summary: 'Cliente pediu segunda via do boleto.',
  status: 'resolvido',
  keyPoints: [],
  sentiment: 'positivo',
};

function renderSummary(analysis: AnalysisData) {
  return render(
    <TooltipProvider>
      <SummaryTab analysis={analysis} ttsButtonClass="" isTtsLoading={false} isTtsPlaying={false} onPlaySummary={() => {}} />
    </TooltipProvider>,
  );
}

describe('IA-068 — satisfação estimada rotulada como estimativa', () => {
  it('aba Resumo marca a nota como "Satisfação estimada (IA)", com explicação, e mantém a nota', () => {
    renderSummary({ ...base, customerSatisfaction: 4 });

    const rotulo = screen.getByText('Satisfação estimada (IA)');
    expect(rotulo).toHaveAttribute('title', 'Inferida pela IA a partir da conversa — não é resposta de pesquisa CSAT');
    expect(screen.queryByText('Satisfação')).not.toBeInTheDocument();
    expect(screen.getByText('4/5')).toBeInTheDocument();
  });

  it('aba Resumo sem nota estimada não mostra o bloco', () => {
    renderSummary(base);
    expect(screen.queryByText(/Satisfação estimada/)).not.toBeInTheDocument();
  });

  it('aba Sentimento usa o mesmo rótulo (não "CSAT Estimado")', () => {
    render(
      <TooltipProvider>
        <SentimentTab analysis={{ ...base, customerSatisfaction: 3 }} sentimentScore={70} currentSentiment="positivo" analyses={[]} />
      </TooltipProvider>,
    );
    expect(screen.getByText('Satisfação estimada (IA)')).toBeInTheDocument();
    expect(screen.queryByText('CSAT Estimado')).not.toBeInTheDocument();
  });
});
