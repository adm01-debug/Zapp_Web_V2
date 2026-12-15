import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/crm/useContactCustomFields', () => ({
  useContactCustomFields: () => ({ fields: [] }),
}));
// X133 (main): o passo 3 lê `talkx_settings` por react-query; o teste é de X131,
// então o hook é dublado em vez de montar um QueryClientProvider.
vi.mock('@/hooks/integrations/useTalkXSettings', () => ({
  useTalkXSettings: () => ({ data: [] }),
}));
vi.mock('@/hooks/integrations/useTalkXInsights', () => ({
  useTalkXInsights: () => ({ data: [] }),
}));
vi.mock('@/hooks/integrations/useTalkXLaunchChecks', () => ({
  useTalkXLaunchChecks: () => ({ checks: null, blockers: [], isLoading: false }),
}));
vi.mock('@/hooks/integrations/useTalkX', () => ({
  useTalkX: () => ({
    startCampaign: vi.fn(), pauseCampaign: vi.fn(), cancelCampaign: vi.fn(),
    updateCampaign: { mutateAsync: vi.fn() },
  }),
}));

import { TalkXWizardDelivery, TalkXWizardReview } from '../TalkXWizardDelivery';
import type { WizardState } from '../TalkXCampaignWizard';
import type { WizardAudienceSummary } from '../useWizardAudienceSummary';

/**
 * X131 — Entrega (passo 3) e Revisão (passo 4) usam o MESMO resumo do servidor
 * que o rail. Os números locais do editor (1.187 elegíveis / 61 suprimidos /
 * "~2h 30min") são deliberadamente diferentes dos do servidor (900 / 100 /
 * "~5h 10min") para provar a origem do que aparece na tela.
 */

function reviewEd(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Campanha X131', description: '', objective: 'sales',
    audienceSource: 'contacts', selectedSegment: null, selectedSegments: [],
    selectedContacts: [], eligibleCount: 1187, audienceTotal: 1248,
    respectSuppression: true, suppressedCount: 61,
    selectedTemplate: null, messageTemplate: 'Oi {{nome}}',
    speedProfile: 'normal', messagesPerMinute: 20, estimatedTime: '~2h 30min',
    typingDelay: [2, 4], sendInterval: [10, 20],
    isScheduled: false, scheduledAt: '', scheduleTimezone: 'America/Sao_Paulo',
    sendWindowEnabled: false, sendWindowStart: '08:00', sendWindowEnd: '18:00',
    businessHoursOnly: false,
    // X133 (main): dias de envio e "não perturbe" do passo 3.
    sendWeekdays: [0, 1, 2, 3, 4, 5, 6], setSendWeekdays: vi.fn(),
    respectDnd: true, setRespectDnd: vi.fn(),
    connectionId: 'c1', connections: [{ id: 'c1', name: 'Conexão', phone_number: '5511999999999' }],
    contacts: [],
    confirmConsent: true, confirmContent: true, confirmSuppression: true,
    canProceed: { 1: true, 2: true, 3: true, 4: true },
    saving: false, hasMedia: false, mediaUrl: '', mediaType: null,
    handleSave: vi.fn(), setStep: vi.fn(),
    setTypingDelay: vi.fn(), setSendInterval: vi.fn(), setSpeedProfile: vi.fn(),
    ...overrides,
  } as unknown as WizardState;
}

const SERVER: WizardAudienceSummary = {
  status: 'server', total: 1000, eligible: 900, suppressed: 100, durationLabel: '~5h 10min', manualCount: 0,
};

describe('TalkXWizardReview — resumo do servidor (X131)', () => {
  it('com o resumo do servidor: elegíveis, suprimidos, % e duração vêm dele', () => {
    render(<TalkXWizardReview ed={reviewEd()} audience={SERVER} campaign={null} onLaunched={() => {}} />);

    expect(screen.getByText('900')).toBeInTheDocument();
    expect(screen.getByText('900 contatos elegíveis')).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(screen.getByText('100 contatos excluídos')).toBeInTheDocument();
    expect(screen.getByText('10,0%')).toBeInTheDocument();
    expect(screen.getByText('~5h 10min')).toBeInTheDocument();
    // nenhum número local do editor sobra na revisão
    expect(screen.queryByText('1.187')).toBeNull();
    expect(screen.queryByText('~2h 30min')).toBeNull();
  });

  it('servidor consultando: "…" no lugar dos números (nada de contagem local)', () => {
    render(<TalkXWizardReview ed={reviewEd()} audience={{ ...SERVER, status: 'loading' }} campaign={null} onLaunched={() => {}} />);
    expect(screen.getByText('… contatos elegíveis')).toBeInTheDocument();
    expect(screen.queryByText('1.187')).toBeNull();
  });

  it('servidor com erro: "—" no lugar dos números, nunca um 0 que pareça contagem', () => {
    render(<TalkXWizardReview ed={reviewEd()} audience={{ ...SERVER, status: 'error' }} campaign={null} onLaunched={() => {}} />);
    expect(screen.getByText('— contatos elegíveis')).toBeInTheDocument();
    expect(screen.getByText('— contatos excluídos')).toBeInTheDocument();
  });

  it('seleção manual sem regras: o público é a própria seleção (local)', () => {
    render(<TalkXWizardReview ed={reviewEd()} audience={{ ...SERVER, status: 'manual', manualCount: 1187 }} campaign={null} onLaunched={() => {}} />);
    expect(screen.getByText('1.187')).toBeInTheDocument();
    expect(screen.getByText('~2h 30min')).toBeInTheDocument();
  });
});

describe('TalkXWizardDelivery — duração e supressão do servidor (X131)', () => {
  it('a simulação humana mostra a duração do servidor e os suprimidos dele', () => {
    render(<TalkXWizardDelivery ed={reviewEd()} audience={SERVER} />);
    expect(screen.getByText(/duração estimada ~5h 10min/)).toBeInTheDocument();
    expect(screen.getByText(/\(100 no público atual\)/)).toBeInTheDocument();
    expect(screen.queryByText(/~2h 30min/)).toBeNull();
  });

  it('sem resumo (render isolado): mantém a estimativa local do editor', () => {
    render(<TalkXWizardDelivery ed={reviewEd()} />);
    expect(screen.getByText(/duração estimada ~2h 30min/)).toBeInTheDocument();
    expect(screen.getByText(/\(61 no público atual\)/)).toBeInTheDocument();
  });
});
