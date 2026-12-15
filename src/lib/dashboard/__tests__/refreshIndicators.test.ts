import { describe, it, expect, vi } from 'vitest';
import {
  DASHBOARD_INDICATOR_QUERY_KEYS,
  invalidateDashboardIndicators,
} from '@/lib/dashboard/refreshIndicators';

// DASH-047: o "Atualizar" do dashboard invalidava só dashboard-kpi,
// recent-conversation-events e today-hourly-volume (DashboardView.tsx:146-154) —
// SLA, CSAT, sentimento e metas ficavam com o número velho. Estes testes fixam a
// matriz completa e provam que o mapa cobre as chaves de cada indicador.
describe('invalidateDashboardIndicators (DASH-047)', () => {
  it('invalida cada chave do mapa, sem repetir', async () => {
    const invalidateQueries = vi.fn().mockResolvedValue(undefined);
    await invalidateDashboardIndicators({ invalidateQueries });

    expect(invalidateQueries).toHaveBeenCalledTimes(DASHBOARD_INDICATOR_QUERY_KEYS.length);
    const chaves = invalidateQueries.mock.calls.map(([arg]) => (arg as { queryKey: string[] }).queryKey);
    for (const esperada of DASHBOARD_INDICATOR_QUERY_KEYS) {
      expect(chaves).toContainEqual([...esperada]);
    }
    expect(new Set(chaves.map((c) => c.join('/'))).size).toBe(chaves.length);
  });

  it('cobre todo indicador que o painel e as abas leem', async () => {
    const invalidateQueries = vi.fn().mockResolvedValue(undefined);
    await invalidateDashboardIndicators({ invalidateQueries });
    const chaves = invalidateQueries.mock.calls.map(([arg]) => (arg as { queryKey: string[] }).queryKey[0]);

    expect(chaves).toEqual(
      expect.arrayContaining([
        'dashboard',
        'dashboard-kpi',
        'today-hourly-volume',
        'recent-conversation-events',
        'sla-metrics',
        'sla-history',
        'csat-breakdown',
        'sentiment-trend',
        'goals-messages',
        'goals-handled',
        'goals-closures',
        'demand-prediction-hourly',
      ])
    );
  });

  it('aguarda todas as releituras antes de liberar o botão', async () => {
    let liberadas = 0;
    let pendentes = 0;
    const invalidateQueries = vi.fn(() => {
      pendentes++;
      return Promise.resolve().then(() => {
        liberadas++;
        pendentes--;
      });
    });
    const conclusao = invalidateDashboardIndicators({ invalidateQueries });
    expect(liberadas).toBe(0);
    await conclusao;
    expect(liberadas).toBe(DASHBOARD_INDICATOR_QUERY_KEYS.length);
    expect(pendentes).toBe(0);
  });
});
