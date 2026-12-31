import assert from 'node:assert/strict';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSegmentAudience } from '../useSegmentAudience';
import type { SegmentRulesV2 } from '@/segments/segmentRules';

// vi.hoisted: o vi.mock e hasteado para o topo do arquivo; sem isto o
// mockRpc ainda nao existe quando a fabrica roda (ReferenceError).
const mockRpc = vi.hoisted(() => vi.fn());

vi.mock('@/integrations/supabase/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/integrations/supabase/client')>();
  return { ...actual, supabase: { rpc: mockRpc } };
});

describe('useSegmentAudience', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    // Contrato real da RPC (20261002391230_talkx_audience_rpc.sql): modo count
    // devolve `eligible`; modo sample devolve `rows` (objetos), nao ids soltos.
    const amostra = [
      { id: "a", name: "A", nickname: null, phone: "5511999990000", company: null, avatar_url: null, contact_type: null, tags: null },
      { id: "b", name: "B", nickname: null, phone: "5511999990001", company: null, avatar_url: null, contact_type: null, tags: null },
    ];
    mockRpc.mockImplementation(async (_name: string, args: { p_mode?: string }) =>
      args.p_mode === "sample"
        ? { data: { mode: "sample", rows: amostra, count: 2, total_base: 1000, suppressed: 0 }, error: null }
        : { data: { eligible: 100, suppressed: 0 }, error: null },
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('calls talkx_resolve_audience with normalized rules', async () => {
    const rules: SegmentRulesV2 = {
      version: 2, join: 'or',
      groups: [{ id: 'g1', match: 'and' as const, rules: [{ id: 'r1', field: 'company', op: 'eq', value: 'Acme' }] }],
    };
    renderHook(() => useSegmentAudience(rules));
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(mockRpc).toHaveBeenCalledWith('talkx_resolve_audience', expect.objectContaining({ p_rules: expect.any(Object) }));
  });

  it('returns count and sample from the RPC result', async () => {
    const rules: SegmentRulesV2 = {
      version: 2, join: 'or',
      groups: [{ id: 'g1', match: 'and' as const, rules: [{ id: 'r1', field: 'company', op: 'eq', value: 'Acme' }] }],
    };
    const { result } = renderHook(() => useSegmentAudience(rules));
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(result.current.count).toBe(100);
    expect(result.current.sample.map((s) => s.id)).toEqual(["a", "b"]);
  });

  it('returns zero when no rules are provided', async () => {
    const { result } = renderHook(() => useSegmentAudience(null));
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(result.current.count).toBe(0);
  });

  it('returns zero when all rules are incomplete', async () => {
    const rules: SegmentRulesV2 = {
      version: 2, join: 'or',
      groups: [{ id: 'g1', match: 'and' as const, rules: [{ id: 'r1', field: '', op: 'eq', value: 'bad' }] }],
    };
    const { result } = renderHook(() => useSegmentAudience(rules));
    await act(async () => { vi.advanceTimersByTime(400); });
    expect(result.current.count).toBe(0);
    expect(mockRpc).not.toHaveBeenCalled();
  });
});