import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { TelefoniaView } from '../TelefoniaView';

/**
 * T77 — Telefonia responsiva.
 *  - >= 1280px: layout de hoje (detalhe na coluna lateral, sem Sheet).
 *  - < 1280px: não há coluna lateral; o detalhe abre num Sheet e fechar (botão,
 *    Esc) limpa o `?call` da URL. O slot empilhado fica com o discador.
 *  - < 640px: o histórico vira lista de CallRowMobile em vez da tabela.
 *
 * O viewport é simulado no `matchMedia` (o hook lê a media query, não innerWidth).
 */

const { linha } = vi.hoisted(() => ({
  linha: {
    id: 'call-1',
    channel: 'voip',
    direction: 'outbound',
    status: 'ended',
    started_at: '2026-10-01T10:00:00.000Z',
    answered_at: '2026-10-01T10:00:05.000Z',
    ended_at: '2026-10-01T10:01:05.000Z',
    end_reason: null,
    peer_number: '+5511977776666',
    peer_name: 'Ana Paula',
    contact_name: null,
    contact_id: null,
    contact_phone: null,
    agent_id: null,
    agent_notes: null,
    notes: null,
    recording_status: 'none',
    total_count: 1,
  },
}));

vi.mock('@/hooks/calls/useMyCalls', () => ({
  useMyCalls: ({ page }: { page: number }) => ({
    rows: [linha],
    total: 1,
    pages: 1,
    page,
    paginaForaDoIntervalo: false,
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'u1', name: 'Agente' }, user: { id: 'u1' } }),
}));
vi.mock('@/providers/CallSessionProvider', () => ({
  useCallSession: () => ({
    sipReason: null, currentNumber: '', status: 'idle',
    dispatch: vi.fn(), dial: vi.fn(), hangup: vi.fn(), openDialer: vi.fn(),
  }),
}));
vi.mock('@/hooks/communication/useCalls', () => ({
  useCalls: () => ({ addCallNotes: vi.fn().mockResolvedValue(undefined), calls: [], startCall: vi.fn() }),
}));
vi.mock('@/hooks/communication/useMediaElementVolume', () => ({ useMediaElementVolume: () => undefined }));
vi.mock('@/lib/calls/tabLeaderStore', () => ({ claimLeadership: vi.fn(), isLeader: () => true }));
vi.mock('@/hooks/calls/useCallsKpi', () => ({
  useCallsKpi: () => ({
    data: { total: 1, answered: 1, missed_inbound: 0, inbound: 0, outbound: 1, avg_talk_seconds: 60 },
    isLoading: false,
    isError: false,
    refetch: () => {},
  }),
}));
vi.mock('@/hooks/calls/useCallChannels', () => ({
  useCallChannels: () => ({
    voip: { channel: 'voip', canDial: true, canReceive: true, canRecord: false, canReject: true, reason: null },
    whatsapp: { channel: 'whatsapp', canDial: false, canReceive: true, canRecord: false, canReject: false, reason: null },
    linhaWhatsApp: null, rotuloLinhaWhatsApp: '',
  }),
}));
vi.mock('@/components/layout/PageHeader', () => ({
  PageHeader: ({ title }: { title?: string }) => <div data-testid="page-header">{title}</div>,
}));

const matchMediaOriginal = window.matchMedia;

/** Responde às media queries como um viewport de `largura` px. */
function simularViewport(largura: number) {
  window.matchMedia = ((query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    const casaMin = largura >= min;
    return {
      matches: query.trim().startsWith('not all and') ? !casaMin : casaMin,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    };
  }) as typeof window.matchMedia;
}

function Url() {
  const { search } = useLocation();
  return <output data-testid="url">{search}</output>;
}

function renderNaRota(rota = '/telefonia') {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[rota]}>
        <TelefoniaView />
        <Url />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  window.matchMedia = matchMediaOriginal;
});

describe('TelefoniaView — responsivo (T77)', () => {
  it('a partir de 1280px o detalhe continua na coluna lateral, sem Sheet', async () => {
    simularViewport(1280);
    renderNaRota();

    expect(screen.getByTestId('tel-history-table')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('tel-row'));

    const lateral = screen.getByTestId('tel-side-panel');
    expect(await within(lateral).findByTestId('tel-selected-panel')).toHaveTextContent('+5511977776666');
    expect(screen.queryByTestId('tel-detail-sheet')).toBeNull();
  });

  it('abaixo de 1280px o detalhe abre no Sheet e o slot lateral fica com o discador', async () => {
    simularViewport(1024);
    renderNaRota();

    expect(screen.queryByTestId('tel-detail-sheet')).toBeNull();
    fireEvent.click(screen.getByTestId('tel-row'));

    const sheet = await screen.findByTestId('tel-detail-sheet');
    expect(sheet).toHaveAttribute('role', 'dialog');
    expect(sheet).toHaveAccessibleName('Detalhe da ligação');
    expect(within(sheet).getByTestId('tel-selected-panel')).toHaveTextContent('+5511977776666');
    expect(within(screen.getByTestId('tel-side-panel')).queryByTestId('tel-selected-panel')).toBeNull();
    expect(screen.getByTestId('url')).toHaveTextContent('call=call-1');
  });

  it('"Fechar detalhe" no Sheet fecha e limpa o ?call da URL', async () => {
    simularViewport(1024);
    renderNaRota('/telefonia?call=call-1');

    const sheet = await screen.findByTestId('tel-detail-sheet');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Fechar detalhe' }));

    await waitFor(() => expect(screen.queryByTestId('tel-detail-sheet')).toBeNull());
    expect(screen.getByTestId('url')).not.toHaveTextContent('call=');
  });

  it('Esc fecha o Sheet pelo onOpenChange e limpa o ?call da URL', async () => {
    simularViewport(1024);
    renderNaRota('/telefonia?call=call-1');

    const sheet = await screen.findByTestId('tel-detail-sheet');
    fireEvent.keyDown(sheet, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByTestId('tel-detail-sheet')).toBeNull());
    expect(screen.getByTestId('url')).not.toHaveTextContent('call=');
  });

  it('abaixo de 640px o histórico vira lista de CallRowMobile e a seleção abre o Sheet', async () => {
    simularViewport(390);
    renderNaRota();

    expect(screen.queryByTestId('tel-history-table')).toBeNull();
    const lista = screen.getByTestId('tel-history-list');
    expect(within(lista).getAllByTestId('tel-row-mobile')).toHaveLength(1);

    fireEvent.click(within(lista).getByTestId('tel-row-mobile-select'));

    const sheet = await screen.findByTestId('tel-detail-sheet');
    expect(within(sheet).getByTestId('tel-selected-panel')).toHaveTextContent('+5511977776666');
  });
});
