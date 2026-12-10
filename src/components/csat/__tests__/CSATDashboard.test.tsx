import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { CSATDashboard } from '../CSATDashboard';
import { useCSAT, type CSATStats } from '@/hooks/business/useCSAT';
import { useCSATDispatchStats } from '@/hooks/business/useCSATDispatchStats';
import { useUserRole } from '@/hooks/system/useUserRole';
import type { UseMutationResult } from '@tanstack/react-query';

vi.mock('@/hooks/business/useCSAT', () => ({
  useCSAT: vi.fn(),
}));

vi.mock('@/hooks/business/useCSATDispatchStats', () => ({
  useCSATDispatchStats: vi.fn(),
}));

vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: vi.fn(),
}));

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return {
    ...actual,
    motion: {
        div: ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
          <div {...props}>{children}</div>,
      },
      useReducedMotion: vi.fn(() => null),
  };
});

const mockUseCSAT = vi.mocked(useCSAT);
const mockFunnel = vi.mocked(useCSATDispatchStats);
const mockRole = vi.mocked(useUserRole);

const funnelOk = {
  funnel: { scheduled: 3, sent: 40, responded: 10, failed: 2, responseRate: 25 },
  isLoading: false,
  isError: false,
  error: null,
};

const mockStats: CSATStats = {
  average: 4.2,
  total: 100,
  distribution: { 5: 50, 4: 30, 3: 10, 2: 5, 1: 5 },
  trend: 12,
};

describe('CSATDashboard', () => {
  beforeEach(() => {
    mockFunnel.mockReturnValue(funnelOk);
    mockRole.mockReturnValue({ isAdmin: false, isSupervisor: false } as ReturnType<typeof useUserRole>);
    mockUseCSAT.mockReturnValue({
      stats: mockStats,
      surveys: [],
      isLoading: false,
      submitSurvey: vi.fn() as unknown as UseMutationResult<void, Error, { contact_id: string; agent_id?: string; rating: number; feedback?: string }>,
    });
  });

  it('ToggleGroup tem 3 botões de período (hoje, semana, mês)', () => {
    render(<CSATDashboard />);
    const buttons = screen.getAllByRole('radio');
    expect(buttons.length).toBe(3);
    const labels = buttons.map(b => b.textContent);
    expect(labels).toContain('Hoje');
    expect(labels).toContain('Semana');
    expect(labels).toContain('Mês');
  });

  it('barras de progresso têm aria-label com nome da nota', () => {
    render(<CSATDashboard />);
    const progressBars = screen.getAllByRole('progressbar');
    expect(progressBars.length).toBe(5);
    progressBars.forEach(bar => {
      expect(bar).toHaveAttribute('aria-label');
      expect(bar.getAttribute('aria-label')).toMatch(/\d+ estrelas/);
    });
  });

  it('sem violações de acessibilidade', async () => {
    const { container } = render(<CSATDashboard />);
    const resultado = await axe(container);
    expect(resultado.violations.map((v) => v.id)).toEqual([]);
  });

  it('clicar no item ativo não desmarca nem quebra a tela', () => {
    render(<CSATDashboard />);
    const buttons = screen.getAllByRole('radio');
    const firstButton = buttons[0];
    firstButton.click();
    expect(firstButton).toBeInTheDocument();
    expect(screen.getByText(/Satisfação do Cliente/i)).toBeInTheDocument();
  });

  it('clicar em outro item não quebra a tela', () => {
    render(<CSATDashboard />);
    const buttons = screen.getAllByRole('radio');
    const secondButton = buttons[1];
    secondButton.click();
    expect(secondButton).toBeInTheDocument();
    expect(screen.getByText(/Satisfação do Cliente/i)).toBeInTheDocument();
  });

  it('nenhum aria-controls aponta para id inexistente', () => {
    render(<CSATDashboard />);
    const controls = document.querySelectorAll('[aria-controls]');
    controls.forEach(control => {
      const targetId = control.getAttribute('aria-controls');
      expect(document.getElementById(targetId!)).not.toBeNull();
    });
  });
  describe('funil da pesquisa', () => {
    it('mostra agendadas, enviadas, respondidas, taxa de resposta e falhas', () => {
      render(<CSATDashboard />);
      const funil = screen.getByRole('region', { name: 'Funil da pesquisa' });
      const texto = funil.textContent ?? '';
      expect(texto).toContain('Agendadas3');
      expect(texto).toContain('Enviadas40');
      expect(texto).toContain('Respondidas10');
      expect(texto).toContain('Taxa de resposta25%');
      expect(texto).toContain('Falhas2');
    });

    it('sem pesquisa no período mostra o estado vazio', () => {
      mockFunnel.mockReturnValue({
        ...funnelOk,
        funnel: { scheduled: 0, sent: 0, responded: 0, failed: 0, responseRate: null },
      });
      render(<CSATDashboard />);
      expect(screen.getByText('Nenhuma pesquisa enviada no período')).toBeInTheDocument();
    });

    it('taxa de resposta sem envios aparece como traço, não como 0%', () => {
      mockFunnel.mockReturnValue({
        ...funnelOk,
        funnel: { scheduled: 4, sent: 0, responded: 0, failed: 0, responseRate: null },
      });
      render(<CSATDashboard />);
      expect(screen.getByRole('region', { name: 'Funil da pesquisa' }).textContent).toContain('Taxa de resposta—');
    });

    it('falha de leitura do funil vira alerta, não zeros', () => {
      mockFunnel.mockReturnValue({ funnel: null, isLoading: false, isError: true, error: new Error('x') });
      render(<CSATDashboard />);
      expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar o funil da pesquisa.');
    });

    it('carregando mostra o esqueleto do funil', () => {
      mockFunnel.mockReturnValue({ funnel: null, isLoading: true, isError: false, error: null });
      render(<CSATDashboard />);
      expect(screen.getByTestId('csat-funnel-loading')).toBeInTheDocument();
    });

    it('o aviso de falhas só aparece para admin/supervisor', () => {
      const { unmount } = render(<CSATDashboard />);
      expect(screen.queryByText(/consentimento revogado/)).not.toBeInTheDocument();
      unmount();
      mockRole.mockReturnValue({ isAdmin: false, isSupervisor: true } as ReturnType<typeof useUserRole>);
      render(<CSATDashboard />);
      expect(screen.getByText(/consentimento revogado/)).toBeInTheDocument();
    });
  });
});