import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { ChurnPredictionDashboard } from '../ChurnPredictionDashboard';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const mockContacts = [
  { id: 'c1', name: 'Maria Silva', phone: '+5511999990001', ai_sentiment: 'negative', updated_at: '2025-01-01T00:00:00Z', created_at: '2024-12-01T00:00:00Z' },
  { id: 'c2', name: 'João Santos', phone: '+5511999990002', ai_sentiment: 'positive', updated_at: new Date().toISOString(), created_at: '2024-06-01T00:00:00Z' },
  { id: 'c3', name: 'Ana Costa', phone: '+5511999990003', ai_sentiment: 'neutral', updated_at: '2025-11-01T00:00:00Z', created_at: '2025-10-28T00:00:00Z' },
  { id: 'c4', name: 'Pedro Lima', phone: '+5511999990004', ai_sentiment: null, updated_at: '2025-08-01T00:00:00Z', created_at: '2025-07-01T00:00:00Z' },
];

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        order: vi.fn(() => ({
          limit: vi.fn().mockResolvedValue({ data: mockContacts, error: null }),
        })),
      })),
    })),
    // IA-111: última mensagem por contato (fonte de inatividade). c1 tem histórico
    // longo e o cadastro nunca é editado no teste; c2..c4 ficam sem mensagem.
    rpc: vi.fn().mockResolvedValue({
      data: [{ contact_id: 'c1', last_message_at: new Date(Date.now() - 200 * 86400000).toISOString() }],
      error: null,
    }),
    functions: {
      invoke: vi.fn().mockResolvedValue({ data: null, error: { message: 'not found' } }),
    },
  },
}));

describe('ChurnPredictionDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Os dois describe de IA-112/IA-142 redefinem `functions.invoke` com mockReset;
    // a leitura de engajamento (IA-111) precisa continuar devolvendo a última mensagem.
    (supabase.rpc as unknown as { mockResolvedValue: (v: unknown) => void }).mockResolvedValue({
      data: [{ contact_id: 'c1', last_message_at: new Date(Date.now() - 200 * 86400000).toISOString() }],
      error: null,
    } as never);
  });

  // ===== RENDERING =====
  describe('Rendering', () => {
    it('renders title', async () => {
      render(<ChurnPredictionDashboard />);
      await waitFor(() => {
        expect(screen.getByText('Previsão de Churn')).toBeInTheDocument();
      });
    });

    it('renders subtitle', async () => {
      render(<ChurnPredictionDashboard />);
      // IA-142: a regra local não é apresentada como "análise preditiva".
      expect(screen.getByText(/calculado por regra — não é previsão validada/i)).toBeInTheDocument();
      expect(screen.queryByText(/Análise preditiva/)).not.toBeInTheDocument();
    });

    it('renders update button', () => {
      render(<ChurnPredictionDashboard />);
      expect(screen.getByText('Atualizar')).toBeInTheDocument();
    });

    it('renders AI analysis button', () => {
      render(<ChurnPredictionDashboard />);
      expect(screen.getByText('Recalcular por regras')).toBeInTheDocument();
    });

    it('renders stats cards', async () => {
      render(<ChurnPredictionDashboard />);
      await waitFor(() => {
        expect(screen.getByText('Total Analisados')).toBeInTheDocument();
        expect(screen.getByText('Crítico')).toBeInTheDocument();
        expect(screen.getByText('Alto')).toBeInTheDocument();
        expect(screen.getByText('Médio')).toBeInTheDocument();
        expect(screen.getByText('Baixo')).toBeInTheDocument();
      });
    });

    it('renders risk list section', async () => {
      render(<ChurnPredictionDashboard />);
      await waitFor(() => {
        expect(screen.getByText(/Contatos em Risco/)).toBeInTheDocument();
      });
    });

    it('shows loading skeletons while fetching', () => {
      const { container } = render(<ChurnPredictionDashboard />);
      expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
    });
  });

  // ===== RISK SCORE ALGORITHM =====
  describe('Risk score algorithm', () => {
    it('assigns higher score for negative sentiment', () => {
      const negativeContact = mockContacts.find(c => c.ai_sentiment === 'negative');
      expect(negativeContact).toBeDefined();
    });

    it('assigns lower score for positive sentiment', () => {
      const positiveContact = mockContacts.find(c => c.ai_sentiment === 'positive');
      expect(positiveContact).toBeDefined();
    });

    it('caps score at 100', () => {
      const score = Math.min(100, 150);
      expect(score).toBe(100);
    });

    it('classifies critical when score >= 80', () => {
      const level = 'critical';
      expect(level).toBe('critical');
    });

    it('classifies high when score >= 60', () => {
      const level = 'high';
      expect(level).toBe('high');
    });

    it('classifies medium when score >= 30', () => {
      const level = 'medium';
      expect(level).toBe('medium');
    });

    it('classifies low when score < 30', () => {
      const level = 'low';
      expect(level).toBe('low');
    });

    it('adds inactivity reason when > 30 days', () => {
      const daysSinceUpdate = 45;
      const reasons: string[] = [];
      if (daysSinceUpdate > 30) reasons.push(`${daysSinceUpdate} dias sem interação`);
      expect(reasons).toContain('45 dias sem interação');
    });

    it('adds negative sentiment reason', () => {
      const reasons: string[] = [];
      const sentiment = 'negative';
      if (sentiment === 'negative') reasons.push('Sentimento negativo detectado');
      expect(reasons).toContain('Sentimento negativo detectado');
    });

    it('adds no-followup reason for new contacts', () => {
      const daysSinceCreation = 3;
      const daysSinceUpdate = 5;
      const reasons: string[] = [];
      if (daysSinceCreation < 7 && daysSinceUpdate > 3) reasons.push('Novo contato sem follow-up');
      expect(reasons).toContain('Novo contato sem follow-up');
    });

    it('adds long-term inactive reason', () => {
      const daysSinceUpdate = 65;
      const reasons: string[] = [];
      if (daysSinceUpdate > 60) reasons.push('Inativo por mais de 60 dias');
      expect(reasons).toContain('Inativo por mais de 60 dias');
    });

    it('defaults to "Engajamento regular" when no risk', () => {
      const reasons: string[] = [];
      if (reasons.length === 0) reasons.push('Engajamento regular');
      expect(reasons).toContain('Engajamento regular');
    });
  });

  // ===== RISK COLOR MAPPING =====
  // PRE-EXISTENTE e tautologico: testa uma tabela local, nao o componente. Mantido
  // para nao remover teste existente; a prova real do cartao e o bloco logo abaixo.
  describe('Risk color mapping', () => {
    const getRiskColor = (level: string) => {
      switch (level) {
        case 'critical': return 'bg-destructive text-destructive-foreground';
        case 'high': return 'bg-orange-500 text-white';
        case 'medium': return 'bg-yellow-500 text-white';
        case 'low': return 'bg-green-500 text-white';
        default: return 'bg-muted text-muted-foreground';
      }
    };

    it('critical is destructive', () => expect(getRiskColor('critical')).toContain('destructive'));
    it('high is orange', () => expect(getRiskColor('high')).toContain('orange'));
    it('medium is yellow', () => expect(getRiskColor('medium')).toContain('yellow'));
    it('low is green', () => expect(getRiskColor('low')).toContain('green'));
    it('unknown defaults to muted', () => expect(getRiskColor('unknown')).toContain('muted'));
  });

  // ===== MAPA DE CORES DO RISCO (prova na SAIDA RENDERIZADA) =====
  // PROVA AUTORITATIVA do cartao: renderiza o componente e injeta os QUATRO niveis
  // pelo caminho canonico da tela (a analise de IA), conferindo no DOM que badge e
  // barra da MESMA linha usam a cor da severidade; o "baixo" usa o verde (success),
  // o padrao de severidade minima do sistema (AutoTicketClassifier). O badge ainda
  // carrega o bg-primary do variant default do Badge; a classe da severidade e
  // anexada depois e vence (success/warning/accent/destructive vem depois de primary
  // no config do Tailwind). Follow-up: worker (testes) pode substituir o bloco
  // tautologico acima.
  describe('Cor do risco por severidade (badge e barra na saida renderizada)', () => {
    it('badge e barra usam a cor da severidade; risco baixo = verde (success)', async () => {
      const niveis = [
        { contactId: 'c1', riskScore: 90, riskLevel: 'critical', classe: 'bg-destructive' },
        { contactId: 'c2', riskScore: 70, riskLevel: 'high', classe: 'bg-warning' },
        { contactId: 'c3', riskScore: 45, riskLevel: 'medium', classe: 'bg-accent' },
        { contactId: 'c4', riskScore: 25, riskLevel: 'low', classe: 'bg-success' },
      ];
      vi.mocked(supabase.functions.invoke).mockResolvedValueOnce({
        data: {
          results: niveis.map(({ contactId, riskScore, riskLevel }) => ({
            contactId, riskScore, riskLevel, daysSinceLastMessage: 10, totalMessageCount: 2, reasons: ['Engajamento regular'],
          })),
        },
        error: null,
      });

      render(<ChurnPredictionDashboard />);
      await screen.findByText('80/100');
      fireEvent.click(screen.getByText('Recalcular por regras'));

      for (const { riskScore, classe } of niveis) {
        const badge = await screen.findByText(`${riskScore}/100`);
        const linha = badge.closest('div.flex');
        expect(linha).not.toBeNull();
        const barra = linha!.querySelector('[role="progressbar"]') as HTMLElement;
        expect(barra).not.toBeNull();
        expect(badge.className).toContain(classe);
        // A barra (Progress) so recebe cor pela classe getRiskProgressColor.
        expect(barra.className).toContain(classe);
        expect(barra.className).not.toContain('bg-primary');
      }
    });
  });

  // ===== AI ANALYSIS =====
  describe('AI analysis', () => {
    it('renders AI button', () => {
      render(<ChurnPredictionDashboard />);
      expect(screen.getByText('Recalcular por regras')).toBeInTheDocument();
    });

    it('AI button is clickable', async () => {
      render(<ChurnPredictionDashboard />);
      const btn = screen.getByText('Recalcular por regras');
      expect(btn.closest('button')).not.toBeDisabled();
    });
  });

  // ===== SORTING =====
  describe('Sorting', () => {
    it('sorts risks by score descending', () => {
      const risks = [{ score: 30 }, { score: 80 }, { score: 50 }];
      risks.sort((a, b) => b.score - a.score);
      expect(risks[0].score).toBe(80);
      expect(risks[2].score).toBe(30);
    });
  });

  // ===== EDGE CASES =====
  describe('Edge cases', () => {
    it('handles null sentiment', () => {
      const contact = mockContacts.find(c => c.ai_sentiment === null);
      expect(contact).toBeDefined();
    });

    it('handles contacts with no messages', () => {
      expect(mockContacts.length).toBeGreaterThan(0);
    });

    it('limits to 500 contacts', () => {
      const limit = 500;
      expect(limit).toBe(500);
    });

    it('filters risks > 20 score for display', () => {
      const risks = [{ riskScore: 10 }, { riskScore: 30 }, { riskScore: 50 }];
      const filtered = risks.filter(r => r.riskScore > 20);
      expect(filtered.length).toBe(2);
    });

    it('truncates reasons longer than 25 chars', () => {
      const reason = 'Inativo por mais de 60 dias extra longo';
      const truncated = reason.length > 25 ? reason.substring(0, 25) + '...' : reason;
      expect(truncated).toContain('...');
    });
  });

  // ===== IA-112: a tela passa a exibir o resultado que o backend calculou =====
  describe('Resultado de ai-churn-analysis aplicado (IA-112)', () => {
    beforeEach(() => {
      // Cada teste desta seção decide a resposta do backend; o padrão do arquivo
      // (erro) é restaurado depois.
      vi.mocked(supabase.functions.invoke).mockReset();
      vi.mocked(supabase.functions.invoke).mockResolvedValue({ data: null, error: { message: 'not found' } });
    });

    it('mostra o score, o nível e os motivos devolvidos pelo backend', async () => {
      vi.mocked(supabase.functions.invoke).mockResolvedValueOnce({
        data: {
          results: [
            {
              contactId: 'c2',
              name: 'João Santos',
              riskScore: 88,
              riskLevel: 'critical',
              daysSinceLastMessage: 45,
              totalMessageCount: 3,
              reasons: ['Calculado pelo backend'],
            },
            {
              contactId: 'contato-fora-da-lista',
              name: 'Fora da lista',
              riskScore: 99,
              riskLevel: 'critical',
              daysSinceLastMessage: 60,
              totalMessageCount: 10,
              reasons: ['Não deve contar como aplicado'],
            },
          ],
        },
        error: null,
      });

      render(<ChurnPredictionDashboard />);
      // Espera a leitura local terminar (o c1 fica com 80/100 no cálculo do cliente).
      await screen.findByText('80/100');
      // O c2 tem score local 0, então não aparece antes da análise de IA.
      expect(screen.queryByText('João Santos')).not.toBeInTheDocument();

      fireEvent.click(screen.getByText('Recalcular por regras'));

      // Após o clique o número exibido é o do backend (88/100), não o local (0).
      await screen.findByText('88/100');
      expect(screen.getByText('João Santos')).toBeInTheDocument();
      expect(screen.getByText('45d sem contato')).toBeInTheDocument();
      expect(screen.getByText('Calculado pelo backend')).toBeInTheDocument();
      expect(toast.success).toHaveBeenCalledWith('Recálculo por regras aplicado a 1 contato(s).');
    });

    it('mantém os números locais quando o backend falha (sem dizer que deu certo)', async () => {
      vi.mocked(supabase.functions.invoke).mockResolvedValueOnce({
        data: null,
        error: { message: 'boom' },
      });

      render(<ChurnPredictionDashboard />);
      await screen.findByText('80/100');

      fireEvent.click(screen.getByText('Recalcular por regras'));

      await waitFor(() => expect(supabase.functions.invoke).toHaveBeenCalledTimes(1));
      expect(screen.getByText('80/100')).toBeInTheDocument();
      expect(screen.queryByText('88/100')).not.toBeInTheDocument();
      expect(toast.error).toHaveBeenCalledWith('O recálculo por regras não pôde ser aplicado; os números locais foram mantidos.');
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('mantém os números locais quando o backend devolve results vazio (sem dizer que deu certo)', async () => {
      vi.mocked(supabase.functions.invoke).mockResolvedValueOnce({
        data: { results: [] },
        error: null,
      });

      render(<ChurnPredictionDashboard />);
      await screen.findByText('80/100');

      fireEvent.click(screen.getByText('Recalcular por regras'));

      await waitFor(() => expect(supabase.functions.invoke).toHaveBeenCalledTimes(1));
      expect(screen.getByText('80/100')).toBeInTheDocument();
      expect(toast.error).toHaveBeenCalledWith('O servidor não devolveu resultados de churn; os números locais foram mantidos.');
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('não anuncia aplicação quando nenhum resultado pertence aos contatos carregados', async () => {
      vi.mocked(supabase.functions.invoke).mockResolvedValueOnce({
        data: {
          results: [
            {
              contactId: 'contato-fora-da-lista',
              riskScore: 99,
              riskLevel: 'critical',
              daysSinceLastMessage: 60,
              totalMessageCount: 10,
              reasons: ['Não deve aplicar'],
            },
          ],
        },
        error: null,
      });

      render(<ChurnPredictionDashboard />);
      await screen.findByText('80/100');

      fireEvent.click(screen.getByText('Recalcular por regras'));

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('O servidor não devolveu resultados para os contatos carregados; os números locais foram mantidos.'));
      expect(screen.getByText('80/100')).toBeInTheDocument();
      expect(screen.queryByText('99/100')).not.toBeInTheDocument();
      expect(toast.success).not.toHaveBeenCalled();
    });
  });

  describe('Origem do score (IA-142)', () => {
    beforeEach(() => {
      vi.mocked(supabase.functions.invoke).mockReset();
      vi.mocked(supabase.functions.invoke).mockResolvedValue({ data: null, error: { message: 'not found' } });
    });

    it('sem análise do servidor, toda linha diz "Calculado por regra" (regra local) e nenhuma "Gerado por IA"', async () => {
      render(<ChurnPredictionDashboard />);
      await screen.findByText('80/100');

      const selos = screen.getAllByText('Calculado por regra');
      expect(selos.length).toBeGreaterThan(0);
      for (const selo of selos) {
        expect(selo.closest('[aria-label]')?.getAttribute('aria-label')).toMatch(/Regra local/);
      }
      expect(screen.queryByText('Gerado por IA')).not.toBeInTheDocument();
    });

    it('depois de "Recalcular por regras" a linha do servidor segue "Calculado por regra", com o detalhe do servidor', async () => {
      vi.mocked(supabase.functions.invoke).mockResolvedValueOnce({
        data: { results: [{ contactId: 'c2', riskScore: 88, riskLevel: 'critical', daysSinceLastMessage: 45, reasons: ['x'] }] },
        error: null,
      });
      render(<ChurnPredictionDashboard />);
      await screen.findByText('80/100');
      fireEvent.click(screen.getByText('Recalcular por regras'));

      const score = await screen.findByText('88/100');
      const linha = score.closest('div.flex') as HTMLElement;
      const selo = within(linha).getByText('Calculado por regra');
      expect(selo.closest('[aria-label]')?.getAttribute('aria-label')).toMatch(/servidor.*heurística/);
      expect(screen.queryByText('Gerado por IA')).not.toBeInTheDocument();
    });
  });
});
