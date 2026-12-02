import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// X133 — passo Entrega: dias da semana, "não perturbe" e limite diário vigente.
// O horário de não perturbe e o limite diário são GLOBAIS (talkx_settings); a
// campanha só escolhe os dias e se respeita o DND.

const s = vi.hoisted(() => ({
  settings: { data: [] as { key: string; value: unknown; description: string | null }[] | undefined, isLoading: false, isError: false },
}));

vi.mock('@/hooks/crm/useContactCustomFields', () => ({
  useContactCustomFields: () => ({ fields: [] }),
}));
vi.mock('@/hooks/integrations/useTalkXSettings', () => ({
  useTalkXSettings: () => s.settings,
}));
vi.mock('@/hooks/integrations/useTalkXInsights', () => ({
  useTalkXInsights: () => ({ data: undefined, isLoading: false, isError: false, error: null }),
}));
vi.mock('@/hooks/integrations/useTalkXLaunchChecks', () => ({
  useTalkXLaunchChecks: () => ({ checks: null, blockers: [], isLoading: false }),
}));
vi.mock('@/components/talkx/useTalkXLifecycle', () => ({
  useTalkXLifecycle: () => ({ request: vi.fn() }),
  TalkXLifecycleDialog: () => null,
}));
vi.mock('@/components/talkx/tracking/TalkXTestSendCard', () => ({ TalkXTestSendCard: () => null }));

import { TalkXWizardDelivery, TalkXWizardReview } from '@/components/talkx/TalkXWizardDelivery';
import type { WizardState } from '@/components/talkx/TalkXCampaignWizard';

const ALL = [0, 1, 2, 3, 4, 5, 6];

function deliveryEd(overrides: Record<string, unknown> = {}) {
  return {
    isScheduled: false, scheduledAt: '', scheduleTimezone: 'America/Sao_Paulo',
    toggleSchedule: vi.fn(), setScheduledAt: vi.fn(), setScheduleTimezone: vi.fn(),
    sendWindowEnabled: false, sendWindowStart: '08:00', sendWindowEnd: '18:00',
    setSendWindowEnabled: vi.fn(), setSendWindowStart: vi.fn(), setSendWindowEnd: vi.fn(),
    businessHoursOnly: false, setBusinessHoursOnly: vi.fn(),
    sendWeekdays: ALL, setSendWeekdays: vi.fn(), respectDnd: true, setRespectDnd: vi.fn(),
    speedProfile: 'moderate', setSpeedProfile: vi.fn(),
    typingDelay: [1, 3], setTypingDelay: vi.fn(), sendInterval: [8, 20], setSendInterval: vi.fn(),
    messagesPerMinute: 4, estimatedTime: '5 min',
    respectSuppression: true, setRespectSuppression: vi.fn(),
    confirmConsent: true, setConfirmConsent: vi.fn(), confirmContent: true, setConfirmContent: vi.fn(),
    confirmSuppression: true, setConfirmSuppression: vi.fn(),
    suppressedCount: 0, audienceTotal: 10, eligibleCount: 10,
    connections: [{ id: 'c1', name: 'Conexão', phone_number: '5511999999999' }], connectionId: 'c1',
    templateId: '', name: 'Campanha', objective: 'vendas', description: '',
    audienceSource: 'contacts', selectedContacts: [], selectedSegments: [], segmentEstimates: {},
    messageTemplate: 'Oi', selectedTemplate: null, hasMedia: false, mediaUrl: '', mediaType: '',
    interactive: null, contacts: [], canProceed: { 1: true, 2: true, 3: true, 4: true }, saving: false,
    handleSave: vi.fn(), sendTest: vi.fn(),
    ...overrides,
  } as unknown as WizardState;
}

const dayButton = (label: string) => screen.getByRole('button', { name: label });

describe('TalkXWizardDelivery — dias de envio e não perturbe (X133)', () => {
  afterEach(() => {
    vi.clearAllMocks();
    s.settings = { data: [], isLoading: false, isError: false };
  });

  it('mostra os 7 dias marcados e "Todos os dias" ativo quando a campanha não restringe', () => {
    render(<TalkXWizardDelivery ed={deliveryEd()} />);
    expect(dayButton('Todos os dias').getAttribute('aria-pressed')).toBe('true');
    for (const label of ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']) {
      expect(dayButton(label).getAttribute('aria-pressed')).toBe('true');
    }
  });

  it('desmarcar um dia chama setSendWeekdays sem ele; marcar devolve em ordem', () => {
    const setSendWeekdays = vi.fn();
    const { rerender } = render(<TalkXWizardDelivery ed={deliveryEd({ setSendWeekdays })} />);
    fireEvent.click(dayButton('Dom'));
    expect(setSendWeekdays).toHaveBeenLastCalledWith([1, 2, 3, 4, 5, 6]);

    rerender(<TalkXWizardDelivery ed={deliveryEd({ setSendWeekdays, sendWeekdays: [1, 5] })} />);
    expect(dayButton('Todos os dias').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(dayButton('Qua'));
    expect(setSendWeekdays).toHaveBeenLastCalledWith([1, 3, 5]);

    fireEvent.click(dayButton('Todos os dias'));
    expect(setSendWeekdays).toHaveBeenLastCalledWith(ALL);
  });

  it('nenhum dia marcado mostra o aviso', () => {
    render(<TalkXWizardDelivery ed={deliveryEd({ sendWeekdays: [] })} />);
    expect(screen.getByRole('alert').textContent).toContain('Escolha ao menos um dia de envio.');
  });

  it('o interruptor de não perturbe chama setRespectDnd e mostra o horário global', () => {
    s.settings = {
      data: [
        { key: 'dnd_hours', value: { start: '21:00', end: '08:00', sundays: false, holidays: [] }, description: null },
        { key: 'daily_limit_per_connection', value: 500, description: null },
      ],
      isLoading: false,
      isError: false,
    };
    const setRespectDnd = vi.fn();
    render(<TalkXWizardDelivery ed={deliveryEd({ setRespectDnd })} />);

    expect(screen.getByText(/Pausa os envios das 21:00–08:00/)).toBeTruthy();
    expect(screen.getByText(/Limite diário por conexão: 500 mensagens/)).toBeTruthy();

    fireEvent.click(screen.getByRole('switch', { name: 'Respeitar não perturbe' }));
    expect(setRespectDnd).toHaveBeenCalledWith(false);
  });

  it('sem configurações gravadas: avisa que não há horário e não inventa limite diário', () => {
    render(<TalkXWizardDelivery ed={deliveryEd()} />);
    expect(screen.getByText(/Nenhum horário de não perturbe definido/)).toBeTruthy();
    expect(screen.queryByText(/Limite diário por conexão/)).toBeNull();
  });

  it('carregando e erro das configurações têm texto próprio', () => {
    s.settings = { data: undefined, isLoading: true, isError: false };
    const { rerender } = render(<TalkXWizardDelivery ed={deliveryEd()} />);
    expect(screen.getByText(/Carregando o horário definido/)).toBeTruthy();

    s.settings = { data: undefined, isLoading: false, isError: true };
    rerender(<TalkXWizardDelivery ed={deliveryEd({ respectDnd: false })} />);
    expect(screen.getByText(/Não foi possível ler o horário de não perturbe/)).toBeTruthy();
  });

  it('a revisão inclui os dias escolhidos e o DND desligado no resumo do agendamento', () => {
    render(<TalkXWizardReview ed={deliveryEd({ sendWeekdays: [1, 2, 3, 4, 5], respectDnd: false })} campaign={null} onLaunched={vi.fn()} />);
    expect(screen.getByText(/Dias úteis \(seg a sex\) · Sem não perturbe/)).toBeTruthy();
  });

  it('a revisão não acrescenta nada quando a campanha envia todos os dias e respeita o DND', () => {
    render(<TalkXWizardReview ed={deliveryEd()} campaign={null} onLaunched={vi.fn()} />);
    expect(screen.queryByText(/Todos os dias/)).toBeNull();
    expect(screen.queryByText(/Sem não perturbe/)).toBeNull();
  });
});
