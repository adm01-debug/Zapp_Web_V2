import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Defeito: no passo "Público" os cartões de origem do público não diziam ao
// leitor de tela qual estava selecionado (faltava `aria-pressed`) e os campos
// "Nome da campanha" e "Descrição" não estavam ligados aos rótulos (sem
// `htmlFor`/`id`), então clicar no rótulo não focava o campo e o leitor de tela
// não anunciava o nome do campo.
const h = vi.hoisted(() => ({ ed: {} as Record<string, unknown> }));

const mocks = vi.hoisted(() => ({
  storageFrom: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  profile: { id: '11111111-2222-3333-4444-555555555555' } as { id: string } | null,
}));

vi.mock('@/components/talkx/useCampaignEditor', () => ({
  useCampaignEditor: () => ({
    ...h.ed,
    step: 2,
    setStep: vi.fn(),
    hasUnsavedChanges: () => false,
    discardPendingChanges: vi.fn(),
    handleSave: vi.fn(() => Promise.resolve('draft_1')),
  }),
  VARIABLES: [],
  MESSAGE_TEMPLATES: [],
  MEDIA_TYPES: [],
  DEFAULT_SCHEDULE_TIMEZONE: 'America/Sao_Paulo',
  CAMPAIGN_NAME_MIN_LENGTH: 3,
  CAMPAIGN_NAME_MAX_LENGTH: 200,
  MESSAGE_LIMIT: 4096,
  MORE_VARIABLES: [],
  explainDraftSaveError: (message: string | null | undefined) => message ?? null,
  completedRules: (rules: { groups: unknown[] }) => rules,
}));

vi.mock('@/hooks/crm/useContactCustomFields', () => ({
  useContactCustomFields: () => ({ fields: [] }),
}));
vi.mock('@/hooks/integrations/useTalkXInsights', () => ({
  useTalkXInsights: () => ({ data: undefined, isLoading: false, isError: false, error: null }),
}));
vi.mock('@/hooks/integrations/useTalkX', () => ({
  useTalkX: () => ({
    startCampaign: vi.fn(), pauseCampaign: vi.fn(), cancelCampaign: vi.fn(),
    updateCampaign: { mutateAsync: vi.fn() },
  }),
}));
vi.mock('@/hooks/integrations/useTalkXSegments', () => ({
  useAudienceEstimate: () => ({ data: undefined, isFetching: false }),
  RULE_FIELDS: [{ value: 'company', label: 'Empresa', kind: 'text' }],
  RULE_OPS: { text: [{ value: 'eq', label: 'é' }] },
}));
vi.mock('@/hooks/integrations/useTalkXCampaignSummary', () => ({
  useTalkXCampaignSummary: () => ({
    total: 0, eligible: 0, suppressed: 0, isLoading: false, isError: false, error: null, refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/crm/useCRMAdminAccess', () => ({ useCRMAdminAccess: () => false }));
vi.mock('@/hooks/integrations/useTalkXLinks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/integrations/useTalkXLinks')>();
  return {
    ...actual,
    useTalkXLinks: () => ({
      links: [], clicks: {}, isLoading: false, isError: false, error: null,
      refetch: vi.fn(),
      upsertLink: { mutate: vi.fn(), isPending: false },
      deleteLink: { mutate: vi.fn(), isPending: false },
    }),
  };
});


vi.mock('@/hooks/talkx/useTalkxAi', () => ({
  useTalkxAi: () => ({ mutate: vi.fn(), isPending: false, isError: false, data: undefined }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: mocks.storageFrom } },
}));
vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: mocks.profile }),
}));

import { TalkXCampaignWizard } from '@/components/talkx/TalkXCampaignWizard';

/**
 * X129 — anexar mídia por upload no wizard de campanha.
 *
 * Antes desta correção o passo de mensagem só tinha o campo de URL pública
 * (`TalkXCampaignWizard.tsx` oferecia apenas "https://…"), então o operador
 * precisava hospedar o arquivo fora do sistema. O wizard passou a usar o MESMO
 * componente do editor de template (`TalkXMediaDropzone`, X095), que valida
 * contra a regra do bucket `talkx-media` (X061). O teste garante que o passo de
 * mensagem oferece o envio de arquivo e que o valor devolvido pelo componente
 * chega ao estado que o formulário salva (`mediaUrl`).
 */

function editorState(overrides: Record<string, unknown> = {}) {
  return {
    saving: false,
    name: 'Campanha Alfa', setName: vi.fn(),
    description: 'Produtos de escritório', setDescription: vi.fn(),
    objective: 'sales', setObjective: vi.fn(),
    audienceSource: 'segment', setAudienceSource: vi.fn(),
    segments: [{ id: 's1', name: 'Clientes ativos', status: 'active', estimated_count: 10 }],
    segmentIds: [], setSegmentIds: vi.fn(), segmentSearch: '', setSegmentSearch: vi.fn(), toggleSegmentId: vi.fn(),
    selectedSegments: [], segmentEstimates: {},
    audienceCount: 10, audienceRules: { groups: [{ id: 'g1', match: 'and', rules: [] }] },
    addAudienceRule: vi.fn(), updateAudienceRule: vi.fn(), removeAudienceRule: vi.fn(), setGroupMatch: vi.fn(),
    contactSearch: '', setContactSearch: vi.fn(), companyFilter: 'all', setCompanyFilter: vi.fn(),
    companies: [], filteredContacts: [], toggleContact: vi.fn(), selectAll: vi.fn(), clearFilters: vi.fn(),
    templates: [], templateId: '', applyTemplate: vi.fn(), selectedTemplate: null,
    messageTemplate: 'Olá', setMessageTemplate: vi.fn(), insertVariable: vi.fn(),
    mediaUrl: '', setMediaUrl: vi.fn(), mediaType: '', setMediaType: vi.fn(), hasMedia: true, toggleMedia: vi.fn(),
    connectionId: 'c1', setConnectionId: vi.fn(),
    connections: [{ id: 'c1', name: 'Linha principal', phone_number: '5511999999999' }],
    owner: null, setOwner: vi.fn(), owners: [],
    contacts: [], selectedContacts: [], audienceTotal: 12, eligibleCount: 10,
    suppressedCount: 2, respectSuppression: true, setRespectSuppression: vi.fn(),
    messagesPerMinute: 20, estimatedTime: '5 min',
    typingDelay: [1.5, 4], setTypingDelay: vi.fn(), sendInterval: [8, 20], setSendInterval: vi.fn(),
    speedProfile: 'moderate', setSpeedProfile: vi.fn(),
    isScheduled: false, scheduledAt: '', setScheduledAt: vi.fn(),
    scheduleTimezone: 'America/Sao_Paulo', setScheduleTimezone: vi.fn(),
    scheduleConfigError: null, minimumScheduledAt: '2026-10-09T10:00',
    sendWindowEnabled: false, setSendWindowEnabled: vi.fn(),
    sendWindowStart: '08:00', setSendWindowStart: vi.fn(), sendWindowEnd: '18:00', setSendWindowEnd: vi.fn(),
    businessHoursOnly: false, setBusinessHoursOnly: vi.fn(), toggleSchedule: vi.fn(),
    confirmConsent: true, setConfirmConsent: vi.fn(),
    confirmContent: true, setConfirmContent: vi.fn(),
    confirmSuppression: true, setConfirmSuppression: vi.fn(),
    canProceed: { 1: true, 2: true, 3: true, 4: true },
    draftCampaignId: 'draft_1',
    ...overrides,
  };
}

beforeEach(() => {
  mocks.storageFrom.mockImplementation((bucket: string) => ({
    upload: (path: string, file: unknown, opts: unknown) => mocks.upload(bucket, path, file, opts),
    remove: (paths: string[]) => mocks.remove(bucket, paths),
  }));
  mocks.upload.mockResolvedValue({ data: { path: 'x' }, error: null });
  mocks.remove.mockResolvedValue({ data: null, error: null });
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 100, height: 100, close: vi.fn() })));
});

describe('TalkXCampaignWizard — anexar mídia por upload (X129)', () => {
  beforeEach(() => {
    Object.assign(h.ed, editorState());
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('o passo de mensagem oferece envio de arquivo, não só URL', () => {
    render(<TalkXCampaignWizard campaign={null} onClose={vi.fn()} />);
    expect(screen.getByTestId('talkx-media-input')).toBeInTheDocument();
    expect(screen.getByText(/Envie um arquivo/i)).toBeInTheDocument();
  });

  it('arquivo recusado pela regra do bucket não chama o Storage', () => {
    render(<TalkXCampaignWizard campaign={null} onClose={vi.fn()} />);
    const file = new File([new Uint8Array(1)], 'malicioso.exe', { type: 'application/x-msdownload' });
    fireEvent.change(screen.getByTestId('talkx-media-input'), { target: { files: [file] } });
    expect(h.ed.setMediaUrl).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it('arquivo aceito sobe para talkx-media e vira a mídia do formulário', async () => {
    render(<TalkXCampaignWizard campaign={null} onClose={vi.fn()} />);
    const file = new File([new Uint8Array(1)], 'contrato.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('talkx-media-input'), { target: { files: [file] } });
    await waitFor(() => expect(h.ed.setMediaUrl).toHaveBeenCalled());
    const chamadas = (h.ed.setMediaUrl as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    const url = String(chamadas[0][0]);
    expect(String(url)).toMatch(/^talkx-media\/[^/]+\/.+-contrato\.pdf$/);
    expect(mocks.upload.mock.calls[0]?.[0]).toBe('talkx-media');
    expect(String(mocks.upload.mock.calls[0]?.[1])).toContain('contrato.pdf');
  });
});
