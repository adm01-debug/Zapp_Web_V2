import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useConversionFunnelAnalysis } from '../useConversionFunnelAnalysis';
import { MOCK_FUNNEL_STAGES } from '../radarMockData';

describe('useConversionFunnelAnalysis', () => {
  beforeEach(() => { vi.stubEnv('VITE_RADAR_MOCK', 'true'); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('carrega os estagios simulados quando o mock esta ativo', async () => {
    const { result } = renderHook(() => useConversionFunnelAnalysis({ vendorId: 'v1' }));
    expect(result.current.funnel).toBeNull();
    await act(async () => { await result.current.fetchFunnel(); });
    expect(result.current.error).toBeNull();
    expect(result.current.funnel?.stages).toHaveLength(MOCK_FUNNEL_STAGES.length);
    expect(result.current.isFetching).toBe(false);
  });

  it('calcula conversao total e aponta o gargalo', async () => {
    const { result } = renderHook(() => useConversionFunnelAnalysis({ vendorId: 'v1', periodDays: 7 }));
    await act(async () => { await result.current.fetchFunnel(); });
    const f = result.current.funnel!;
    expect(f.periodDays).toBe(7);
    expect(f.overallConversionRate).toBeGreaterThan(0);
    expect(f.weakestStage).toBe('proposta');
  });
});
