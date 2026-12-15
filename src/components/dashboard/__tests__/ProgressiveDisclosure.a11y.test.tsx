import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Gamepad2 } from 'lucide-react';

import { EnhancedProgressiveDisclosure } from '../ProgressiveDisclosureDashboard';
import type { WidgetSection } from '../DashboardSectionHeader';
import type { DashboardWidget } from '@/hooks/analytics/useDashboardWidgets';

/**
 * DASH-089 / A11Y-09 — o cabeçalho de seção era `<CollapsibleTrigger asChild><div>`:
 * aria-expanded num div sem papel de botão e fora do tab order. E o
 * `SectionHeader` tinha onClick próprio, somado ao do trigger: um clique
 * alternava duas vezes e a seção recolhida não abria pelo cabeçalho.
 */

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  const motion = new Proxy(
    {},
    {
      get: () => (props: Record<string, unknown>) => {
        const { initial, animate, exit, transition, layoutId, variants, whileHover, whileTap, ...rest } = props;
        return React.createElement('div', rest);
      },
    },
  );
  return {
    ...actual,
    motion,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
    useReducedMotion: () => false,
  };
});

const widget = { id: 'w-game', title: 'Mini-game', type: 'custom' } as unknown as DashboardWidget;

const SECOES: WidgetSection[] = [
  {
    id: 'gamification',
    title: 'Gamificação & IA Stats',
    description: 'Conquistas e estatísticas',
    icon: Gamepad2,
    widgets: [widget],
    defaultOpen: false,
    variant: 'secondary',
  },
];

function renderSecoes() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <EnhancedProgressiveDisclosure
        sections={SECOES}
        renderWidget={(w) => <div data-testid={`widget-${w.id}`}>{w.title}</div>}
        onRefresh={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

const cabecalho = () => screen.getByRole('button', { name: /Gamificação & IA Stats/ });

describe('EnhancedProgressiveDisclosure — cabeçalho de seção acessível (DASH-089)', () => {
  it('o cabeçalho é um <button> com aria-expanded, começando recolhido', () => {
    renderSecoes();
    const botao = cabecalho();
    expect(botao.tagName).toBe('BUTTON');
    expect(botao).toHaveAttribute('type', 'button');
    expect(botao).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('widget-w-game')).not.toBeInTheDocument();
  });

  it('um único clique abre a seção (sem alternância dupla) e outro recolhe', () => {
    renderSecoes();
    fireEvent.click(cabecalho());
    expect(cabecalho()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('widget-w-game')).toBeInTheDocument();

    fireEvent.click(cabecalho());
    expect(cabecalho()).toHaveAttribute('aria-expanded', 'false');
  });

  it('teclado: o cabeçalho recebe foco (botão nativo → Enter/Espaço disparam o clique)', () => {
    renderSecoes();
    const botao = cabecalho();
    // O div antigo não tinha tabindex: o foco não chegava nele.
    expect(botao.tabIndex).toBe(0);
    expect(botao).not.toBeDisabled();
    botao.focus();
    expect(botao).toHaveFocus();
  });

  it('axe: sem nested-interactive, button-name nem aria inválido no cabeçalho', async () => {
    const { container } = renderSecoes();
    const resultado = await axe(container, {
      runOnly: { type: 'rule', values: ['nested-interactive', 'button-name', 'aria-allowed-attr', 'aria-valid-attr-value'] },
    });
    expect(resultado.violations.map((v) => v.id)).toEqual([]);
  });
});
