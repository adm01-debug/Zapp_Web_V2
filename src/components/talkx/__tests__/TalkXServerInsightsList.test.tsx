import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TalkXServerInsightsList } from '../tracking/TalkXServerInsightsCard';
import { mapServerInsights } from '../tracking/talkxServerInsights';

/**
 * Painel "Medido no servidor" (aba Analytics do Talk X).
 *
 * O que este arquivo prova: a lista mostra o que o banco mediu (faixa de horário,
 * taxas, amostra e prioridade) e, sem regra nenhuma, não afirma ganho.
 */

const COM_REGRAS = mapServerInsights({
  summary: { rule_count: 1, estimated_lift_pct: 50.6 },
  insights: [
    {
      id: 'best-window',
      type: 'timing',
      priority: 'high',
      sample: 1234,
      params: { hour: 14, window_hours: 2, reply_rate_pct: 12.5, avg_reply_rate_pct: 8.3, lift_pct: 50.6 },
    },
  ],
});

describe('TalkXServerInsightsList', () => {
  it('mostra a faixa de horário, a prova da amostra e a prioridade', () => {
    const { container } = render(<TalkXServerInsightsList payload={COM_REGRAS} />);

    expect(screen.getByText('Melhor horário de envio: 14h–16h')).toBeInTheDocument();
    expect(screen.getByText(/1\.234 envios nessa faixa/)).toBeInTheDocument();
    expect(screen.getByText('Prioridade alta')).toBeInTheDocument();
    expect(screen.getByText(/ganho estimado de 50,6%/)).toBeInTheDocument();
    expect(container.querySelector('[data-talkx-server-insights="dados"]')).not.toBeNull();
  });

  it('a lista tem nome acessível', () => {
    render(<TalkXServerInsightsList payload={COM_REGRAS} />);
    expect(screen.getByRole('list', { name: 'Recomendações medidas no servidor' })).toBeInTheDocument();
  });

  it('período sem regra nenhuma diz que faltou amostra, e não que o ganho é zero', () => {
    const vazio = mapServerInsights({ summary: { rule_count: 0, estimated_lift_pct: null }, insights: [] });
    const { container } = render(<TalkXServerInsightsList payload={vazio} />);

    expect(screen.getByText('Nenhuma regra alcançou amostra suficiente neste período.')).toBeInTheDocument();
    expect(screen.queryByText(/ganho estimado/)).not.toBeInTheDocument();
    expect(container.querySelector('[data-talkx-server-insights="vazio"]')).not.toBeNull();
  });
});
