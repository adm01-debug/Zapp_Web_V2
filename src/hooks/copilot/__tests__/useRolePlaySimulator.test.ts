import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useRolePlaySimulator } from '../useRolePlaySimulator';

describe('useRolePlaySimulator', () => {
  beforeEach(() => { vi.stubEnv('VITE_RADAR_MOCK', 'true'); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('abre sessao com a persona escolhida e a primeira fala do comprador', async () => {
    const { result } = renderHook(() => useRolePlaySimulator({ vendorId: 'v1' }));
    await act(async () => { await result.current.startSession('ceo-time-limited'); });
    expect(result.current.error).toBeNull();
    expect(result.current.session?.character).toBe('ceo-time-limited');
    expect(result.current.session?.messages).toHaveLength(1);
    expect(result.current.session?.messages[0].role).toBe('buyer');
  });

  it('responde ao vendedor e grava as duas falas', async () => {
    const { result } = renderHook(() => useRolePlaySimulator({ vendorId: 'v1' }));
    await act(async () => { await result.current.startSession('procurement-skeptical'); });
    await act(async () => { await result.current.sendMessage('Temos garantia de 90 dias na estampa.'); });
    expect(result.current.session?.messages).toHaveLength(3);
    expect(result.current.session?.messages[1]).toMatchObject({
      role: 'vendor',
      text: 'Temos garantia de 90 dias na estampa.',
    });
  });

  it('encerra com pontuacao e chama onSessionEnd', async () => {
    const onSessionEnd = vi.fn();
    const { result } = renderHook(() => useRolePlaySimulator({ vendorId: 'v1', onSessionEnd }));
    await act(async () => { await result.current.startSession('hr-budget-constrained'); });
    await act(async () => { await result.current.sendMessage('Vamos entender o evento primeiro.'); });
    await act(async () => { await result.current.endSession(); });
    expect(result.current.session?.endedAt).not.toBeNull();
    expect(result.current.session?.score).toBeGreaterThan(0);
    expect(onSessionEnd).toHaveBeenCalledTimes(1);
  });
});
