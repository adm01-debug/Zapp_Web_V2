import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useContinuousImprovement } from '../useContinuousImprovement';

describe('useContinuousImprovement', () => {
  beforeEach(() => { vi.stubEnv('VITE_RADAR_MOCK', 'true'); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('carrega os gaps ordenados por prioridade', async () => {
    const { result } = renderHook(() => useContinuousImprovement({ vendorId: 'v1' }));
    await act(async () => { await result.current.fetchGaps(); });
    expect(result.current.error).toBeNull();
    const prioridades = result.current.gaps.map((g) => g.priority);
    expect(prioridades).toEqual([...prioridades].sort((a, b) => b - a));
    expect(result.current.gaps.length).toBeGreaterThan(0);
  });

  it('acknowledgeGap remove o gap da lista', async () => {
    const { result } = renderHook(() => useContinuousImprovement({}));
    await act(async () => { await result.current.fetchGaps(); });
    const alvo = result.current.gaps[0].gapId;
    await act(async () => { await result.current.acknowledgeGap(alvo); });
    expect(result.current.gaps.find((g) => g.gapId === alvo)).toBeUndefined();
  });
});
