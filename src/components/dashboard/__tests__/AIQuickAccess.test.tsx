import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { createElement } from 'react';

// DASH-CONTROLS-001 (ponto 1): `insightPeriod` alimentava o select do card
// "Insights de IA" sem entrar em nenhuma query, e "Análises Recentes" era um
// estado vazio fixo não ligado a dado real. Agora ambos leem
// conversation_analyses — estes testes provam a ligação.
//
// t_76903c03: os cartões de IA levavam a `/sentiment-alerts`, rota que não
// existe em AppRoutes (`path="*"` → NotFound). A tela real é a VIEW interna
// `sentiment` (ViewRouter/VIEW_MAP). Os testes abaixo clicam nos cartões e
// provam que a navegação vai para uma view que existe — nunca para a rota 404.

const h = vi.hoisted(() => ({
  insights: vi.fn(),
  insightsArgs: [] as unknown[],
  recent: vi.fn(),
  stats: vi.fn(),
}));

vi.mock('@/hooks/analytics/useRecentAnalyses', () => ({
  useAIInsights: (period: unknown) => { h.insightsArgs.push(period); return h.insights(); },
  useRecentAnalyses: () => h.recent(),
}));
vi.mock('@/hooks/analytics/useAIStats', () => ({ useAIStats: () => h.stats() }));
vi.mock('@/hooks/analytics/useActiveAIProvider', () => ({ useActiveAIProvider: () => ({ data: undefined }) }));
vi.mock('@/hooks/system/useNavigationHistory', () => ({ navigateToView: vi.fn() }));

// CardSelect (Radix) → <select> nativo para disparar a troca de período.
vi.mock('../overview/DashboardCard', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../overview/DashboardCard')>();
  return {
    ...mod,
    CardSelect: ({ value, onValueChange, options, testid, name }: {
      value: string; onValueChange: (v: string) => void;
      options: { value: string; label: string }[]; testid?: string; name: string;
    }) => createElement('select', {
      'data-testid': testid, 'aria-label': name, value,
      onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onValueChange(e.target.value),
    }, options.map(o => createElement('option', { key: o.value, value: o.value }, o.label))),
  };
});

import { AIQuickAccess } from '../AIQuickAccess';
import { AI_FEATURES } from '../aiFeatures';
import { navigateToView } from '@/hooks/system/useNavigationHistory';
import { NavigationService } from '@/services/navigation.service';

// Views que o ViewRouter realmente renderiza — a fonte real de "tela que existe".
const VIEWS_REAIS = new Set([
  ...NavigationService.getPrimaryNav().map((i) => i.id),
  ...NavigationService.getGroups().flatMap((g) => g.items.map((i) => i.id)),
  ...NavigationService.getAdvancedNav().map((i) => i.id),
]);

beforeEach(() => {
  h.insights.mockReset();
  h.recent.mockReset();
  h.stats.mockReset();
  h.stats.mockReturnValue({ data: undefined, isError: false, refetch: vi.fn() });
  h.insightsArgs.length = 0;
  h.insights.mockReturnValue({ data: { total: 0, negativePct: 0, topNegativeDepartment: null, avgSentimentScore: null } });
  h.recent.mockReturnValue({ data: [] });
  vi.mocked(navigateToView).mockClear();
});

describe('AIQuickAccess — controles ligados a dado real', () => {
  it('o select de período muda a query de insights (antes era decorativo)', () => {
    render(<AIQuickAccess />);
    expect(h.insightsArgs).toContain('24h');
    fireEvent.change(screen.getByTestId('ai-insights-period'), { target: { value: '30d' } });
    expect(h.insightsArgs).toContain('30d');
  });

  it('"Análises Recentes" lista as análises reais em vez do vazio fixo', () => {
    h.recent.mockReturnValue({
      data: [{
        id: 'a1', contactName: 'Maria Silva', sentiment: 'negativo',
        sentimentScore: 20, createdAt: '2026-10-05T10:00:00',
      }],
    });
    render(<AIQuickAccess />);
    const card = screen.getByTestId('ai-recent-card');
    // Antes: "Nenhuma análise recente" aparecia sempre, mesmo com dados.
    expect(within(card).getByText('Maria Silva')).toBeInTheDocument();
    expect(within(card).getByText('Negativo')).toBeInTheDocument();
    expect(within(card).queryByText('Nenhuma análise recente')).not.toBeInTheDocument();
  });

  it('normaliza critico antes de renderizar o rótulo da análise recente', () => {
    h.recent.mockReturnValue({
      data: [{
        id: 'a-critica', contactName: 'Caso crítico', sentiment: 'critico',
        sentimentScore: 5, createdAt: '2026-10-05T10:00:00',
      }],
    });

    render(<AIQuickAccess />);

    const card = screen.getByTestId('ai-recent-card');
    expect(within(card).getByText('Negativo')).toBeInTheDocument();
  });

  it('renderiza travessão para sentimento recente desconhecido', () => {
    h.recent.mockReturnValue({
      data: [{
        id: 'a-desconhecida', contactName: 'Sem classe', sentiment: 'fora-do-vocabulario',
        sentimentScore: null, createdAt: '2026-10-05T10:00:00',
      }],
    });

    render(<AIQuickAccess />);

    const card = screen.getByTestId('ai-recent-card');
    expect(within(card).getByText('—')).toBeInTheDocument();
  });

  it('insights do período renderizam os agregados reais quando há dados', () => {
    h.insights.mockReturnValue({
      data: { total: 12, negativePct: 25, topNegativeDepartment: 'Suporte', avgSentimentScore: 61.4 },
    });
    render(<AIQuickAccess />);
    const card = screen.getByTestId('ai-insights-card');
    expect(within(card).getByText('12')).toBeInTheDocument();
    expect(within(card).getByText('25%')).toBeInTheDocument();
    expect(within(card).getByText('Suporte')).toBeInTheDocument();
    expect(within(card).getByText('61')).toBeInTheDocument();
  });
});

describe('AIQuickAccess — nenhum cartão leva a 404', () => {
  it('todo cartão de IA aponta para uma view interna que existe (nunca rota de URL)', () => {
    for (const feature of AI_FEATURES) {
      expect(feature.action, `action ausente em ${feature.id}`).toBeTruthy();
      expect(VIEWS_REAIS.has(feature.action as string), `view de ${feature.id}=${feature.action}`).toBe(true);
    }
  });

  it('clicar em "Alertas de Sentimento" navega para a view sentimento', () => {
    render(<AIQuickAccess />);
    fireEvent.click(screen.getByTestId('ai-feature-sentiment'));
    expect(navigateToView).toHaveBeenCalledWith('sentiment');
  });

  it('clicar em "Tendências de Sentimento" navega para a view sentimento', () => {
    render(<AIQuickAccess />);
    fireEvent.click(screen.getByTestId('ai-feature-trends'));
    expect(navigateToView).toHaveBeenCalledWith('sentiment');
  });

  it('clicar em "Ver todas" das análises recentes navega para a view sentimento (não para rota 404)', () => {
    render(<AIQuickAccess />);
    fireEvent.click(within(screen.getByTestId('ai-recent-card')).getByTestId('ver-todas'));
    expect(navigateToView).toHaveBeenCalledWith('sentiment');
  });
});

// DASH-033: leitura incompleta de conversation_analyses lança erro nos hooks; a tela
// avisa a falha em vez de mostrar 0 como se fosse o total real.
describe('AIQuickAccess — falha na leitura das análises (DASH-033)', () => {
  it('erro em useAIStats: cards mostram "—" e aviso, não 0; tentar de novo refaz a leitura', () => {
    const refetch = vi.fn();
    h.stats.mockReturnValue({ data: undefined, isError: true, refetch });
    render(<AIQuickAccess />);

    const analises = screen.getByTestId('ai-analyses-card');
    expect(within(analises).getByText('—')).toBeTruthy();
    expect(within(analises).queryByText('0')).toBeNull();
    expect(within(screen.getByTestId('ai-alerts-card')).getByText('—')).toBeTruthy();

    fireEvent.click(within(screen.getByTestId('ai-alerts-erro')).getByRole('button', { name: /tentar novamente/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
    // O botão de tentar de novo não dispara a navegação do card de alertas.
    expect(navigateToView).not.toHaveBeenCalled();
  });

  it('erro em useAIInsights: aviso de falha em vez de "Sem insights ainda"', () => {
    const refetch = vi.fn();
    h.insights.mockReturnValue({ data: undefined, isError: true, refetch });
    render(<AIQuickAccess />);

    const card = screen.getByTestId('ai-insights-erro');
    expect(screen.queryByText('Sem insights ainda')).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: /tentar novamente/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
