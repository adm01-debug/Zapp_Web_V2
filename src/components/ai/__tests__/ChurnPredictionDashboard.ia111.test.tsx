import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ChurnPredictionDashboard } from '../ChurnPredictionDashboard';
import { supabase } from '@/integrations/supabase/client';
import { computeChurnRisk } from '../churnRisk';

/**
 * IA-111 — a inatividade do índice de churn vem da última MENSAGEM, não de
 * `contacts.updated_at`. Antes, editar o cadastro "reiniciava" a inatividade e o
 * risco despencava sem nenhuma interação nova; o servidor (`ai-churn-analysis`)
 * já usava só mensagens, então a primeira leitura da tela divergia do recálculo.
 */
const contatos = [
  { id: 'c1', name: 'Maria Silva', phone: '+5511999990001', ai_sentiment: 'negativo', updated_at: new Date().toISOString(), created_at: '2024-01-01T00:00:00Z' },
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
    rpc: vi.fn(() => Promise.resolve({
      data: [{ contact_id: 'c1', last_message_at: new Date(Date.now() - 100 * 86400000).toISOString() }],
      error: null,
    })),
    functions: { invoke: vi.fn() },
  },
}));

const contatoBase = {
  id: 'c1',
  name: 'Maria Silva',
  phone: '+5511999990001',
  ai_sentiment: null,
  created_at: '2024-01-01T00:00:00Z',
};

const diasAtras = (dias: number) => new Date(Date.now() - dias * 86400000).toISOString();

describe('computeChurnRisk — inatividade pela última mensagem (IA-111)', () => {
  it('não usa `updated_at`: cadastro editado hoje com mensagem de 100 dias atrás continua crítico', () => {
    const risco = computeChurnRisk(
      { ...contatoBase, updated_at: new Date().toISOString() },
      new Date(),
      { lastMessageAt: diasAtras(100) },
    );

    expect(risco.daysSinceLastMessage).toBe(100);
    expect(risco.riskScore).toBe(50);
    expect(risco.riskLevel).toBe('medium');
    expect(risco.reasons).toContain('100 dias sem interação');
    expect(risco.reasons).toContain('Inativo por mais de 60 dias');
  });

  it('contato com mensagem recente tem risco baixo mesmo com cadastro antigo', () => {
    const risco = computeChurnRisk(
      { ...contatoBase, updated_at: '2024-01-01T00:00:00Z' },
      new Date(),
      { lastMessageAt: diasAtras(2) },
    );

    expect(risco.daysSinceLastMessage).toBe(2);
    expect(risco.riskScore).toBe(0);
    expect(risco.reasons).toEqual(['Engajamento regular']);
  });

  it('sem mensagem a lacuna é preservada (null) com motivo próprio, sem culpar o cadastro', () => {
    const risco = computeChurnRisk(
      { ...contatoBase, updated_at: '2024-01-01T00:00:00Z' },
      new Date(),
      { lastMessageAt: null },
    );

    expect(risco.daysSinceLastMessage).toBeNull();
    expect(risco.reasons.some(r => r.includes('sem interação'))).toBe(false);
    expect(risco.reasons).toContain('Sem histórico de interação registrado');
  });

  it('timestamp futuro (clock skew) não gera dias negativos', () => {
    const risco = computeChurnRisk(contatoBase, new Date(), { lastMessageAt: diasAtras(-5) });
    expect(risco.daysSinceLastMessage).toBe(0);
  });
});

describe('ChurnPredictionDashboard — lê a última mensagem pela RPC (IA-111)', () => {
  beforeEach(() => {
    (supabase.rpc as unknown as { mockResolvedValue: (v: unknown) => void }).mockResolvedValue({
      data: [{ contact_id: 'c1', last_message_at: new Date(Date.now() - 100 * 86400000).toISOString() }],
      error: null,
    } as never);
  });

  it('pede as datas de última mensagem dos contatos carregados', async () => {
    render(<ChurnPredictionDashboard />);
    await screen.findByText(/\d+\/100/);

    expect(supabase.rpc).toHaveBeenCalledWith('get_last_message_dates', { contact_ids: ['c1'] });
  });

  it('mostra os dias desde a última mensagem', async () => {
    render(<ChurnPredictionDashboard />);
    await screen.findByText(/\d+\/100/);

    expect(screen.getByText('100d sem contato')).toBeInTheDocument();
  });

  it('falha na leitura de mensagens não inventa inatividade pelo cadastro', async () => {
    (supabase.rpc as unknown as { mockResolvedValue: (v: unknown) => void }).mockResolvedValue({ data: null, error: { message: 'permission denied' } } as never);

    render(<ChurnPredictionDashboard />);
        await screen.findByText(/sem interação registrada/);

    expect(screen.getByText('sem interação registrada')).toBeInTheDocument();
    expect(screen.queryByText(/d sem contato/)).not.toBeInTheDocument();
  });
});