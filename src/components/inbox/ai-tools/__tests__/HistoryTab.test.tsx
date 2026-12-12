import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { HistoryTab } from '../HistoryTab';

/**
 * IA-026 — abrir o histórico tem de reproduzir integralmente a análise aceita,
 * inclusive os campos opcionais (desempenho, risco de churn e oportunidade de venda).
 */
const analiseCompleta = {
  id: 'analise-1',
  summary: 'Resumo salvo',
  status: 'resolvido',
  key_points: ['ponto 1'],
  next_steps: ['passo 1'],
  sentiment: 'positivo',
  sentiment_score: 82,
  topics: ['vendas'],
  urgency: 'alta',
  customer_satisfaction: 9,
  message_count: 12,
  created_at: '2026-10-01T12:00:00Z',
  department: 'vendas',
  relationship_type: 'vendedor_cliente',
  agent_performance: { empathy: 8, clarity: 7, efficiency: 9, knowledge: 6 },
  churn_risk: 'alto',
  sales_opportunity: 'Upgrade do plano',
};

describe('HistoryTab (IA-026)', () => {
  it('reabre a análise com todos os campos opcionais gravados', () => {
    const onLoadHistory = vi.fn();
    render(<HistoryTab analyses={[analiseCompleta]} historyLoading={false} onLoadHistory={onLoadHistory} />);

    fireEvent.click(screen.getByText('Resumo salvo'));

    expect(onLoadHistory).toHaveBeenCalledTimes(1);
    expect(onLoadHistory.mock.calls[0][0]).toMatchObject({
      analysisId: 'analise-1',
      department: 'vendas',
      relationshipType: 'vendedor_cliente',
      summary: 'Resumo salvo',
      keyPoints: ['ponto 1'],
      nextSteps: ['passo 1'],
      sentimentScore: 82,
      urgency: 'alta',
      customerSatisfaction: 9,
      agentPerformance: { empathy: 8, clarity: 7, efficiency: 9, knowledge: 6 },
      churnRisk: 'alto',
      salesOpportunity: 'Upgrade do plano',
    });
  });

  it('não inventa campos quando a linha antiga não os tem', () => {
    const onLoadHistory = vi.fn();
    render(
      <HistoryTab
        analyses={[{ ...analiseCompleta, agent_performance: null, churn_risk: null, sales_opportunity: null }]}
        historyLoading={false}
        onLoadHistory={onLoadHistory}
      />,
    );

    fireEvent.click(screen.getByText('Resumo salvo'));

    const carregada = onLoadHistory.mock.calls[0][0];
    expect(carregada.agentPerformance).toBeNull();
    expect(carregada.churnRisk).toBeUndefined();
    expect(carregada.salesOpportunity).toBeUndefined();
  });

  it('mostra o vazio quando não há análises', () => {
    render(<HistoryTab analyses={[]} historyLoading={false} onLoadHistory={vi.fn()} />);
    expect(screen.getByText('Nenhuma análise anterior')).toBeInTheDocument();
  });
});

describe('HistoryTab — rótulo do sentimento no histórico (C16)', () => {
  it('cada análise exibe o emoji do sentimento, não só o percentual', () => {
    render(<HistoryTab analyses={[analiseCompleta]} historyLoading={false} onLoadHistory={vi.fn()} />);

    const selos = screen.getAllByTestId('analise-historico-sentimento');
    expect(selos).toHaveLength(1);
    expect(selos[0].textContent?.trim()).not.toBe('');
    expect(screen.getByText('82%')).toBeInTheDocument();
  });

  it('sentimento desconhecido não inventa rótulo nem quebra a linha', () => {
    render(
      <HistoryTab
        analyses={[{ ...analiseCompleta, sentiment: 'indefinido' }]}
        historyLoading={false}
        onLoadHistory={vi.fn()}
      />,
    );

    // O componente cai no nível neutro (fallback documentado) — a linha continua lá.
    expect(screen.getByText('Resumo salvo')).toBeInTheDocument();
  });
});

// IA-069 — abrir, filtrar e comparar análises antigas sem chamar a IA de novo.
describe('HistoryTab — filtro e comparação (IA-069)', () => {
  const segunda = {
    ...analiseCompleta,
    id: 'analise-2',
    summary: 'Resumo do segundo atendimento sobre entrega',
    sentiment: 'negativo',
    sentiment_score: 41,
    status: 'pendente',
    urgency: 'baixa',
    message_count: 20,
    department: 'logistica',
    topics: ['entrega'],
    key_points: ['atraso na entrega'],
    next_steps: ['reagendar'],
    created_at: '2026-10-02T12:00:00Z',
  };

  const marcar = (dia: string) =>
    screen.getByRole('button', { name: new RegExp('Marcar análise de ' + dia) });

  it('filtra pelo texto do resumo, tópico ou ponto-chave', () => {
    render(<HistoryTab analyses={[analiseCompleta, segunda]} historyLoading={false} onLoadHistory={vi.fn()} />);
    const campo = screen.getByLabelText('Filtrar histórico de análises');

    fireEvent.change(campo, { target: { value: 'entrega' } });
    expect(screen.getByText(segunda.summary)).toBeInTheDocument();
    expect(screen.queryByText('Resumo salvo')).not.toBeInTheDocument();

    fireEvent.change(campo, { target: { value: 'ponto 1' } });
    expect(screen.getByText('Resumo salvo')).toBeInTheDocument();
    expect(screen.queryByText(segunda.summary)).not.toBeInTheDocument();

    fireEvent.change(campo, { target: { value: 'inexistente' } });
    expect(screen.getByText('Nenhuma análise combina com o filtro atual')).toBeInTheDocument();
  });

  it('filtra por departamento e volta para todos', () => {
    render(<HistoryTab analyses={[analiseCompleta, segunda]} historyLoading={false} onLoadHistory={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Logística/ }));
    expect(screen.getByText(segunda.summary)).toBeInTheDocument();
    expect(screen.queryByText('Resumo salvo')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    expect(screen.getByText('Resumo salvo')).toBeInTheDocument();
    expect(screen.getByText(segunda.summary)).toBeInTheDocument();
  });

  it('compara duas análises marcadas mostrando os dois lados, sem gerar nova', () => {
    const onLoadHistory = vi.fn();
    render(<HistoryTab analyses={[analiseCompleta, segunda]} historyLoading={false} onLoadHistory={onLoadHistory} />);

    expect(screen.getByRole('button', { name: /Comparar/ })).toBeDisabled();

    fireEvent.click(marcar('01/10'));
    fireEvent.click(marcar('02/10'));

    const comparar = screen.getByRole('button', { name: /Comparar \(2\)/ });
    expect(comparar).toBeEnabled();
    fireEvent.click(comparar);

    const painel = screen.getByTestId('comparacao-analises');
    expect(painel).toHaveTextContent('82%');
    expect(painel).toHaveTextContent('41%');
    expect(painel).toHaveTextContent(analiseCompleta.summary);
    expect(painel).toHaveTextContent(segunda.summary);
    // comparar é leitura local: não carrega nem gera análise
    expect(onLoadHistory).not.toHaveBeenCalled();
  });

  it('marcar uma terceira mantém só duas na comparação', () => {
    const terceira = { ...segunda, id: 'analise-3', summary: 'Terceira análise', created_at: '2026-10-03T12:00:00Z' };
    render(<HistoryTab analyses={[analiseCompleta, segunda, terceira]} historyLoading={false} onLoadHistory={vi.fn()} />);

    fireEvent.click(marcar('01/10'));
    fireEvent.click(marcar('02/10'));
    fireEvent.click(marcar('03/10'));

    expect(screen.getByRole('button', { name: /Comparar \(2\)/ })).toBeEnabled();
    expect(marcar('01/10')).toHaveAttribute('aria-pressed', 'false');
    expect(marcar('03/10')).toHaveAttribute('aria-pressed', 'true');
  });
});
