/**
 * J12/S084 — a aba Journey montada: estatísticas do hook + barra de filtros + timeline.
 *
 * O hook (`useJourneyTimeline`) e a ponte com o Chat são mockados; os componentes de apresentação
 * (filtros, timeline, cartão do episódio, hero) são os REAIS. O que se prova aqui é a ligação:
 *   - os dias que o hook entrega aparecem, com o dia e o episódio;
 *   - trocar período/tipo/pessoa volta ao hook com o valor certo (`period`, `category`, `users`);
 *   - clicar num episódio de mensagem abre a mensagem na conversa (`openMessage`);
 *   - episódio que não abre na tela avisa em vez de fingir;
 *   - erro do carregamento mostra o aviso, e `hasMore` mostra "Carregar mais" que chama `loadMore`.
 */
import { afterEach, beforeAll, describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { JourneyTab } from '../JourneyTab';
import type { JourneyTimelineState } from '@/hooks/chat/journey/useJourneyTimeline';
import type { JourneyDay } from '@/lib/journey/model';
import type { StatsInput } from '@/lib/journey/stats';

const mockUseJourneyTimeline = vi.fn();
const mockOpenMessage = vi.fn();
const mockToast = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn(), success: vi.fn() }));

vi.mock('@/hooks/chat/journey/useJourneyTimeline', () => ({
  useJourneyTimeline: (...args: unknown[]) => mockUseJourneyTimeline(...args),
}));

vi.mock('@/components/inbox/chat/chatMessageNavigation', () => ({
  useChatMessageNavigation: () => ({ registerScrollToMessage: () => {}, openMessage: mockOpenMessage }),
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'maria', email: 'maria@exemplo.com' }, profile: { name: 'Maria Souza', avatar_url: null } }),
}));

vi.mock('sonner', () => ({ toast: mockToast }));

// Radix: o Popover não abre sob jsdom e o Select precisa dos stubs de ponteiro.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
});

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PopoverTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  PopoverContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
});

const ENTRADA_VAZIA: StatsInput = {
  messages: [], calls: [], emails: [], notes: [], tasks: [], files: [], deals: [], transfers: [], cases: [],
  csat: { average: null, count: 0 },
};

function entradaComMensagens(): StatsInput {
  const agora = new Date();
  return {
    ...ENTRADA_VAZIA,
    messages: [
      { id: 'msg-1', sender: 'contact', agentId: null, at: new Date(agora.getTime() - 3_600_000).toISOString() },
      { id: 'msg-2', sender: 'agent', agentId: 'maria', at: new Date(agora.getTime() - 1_800_000).toISOString() },
    ],
  };
}

/** Dia local de hoje, o mesmo formato `yyyy-MM-dd` do hook. */
function hojeLocal(): string {
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

const DIAS: JourneyDay[] = [
  {
    date: '2026-11-26',
    events: [
      {
        id: 'ev-msg', at: '2026-11-26T14:00:00.000Z', category: 'message', kind: 'message_in',
        title: 'Primeiro contato pelo WhatsApp', summary: 'Olá, preciso de ajuda',
        actor: { id: 'contact', kind: 'contact', name: 'Cliente', avatarUrl: null },
        target: { type: 'message', id: 'msg-1' },
      },
      {
        id: 'ev-task', at: '2026-11-26T15:00:00.000Z', category: 'task', kind: 'task_created',
        title: 'Tarefa criada: Ligar', actor: { id: 'maria', kind: 'user', name: 'Maria Souza', avatarUrl: null },
        target: { type: 'task', id: 'task-1' },
      },
    ],
  },
];

type EstadoProps = Partial<JourneyTimelineState>;

function estado(sobrescritas: Partial<JourneyTimelineState> = {}): JourneyTimelineState {
  const atuais = entradaComMensagens();
  return {
    days: DIAS,
    counts: { message: 1, task: 1 },
    actorCounts: { contact: 1, maria: 1 },
    actorIds: ['contact', 'maria'],
    statsInput: atuais,
    previousStatsInput: ENTRADA_VAZIA,
    isLoading: false,
    isError: false,
    hasMore: false,
    loadMore: vi.fn(),
    ...sobrescritas,
  } as JourneyTimelineState;
}

describe('JourneyTab (montagem J12)', () => {
  it('mostra os dias e episódios que o hook entrega', () => {
    mockUseJourneyTimeline.mockReturnValue(estado());

    render(<JourneyTab contactId="contato-1" />);

    expect(mockUseJourneyTimeline).toHaveBeenCalledWith(
      'contato-1',
      expect.objectContaining({ period: { preset: '30d' }, category: 'all', users: [] }),
    );
    expect(screen.getByTestId('journey-day-2026-11-26')).toBeInTheDocument();
    expect(screen.getByText('Primeiro contato pelo WhatsApp')).toBeInTheDocument();
    expect(screen.getByText('Tarefa criada: Ligar')).toBeInTheDocument();
    // O hero é alimentado pelas estatísticas calculadas das linhas cruas do hook.
    expect(screen.getByTestId('journey-stats-hero')).toBeInTheDocument();
    expect(screen.getByTestId('journey-filters')).toBeInTheDocument();
  });

  it('troca de período e de tipo refletem no hook', () => {
    mockUseJourneyTimeline.mockReturnValue(estado());

    render(<JourneyTab contactId="contato-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Hoje' }));
    expect(mockUseJourneyTimeline).toHaveBeenLastCalledWith(
      'contato-1',
      expect.objectContaining({ period: expect.objectContaining({ preset: 'today' }) }),
    );

    fireEvent.pointerDown(screen.getByRole('combobox', { name: 'Tipo de evento' }), {
      button: 0, ctrlKey: false, pointerType: 'mouse',
    });
    fireEvent.click(screen.getByRole('option', { name: /Telefone/ }));
    expect(mockUseJourneyTimeline).toHaveBeenLastCalledWith(
      'contato-1',
      expect.objectContaining({ category: 'call' }),
    );
  });

  it('escolher uma pessoa filtra por ela no hook', () => {
    mockUseJourneyTimeline.mockReturnValue(estado());

    render(<JourneyTab contactId="contato-1" />);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Cliente' }));
    expect(mockUseJourneyTimeline).toHaveBeenLastCalledWith(
      'contato-1',
      expect.objectContaining({ users: ['contact'] }),
    );
  });

  it('clicar num episódio de mensagem abre a mensagem na conversa', () => {
    mockUseJourneyTimeline.mockReturnValue(estado());

    render(<JourneyTab contactId="contato-1" />);

    const evento = screen.getByText('Primeiro contato pelo WhatsApp').closest('[data-testid="journey-event"]') as HTMLElement;
    fireEvent.click(within(evento).getByTestId('journey-event-card'));

    expect(mockOpenMessage).toHaveBeenCalledWith('msg-1');
    expect(mockToast.info).not.toHaveBeenCalled();
  });

  it('episódio sem tela de destino avisa em vez de abrir nada', () => {
    mockUseJourneyTimeline.mockReturnValue(estado());

    render(<JourneyTab contactId="contato-1" />);

    const evento = screen.getByText('Tarefa criada: Ligar').closest('[data-testid="journey-event"]') as HTMLElement;
    fireEvent.click(within(evento).getByTestId('journey-event-card'));

    expect(mockOpenMessage).not.toHaveBeenCalled();
    expect(mockToast.info).toHaveBeenCalled();
  });

  it('erro do carregamento mostra o aviso no lugar da timeline', () => {
    mockUseJourneyTimeline.mockReturnValue(estado({ isError: true, days: [] }));

    render(<JourneyTab contactId="contato-1" />);

    expect(screen.getByTestId('journey-timeline-error')).toBeInTheDocument();
    expect(screen.queryByTestId('journey-timeline')).toBeNull();
  });

  it('com mais páginas, "Carregar mais" chama o loadMore do hook', () => {
    const loadMore = vi.fn();
    mockUseJourneyTimeline.mockReturnValue(estado({ hasMore: true, loadMore }));

    render(<JourneyTab contactId="contato-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('sem mais páginas não oferece "Carregar mais"', () => {
    mockUseJourneyTimeline.mockReturnValue(estado({ hasMore: false }));

    render(<JourneyTab contactId="contato-1" />);

    expect(screen.queryByRole('button', { name: 'Carregar mais' })).toBeNull();
  });
});