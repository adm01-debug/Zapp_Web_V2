import { describe, it, expect } from 'vitest';
import { buildSentimentStats } from '../SentimentHelpers';

const dia = (over: Partial<{ date: string; positive: number; neutral: number; negative: number; avg_score: number; alerts_count: number; total: number; positives: number }>) => ({
  date: '2026-03-01',
  positive: 0,
  neutral: 0,
  negative: 0,
  avg_score: 0,
  alerts_count: 0,
  total: 0,
  positives: 0,
  ...over,
});

describe('buildSentimentStats', () => {
  it('zera quando não há análise no período', () => {
    expect(buildSentimentStats([])).toEqual({
      avgScore: 0, totalAlerts: 0, avgPositive: 0, avgNegative: 0, recentAvg: 0, previousAvg: 0,
    });
    expect(buildSentimentStats([dia({ date: '2026-03-01' })])).toEqual({
      avgScore: 0, totalAlerts: 0, avgPositive: 0, avgNegative: 0, recentAvg: 0, previousAvg: 0,
    });
  });

  it('ignora dia sem análise ao tirar a média', () => {
    const stats = buildSentimentStats([
      dia({ date: '2026-03-01', total: 4, avg_score: 0.5, positive: 75, negative: 25 }),
      dia({ date: '2026-03-02' }),
    ]);
    expect(stats.avgScore).toBeCloseTo(0.5);
    expect(stats.avgPositive).toBeCloseTo(75);
    expect(stats.avgNegative).toBeCloseTo(25);
  });

  it('pondera o score pelo volume de análises do dia', () => {
    const stats = buildSentimentStats([
      dia({ date: '2026-03-01', total: 1, avg_score: 1 }),
      dia({ date: '2026-03-02', total: 9, avg_score: -1 }),
    ]);
    expect(stats.avgScore).toBeCloseTo(-0.8);
  });

  it('soma os alertas de todos os dias do período', () => {
    const stats = buildSentimentStats([
      dia({ date: '2026-03-01', total: 2, alerts_count: 3 }),
      dia({ date: '2026-03-02', total: 2, alerts_count: 5 }),
    ]);
    expect(stats.totalAlerts).toBe(8);
  });

  it('compara a metade recente com a anterior', () => {
    const stats = buildSentimentStats([
      dia({ date: '2026-03-01', total: 3, avg_score: -0.6 }),
      dia({ date: '2026-03-02', total: 3, avg_score: -0.4 }),
      dia({ date: '2026-03-03', total: 3, avg_score: 0.2 }),
      dia({ date: '2026-03-04', total: 3, avg_score: 0.4 }),
    ]);
    expect(stats.previousAvg).toBeCloseTo(-0.5);
    expect(stats.recentAvg).toBeCloseTo(0.3);
  });
});
