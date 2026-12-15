import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * X131 — resumo único do público do wizard (rail, Entrega e Revisão).
 *
 * O hook do servidor (`useTalkXCampaignSummary`) é mockado: aqui se prova o
 * mapeamento para `status`, os parâmetros enviados à RPC e a duração estimada
 * a partir dos ELEGÍVEIS do servidor (não da contagem local do editor).
 */

const summaryMock = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/integrations/useTalkXCampaignSummary', () => ({
  useTalkXCampaignSummary: summaryMock,
}));

import { useWizardAudienceSummary, wizardDurationLabel, type WizardAudienceSummary } from '../useWizardAudienceSummary';
import { estimateSeconds, fmtDurationShort } from '../talkxShared';

const RULES = { groups: [{ id: 'g1', match: 'and', rules: [{ field: 'company', op: 'eq', value: 'Acme' }] }] };

function edWith(overrides: Record<string, unknown> = {}) {
  return {
    audienceRules: { groups: [] },
    audienceSource: 'contacts',
    segmentIds: [],
    selectedContacts: [],
    typingDelay: [2, 4],
    sendInterval: [10, 20],
    ...overrides,
  } as unknown as Parameters<typeof useWizardAudienceSummary>[0];
}

function serverSummary(over: Record<string, unknown> = {}) {
  return { total: 1248, eligible: 1187, suppressed: 61, isLoading: false, isError: false, ...over };
}

beforeEach(() => {
  summaryMock.mockReset();
  summaryMock.mockReturnValue(serverSummary());
});

describe('useWizardAudienceSummary (X131)', () => {
  it('segmentos escolhidos: números e duração do servidor', () => {
    const { result } = renderHook(() => useWizardAudienceSummary(edWith({ audienceSource: 'segment', segmentIds: ['seg-a'] })));

    expect(summaryMock).toHaveBeenCalledWith({ rules: null, segmentIds: ['seg-a'], crm360: false, enabled: true });
    expect(result.current.status).toBe('server');
    expect(result.current.eligible).toBe(1187);
    expect(result.current.suppressed).toBe(61);
    expect(result.current.total).toBe(1248);
    // estimateSeconds recebe ms: delays de 2–4s e intervalos de 10–20s.
    expect(result.current.durationLabel).toBe(fmtDurationShort(estimateSeconds(1187, 2000, 4000, 10000, 20000)));
  });

  it('regras completas sem seleção manual: consulta as regras', () => {
    const { result } = renderHook(() => useWizardAudienceSummary(edWith({ audienceRules: RULES })));
    expect(summaryMock.mock.calls[0][0].enabled).toBe(true);
    expect(summaryMock.mock.calls[0][0].segmentIds).toBeNull();
    expect(result.current.status).toBe('server');
  });

  it('carregando e erro viram status próprios', () => {
    summaryMock.mockReturnValue(serverSummary({ isLoading: true }));
    const loading = renderHook(() => useWizardAudienceSummary(edWith({ audienceRules: RULES })));
    expect(loading.result.current.status).toBe('loading');

    summaryMock.mockReturnValue(serverSummary({ isError: true }));
    const failed = renderHook(() => useWizardAudienceSummary(edWith({ audienceRules: RULES })));
    expect(failed.result.current.status).toBe('error');
  });

  it('seleção manual + regras: nenhum número do servidor vale (manualNarrows)', () => {
    const { result } = renderHook(() => useWizardAudienceSummary(edWith({ audienceRules: RULES, selectedContacts: [{ id: 'c1' }] })));
    expect(result.current.status).toBe('manualNarrows');
  });

  it('só seleção manual: o público é a seleção, sem consultar o servidor', () => {
    const { result } = renderHook(() => useWizardAudienceSummary(edWith({ selectedContacts: [{ id: 'c1' }, { id: 'c2' }] })));
    expect(summaryMock.mock.calls[0][0].enabled).toBe(false);
    expect(result.current.status).toBe('manual');
    expect(result.current.manualCount).toBe(2);
  });

  it('sem recorte consultável: none', () => {
    const { result } = renderHook(() => useWizardAudienceSummary(edWith({ audienceSource: 'segment' })));
    expect(result.current.status).toBe('none');
  });

  it('sem elegíveis no servidor: duração nula (nunca "< 1 min" de zero contatos)', () => {
    summaryMock.mockReturnValue(serverSummary({ total: 0, eligible: 0, suppressed: 0 }));
    const { result } = renderHook(() => useWizardAudienceSummary(edWith({ audienceRules: RULES })));
    expect(result.current.durationLabel).toBeNull();
  });
});

describe('wizardDurationLabel (X131)', () => {
  const base: WizardAudienceSummary = { status: 'server', total: 10, eligible: 9, suppressed: 1, durationLabel: '~3 min', manualCount: 0 };

  it('servidor manda; carregando "…"; erro e manual+regras "—"; manual e sem resumo usam o local', () => {
    expect(wizardDurationLabel(base, '~9h')).toBe('~3 min');
    expect(wizardDurationLabel({ ...base, status: 'loading' }, '~9h')).toBe('…');
    expect(wizardDurationLabel({ ...base, status: 'error' }, '~9h')).toBe('—');
    expect(wizardDurationLabel({ ...base, status: 'manualNarrows' }, '~9h')).toBe('—');
    expect(wizardDurationLabel({ ...base, status: 'manual' }, '~9h')).toBe('~9h');
    expect(wizardDurationLabel(undefined, '~9h')).toBe('~9h');
  });
});
