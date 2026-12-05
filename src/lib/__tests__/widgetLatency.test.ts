// DASH-040 — orçamento de desempenho por widget.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  WIDGET_BUDGET_MS,
  finishWidgetClock,
  latencySamples,
  resetLatencyForTests,
  startWidgetClock,
} from '@/lib/widgetLatency';

describe('medidor de latência por widget (DASH-040)', () => {
  let t = 0;
  beforeEach(() => {
    resetLatencyForTests();
    t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
  });
  afterEach(() => vi.restoreAllMocks());

  it('marca dentro do orçamento quando o dado chega antes do teto', () => {
    startWidgetClock('kpi-Conversas Abertas');
    t = 800;
    const amostra = finishWidgetClock('kpi-Conversas Abertas');

    expect(amostra).toMatchObject({ widget: 'kpi-Conversas Abertas', ms: 800, budgetMs: WIDGET_BUDGET_MS, overBudget: false });
    expect(latencySamples()).toHaveLength(1);
  });

  it('marca estouro quando o card passa do teto', () => {
    startWidgetClock('kpi-SLA');
    t = WIDGET_BUDGET_MS + 1;
    expect(finishWidgetClock('kpi-SLA')?.overBudget).toBe(true);
  });

  it('a segunda exibição não reescreve a primeira pintura', () => {
    startWidgetClock('kpi-NPS');
    t = 100;
    finishWidgetClock('kpi-NPS');
    t = 5000;
    expect(finishWidgetClock('kpi-NPS')).toBeNull();
    expect(latencySamples()[0]).toMatchObject({ ms: 100 });
  });

  it('fechar sem ter aberto não inventa amostra', () => {
    expect(finishWidgetClock('kpi-nunca-aberto')).toBeNull();
    expect(latencySamples()).toHaveLength(0);
  });

  it('publica as amostras para inspeção em window', () => {
    startWidgetClock('kpi-Tempo');
    t = 300;
    finishWidgetClock('kpi-Tempo');
    expect((window as unknown as { __zappWidgetLatency?: unknown[] }).__zappWidgetLatency).toHaveLength(1);
  });
});
