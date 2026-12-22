import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { ChurnPredictionDashboard } from '../ChurnPredictionDashboard';
import { supabase } from '@/integrations/supabase/client';

/**
 * IA-006 / IA-113 — a tela de churn diz o que o número é: índice por regra (0–100), não
 * probabilidade; mostra como é calculado; e cada linha diz de onde veio o número (estimativa
 * local no navegador ou recálculo no servidor). Nenhuma das origens é rotulada como "IA".
 */
const contatos = [
  { id: 'c1', name: 'Maria Silva', phone: '+5511999990001', ai_sentiment: 'negative', updated_at: '2025-01-01T00:00:00Z', created_at: '2024-12-01T00:00:00Z' },
  { id: 'c2', name: 'João Santos', phone: '+5511999990002', ai_sentiment: 'positive', updated_at: new Date().toISOString(), created_at: '2024-06-01T00:00:00Z' },
];

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        order: vi.fn(() => ({
          limit: vi.fn(() => Promise.resolve({ data: contatos, error: null })),
        })),
      })),
    })),
    // IA-111: a inatividade vem da última MENSAGEM (RPC), nunca de `updated_at`.
    rpc: vi.fn(() => Promise.resolve({
      data: [{ contact_id: 'c1', last_message_at: new Date(Date.now() - 200 * 86400000).toISOString() }],
      error: null,
    })),
    functions: { invoke: vi.fn() },
  },
}));

function linhaDe(nome: string): HTMLElement {
  const linha = screen.getByText(nome).closest('div.flex') as HTMLElement | null;
  expect(linha).not.toBeNull();
  return linha!;
}

describe('ChurnPredictionDashboard — natureza do indicador (IA-006/IA-113)', () => {
  beforeEach(() => {
    vi.mocked(supabase.functions.invoke).mockReset();
  });

  it('chama o número de índice de risco, sem "probabilidade" nem "%", e documenta o método', async () => {
    render(<ChurnPredictionDashboard />);
    const badge = await screen.findByText('80/100');

    expect(badge).toHaveAttribute('aria-label', 'Índice de risco 80 de 100');
    expect(screen.queryByText(/probabilidade de churn/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Análise preditiva/i)).not.toBeInTheDocument();
    expect(screen.getByText(/não é probabilidade calibrada\)/)).toBeInTheDocument();
    expect(screen.getByText('Cálculo por regra')).toBeInTheDocument();
    expect(screen.getByText('Como é calculado')).toBeInTheDocument();
    expect(screen.getByText(/nenhum modelo de IA é usado/)).toBeInTheDocument();
    expect(screen.getByText(/Primeira leitura \(estimativa local/)).toBeInTheDocument();
    expect(screen.getByText(/recalculado no servidor a partir das mensagens/)).toBeInTheDocument();
  });

  it('linha calculada no navegador diz "Estimativa local"', async () => {
    render(<ChurnPredictionDashboard />);
    await screen.findByText('80/100');

    const linha = linhaDe('Maria Silva');
    expect(within(linha).getByText('Estimativa local')).toBeInTheDocument();
    expect(within(linha).queryByText('IA')).not.toBeInTheDocument();
  });

  it('depois do recálculo no servidor a linha diz "Servidor (mensagens)", nunca "IA"', async () => {
    vi.mocked(supabase.functions.invoke).mockResolvedValueOnce({
      data: {
        results: [
          { contactId: 'c1', riskScore: 70, riskLevel: 'high', daysSinceLastMessage: 40, totalMessageCount: 4, reasons: ['40 dias sem interação'] },
        ],
      },
      error: null,
    });

    render(<ChurnPredictionDashboard />);
    await screen.findByText('80/100');
    fireEvent.click(screen.getByText('Recalcular por regras'));

    await screen.findByText('70/100');
    const linha = linhaDe('Maria Silva');
    expect(within(linha).getByText('Servidor (mensagens)')).toBeInTheDocument();
    expect(within(linha).queryByText('Estimativa local')).not.toBeInTheDocument();
    expect(within(linha).queryByText('IA')).not.toBeInTheDocument();
  });
});
