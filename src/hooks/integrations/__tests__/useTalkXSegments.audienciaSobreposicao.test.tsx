/**
 * X109 — hooks das sub-abas "Prévia e Contatos" (useAudiencePage) e
 * "Sobreposição" (useSegmentOverlap) do detalhe do segmento.
 *
 * Sobreposição: |A ∩ B| = |A| + |B| − |A ∪ B|, com as três contagens na RPC
 * talkx_resolve_audience montadas no cliente (splitRules), nunca por
 * p_segment_ids — o servidor leria as regras salvas cruas e o número deixaria de
 * bater com o "Público estimado".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const f = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'user-1' }, user: { id: 'user-1' }, session: null, loading: false }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (name: string, args: Record<string, unknown>) => f.rpc(name, args) },
}));
vi.mock('@/lib/supabaseHelpers', () => ({ fromTable: vi.fn() }));

import {
  useAudiencePage,
  useSegmentOverlap,
  SEGMENT_OVERLAP_MAX,
  type SegmentRules,
  type TalkXSegment,
} from '../useTalkXSegments';

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

const regra = (id: string, value: string): SegmentRules => ({
  groups: [{ id: `g-${id}`, match: 'and', rules: [{ id: `r-${id}`, field: 'tags', op: 'contains', value }] }],
});

const seg = (id: string, rules: SegmentRules): TalkXSegment => ({
  id, name: `Segmento ${id}`, description: null, origin: 'zapp', status: 'active', is_favorite: false,
  rules, estimated_count: 0, last_used_at: null, created_by: null,
  created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z',
});

const valoresDe = (args: Record<string, unknown>) =>
  ((args.p_rules as SegmentRules).groups ?? []).flatMap((g) => g.rules.map((r) => r.value)).sort().join('+');

beforeEach(() => { f.rpc.mockReset(); });

describe('useSegmentOverlap', () => {
  it('A=10, B=8, A∪B=14 → intersecção 4 e 40% de A, sem p_segment_ids', async () => {
    const contagens: Record<string, number> = { VIP: 10, Office: 8, 'Office+VIP': 14 };
    f.rpc.mockImplementation((_n: string, args: Record<string, unknown>) =>
      Promise.resolve({ data: { mode: 'count', eligible: contagens[valoresDe(args)] }, error: null }));

    const a = seg('a', regra('a', 'VIP'));
    const b = seg('b', regra('b', 'Office'));
    const { result } = renderHook(() => useSegmentOverlap(a, [b], true), { wrapper });

    await waitFor(() => expect(result.current.rows[0].status).toBe('ok'));
    const row = result.current.rows[0];
    expect(row.status === 'ok' && row.intersection).toBe(4);
    expect(row.status === 'ok' && row.pctOfBase).toBe(40);
    expect(result.current.baseCount).toBe(10);
    expect(f.rpc.mock.calls.every(([, args]) => (args as Record<string, unknown>).p_segment_ids === null)).toBe(true);
    expect(f.rpc.mock.calls.every(([, args]) => (args as Record<string, unknown>).p_mode === 'count')).toBe(true);
  });

  it('segmento com setor/UF do CRM (ponteOnly) é pulado sem chamar a RPC para ele', async () => {
    f.rpc.mockResolvedValue({ data: { mode: 'count', eligible: 5 }, error: null });
    const a = seg('a', regra('a', 'VIP'));
    const ponte = seg('p', { groups: [{ id: 'gp', match: 'and', rules: [{ id: 'rp', field: 'real_uf', op: 'eq', value: 'SP' }] }] });
    const { result } = renderHook(() => useSegmentOverlap(a, [ponte], true), { wrapper });

    await waitFor(() => expect(result.current.baseCount).toBe(5));
    expect(result.current.rows[0].status).toBe('skipped');
    expect(f.rpc).toHaveBeenCalledTimes(1); // só a contagem do próprio segmento
  });

  it('segmento só com condições "em breve" é pulado (não vira "toda a base")', () => {
    const a = seg('a', regra('a', 'VIP'));
    const emBreve = seg('e', { groups: [{ id: 'ge', match: 'and', rules: [{ id: 're', field: 'lead_score', op: 'gte', value: '60' }] }] });
    const { result } = renderHook(() => useSegmentOverlap(a, [emBreve], false), { wrapper });
    expect(result.current.rows[0].status).toBe('skipped');
  });

  it('disabled (aba fechada) não faz nenhuma contagem', () => {
    renderHook(() => useSegmentOverlap(seg('a', regra('a', 'VIP')), [seg('b', regra('b', 'Office'))], false), { wrapper });
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it(`compara no máximo ${SEGMENT_OVERLAP_MAX} segmentos e avisa o corte`, () => {
    const outros = Array.from({ length: SEGMENT_OVERLAP_MAX + 2 }, (_, i) => seg(`o${i}`, regra(`o${i}`, `T${i}`)));
    const { result } = renderHook(() => useSegmentOverlap(seg('a', regra('a', 'VIP')), outros, false), { wrapper });
    expect(result.current.rows).toHaveLength(SEGMENT_OVERLAP_MAX);
    expect(result.current.truncated).toBe(true);
  });

  it('erro da RPC vira estado de erro na linha', async () => {
    f.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    const { result } = renderHook(() => useSegmentOverlap(seg('a', regra('a', 'VIP')), [seg('b', regra('b', 'Office'))], true), { wrapper });
    await waitFor(() => expect(result.current.rows[0].status).toBe('error'));
    expect(result.current.baseError).toBe('permission denied');
  });
});

describe('useAudiencePage', () => {
  const pagina = (ids: string[], hasMore: boolean, nextAfter: string | null) => ({
    data: {
      mode: 'page',
      rows: ids.map((id) => ({ id, name: id, nickname: null, phone: '55119****0001', company: null, avatar_url: null, tags: null })),
      has_more: hasMore,
      next_after: nextAfter,
    },
    error: null,
  });

  it('Próxima manda p_after=next_after, para em has_more=false e Anterior volta ao cursor anterior', async () => {
    f.rpc.mockImplementation((_n: string, args: Record<string, unknown>) =>
      Promise.resolve(args.p_after === 'cur-1' ? pagina(['c3'], false, null) : pagina(['c1', 'c2'], true, 'cur-1')));

    const { result } = renderHook(() => useAudiencePage(regra('a', 'VIP'), 2, true), { wrapper });
    await waitFor(() => expect(result.current.data?.rows.map((r) => r.id)).toEqual(['c1', 'c2']));
    expect(f.rpc.mock.calls[0][1]).toMatchObject({ p_mode: 'page', p_limit: 2, p_after: null, p_segment_ids: null });
    expect(result.current.canPrev).toBe(false);
    expect(result.current.canNext).toBe(true);

    act(() => result.current.next());
    await waitFor(() => expect(result.current.data?.rows.map((r) => r.id)).toEqual(['c3']));
    expect(f.rpc).toHaveBeenLastCalledWith('talkx_resolve_audience', expect.objectContaining({ p_after: 'cur-1' }));
    expect(result.current.page).toBe(2);
    expect(result.current.canNext).toBe(false);

    act(() => result.current.prev());
    await waitFor(() => expect(result.current.data?.rows.map((r) => r.id)).toEqual(['c1', 'c2']));
    expect(result.current.page).toBe(1);
  });

  it('segmento só com condições "em breve" não consulta e marca notComputable', async () => {
    const emBreve: SegmentRules = { groups: [{ id: 'ge', match: 'and', rules: [{ id: 're', field: 'lead_score', op: 'gte', value: '60' }] }] };
    const { result } = renderHook(() => useAudiencePage(emBreve, 25, true), { wrapper });
    await waitFor(() => expect(result.current.data?.notComputable).toBe(true));
    expect(result.current.data?.notComputableReason).toMatch(/em breve/);
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it('segmento com setor/UF do CRM (ponteOnly) não consulta, não vira erro e marca notComputable com o motivo', async () => {
    const ponte: SegmentRules = { groups: [{ id: 'gp', match: 'and', rules: [{ id: 'rp', field: 'real_sector', op: 'eq', value: 'Varejo' }] }] };
    const { result } = renderHook(() => useAudiencePage(ponte, 25, true), { wrapper });
    await waitFor(() => expect(result.current.data?.notComputable).toBe(true));
    expect(result.current.isError).toBe(false);
    expect(result.current.data?.notComputableReason).toMatch(/setor\/UF do CRM/);
    expect(result.current.canNext).toBe(false);
    expect(f.rpc).not.toHaveBeenCalled();
  });
});
