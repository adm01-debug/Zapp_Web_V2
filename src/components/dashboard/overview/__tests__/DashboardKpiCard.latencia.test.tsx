// DASH-040 — o card mede a própria latência até a primeira exibição do dado.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MessageSquare } from 'lucide-react';
import { DashboardKpiCard } from '../DashboardKpiCard';
import { latencySamples, resetLatencyForTests } from '@/lib/widgetLatency';

function card(isLoading: boolean) {
  return (
    <DashboardKpiCard
      label="Conversas Abertas"
      value="12"
      delta={null}
      tile="blue"
      icon={MessageSquare}
      bars={null}
      barsColor="blue"
      isLoading={isLoading}
    />
  );
}

describe('DashboardKpiCard — orçamento de latência (DASH-040)', () => {
  beforeEach(() => resetLatencyForTests());

  it('mede do skeleton até o dado real e publica a amostra do card', () => {
    const { rerender } = render(card(true));
    expect(latencySamples()).toHaveLength(0);

    rerender(card(false));
    expect(screen.getByText('Conversas Abertas')).toBeInTheDocument();
    expect(latencySamples()).toHaveLength(1);
    expect(latencySamples()[0].widget).toBe('kpi-Conversas Abertas');
  });

  it('carregando não fecha a medição cedo', () => {
    render(card(true));
    expect(latencySamples()).toHaveLength(0);
  });
});
