import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTrainingMode } from '../useTrainingMode';

describe('useTrainingMode', () => {
  beforeEach(() => localStorage.clear());

  it('comeca desligado e nao explica nada', () => {
    const { result } = renderHook(() => useTrainingMode());
    expect(result.current.isEnabled).toBe(false);
    expect(result.current.getExplanation('s1')).toBeNull();
  });

  it('liga, explica e persiste em localStorage', () => {
    const { result } = renderHook(() => useTrainingMode());
    act(() => result.current.toggle());
    expect(result.current.isEnabled).toBe(true);
    expect(localStorage.getItem('copilot-training-mode')).toBe('true');

    const exp = result.current.getExplanation('s1');
    expect(exp?.suggestionId).toBe('s1');
    expect(exp?.triggerSignals.length).toBeGreaterThan(0);
    expect(exp?.confidenceScore).toBeGreaterThan(0);
  });

  it('religa o estado salvo na proxima montagem', () => {
    localStorage.setItem('copilot-training-mode', 'true');
    const { result } = renderHook(() => useTrainingMode());
    expect(result.current.isEnabled).toBe(true);
  });
});
