import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { AISuggestions } from '../AISuggestions';

/**
 * IA-060 — todo desfecho da sugestão de resposta vira um evento em
 * `ai_suggestion_outcomes`: gerada (com a contagem), aceita (com índice e tipo)
 * ou descartada (com o motivo). Sem isso não há taxa de aceitação.
 */
const insertMock = vi.hoisted(() => vi.fn());
const fromMock = vi.hoisted(() => vi.fn());
const invokeMock = vi.hoisted(() => vi.fn());
const toastFn = vi.hoisted(() => vi.fn());

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: invokeMock },
    from: (...args: unknown[]) => fromMock(...args),
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({ useToast: () => ({ toast: toastFn }) }));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
  getLogger: () => ({ error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() }),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

type AnyProps = Record<string, unknown> & { children?: ReactNode };

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  const passthrough = (tag: 'div' | 'button') =>
    ({ children, ...props }: AnyProps) => {
      const Tag = tag;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <Tag {...(props as any)}>{children}</Tag>;
    };
  return {
    ...actual,
    motion: { div: passthrough('div'), button: passthrough('button') },
    AnimatePresence: ({ children }: { children?: ReactNode }) => <>{children}</>,
  };
});

const messages = [{ id: 'm1', content: 'Oi, tenho interesse', sender: 'contact' as const, timestamp: new Date() }];

const DUAS = [
  { type: 'direct' as const, text: 'Posso te mandar o catálogo hoje.', emoji: '✓', source: null },
  { type: 'followup' as const, text: 'Quer que eu separe as opções?', emoji: '❓', source: null },
];

const CONTATO = '11111111-2222-4333-8444-555555555555';

/** Eventos enviados: uma linha por `insert` em `ai_suggestion_outcomes`. */
function enviados() {
  return insertMock.mock.calls.map((c) => c[0] as Record<string, unknown>);
}

function eventos(nome: string) {
  return enviados().filter((e) => e.event === nome);
}

async function abrir(data: unknown = { suggestions: DUAS }) {
  invokeMock.mockResolvedValue({ data, error: null });
  const utils = render(
    <AISuggestions messages={messages} contactName="Ana" contactId={CONTATO} onSelectSuggestion={vi.fn()} />,
  );
  fireEvent.click(screen.getByTitle('Sugestões de IA'));
  await act(async () => { await Promise.resolve(); });
  return utils;
}

beforeEach(() => {
  vi.clearAllMocks();
  fromMock.mockReturnValue({ insert: insertMock });
  insertMock.mockReturnValue(Promise.resolve({ error: null }));
});

describe('AISuggestions — utilidade da IA (IA-060)', () => {
  it('registra a geração com requestId, contagem e contato, sem nenhum texto', async () => {
    await abrir();

    await waitFor(() => expect(eventos('generated')).toHaveLength(1));
    const [gerado] = eventos('generated');
    expect(fromMock).toHaveBeenCalledWith('ai_suggestion_outcomes');
    expect(typeof gerado.request_id).toBe('string');
    expect((gerado.request_id as string).length).toBeGreaterThan(0);
    expect(gerado.suggestion_count).toBe(2);
    expect(gerado.contact_id).toBe(CONTATO);
    expect(gerado.capability).toBe('resposta_rapida');
    // Nenhum campo pode carregar texto de sugestão ou de conversa.
    expect(JSON.stringify(gerado)).not.toContain('catálogo');
    expect(JSON.stringify(gerado)).not.toContain('tenho interesse');
  });

  it('usar a sugestão registra o aceite com índice, tipo e latência — e nada mais', async () => {
    const onSelect = vi.fn();
    invokeMock.mockResolvedValue({ data: { suggestions: DUAS }, error: null });
    render(<AISuggestions messages={messages} contactName="Ana" contactId={CONTATO} onSelectSuggestion={onSelect} />);
    fireEvent.click(screen.getByTitle('Sugestões de IA'));
    await act(async () => { await Promise.resolve(); });

    fireEvent.click(screen.getByText(/Quer que eu separe as opções/));

    await waitFor(() => expect(eventos('accepted')).toHaveLength(1));
    const [aceito] = eventos('accepted');
    expect(aceito.suggestion_index).toBe(1);
    expect(aceito.suggestion_type).toBe('followup');
    expect(typeof aceito.latency_ms).toBe('number');
    expect(aceito.discard_reason).toBeUndefined();
    expect(onSelect).toHaveBeenCalledWith('Quer que eu separe as opções?');
    expect(enviados()).toHaveLength(2); // gerada + aceita, sem descarte
  });

  it('fechar com sugestões na tela é descarte "fechou", e só uma vez', async () => {
    await abrir();

    fireEvent.click(screen.getByLabelText('Fechar sugestões'));

    await waitFor(() => expect(eventos('discarded')).toHaveLength(1));
    expect(eventos('discarded')[0].discard_reason).toBe('fechou');
    expect(eventos('accepted')).toHaveLength(0);
  });

  it('pedir outra geração com sugestões na tela é descarte "regerou"', async () => {
    await abrir();

    fireEvent.click(screen.getByRole('button', { name: 'Mais formal' }));

    await waitFor(() => expect(eventos('generated')).toHaveLength(2));
    const descartes = eventos('discarded');
    expect(descartes).toHaveLength(1);
    expect(descartes[0].discard_reason).toBe('regerou');
  });

  it('trocar de conversa descarta a sugestão do contato anterior', async () => {
    const { rerender } = await abrir();
    await waitFor(() => expect(eventos('generated')).toHaveLength(1));

    rerender(
      <AISuggestions
        messages={messages}
        contactName="Bruno"
        contactId="99999999-2222-4333-8444-555555555555"
        onSelectSuggestion={vi.fn()}
      />,
    );

    await waitFor(() => expect(eventos('discarded')).toHaveLength(1));
    expect(eventos('discarded')[0].discard_reason).toBe('trocou_contato');
    expect(eventos('discarded')[0].contact_id).toBe(CONTATO);
  });

  it('sair da tela com sugestões abertas descarta como "desmontou"', async () => {
    const { unmount } = await abrir();
    await waitFor(() => expect(eventos('generated')).toHaveLength(1));

    unmount();

    await waitFor(() => expect(eventos('discarded')).toHaveLength(1));
    expect(eventos('discarded')[0].discard_reason).toBe('desmontou');
  });

  it('falha ao registrar não quebra a tela: as sugestões continuam aparecendo', async () => {
    insertMock.mockRejectedValue(new Error('RLS recusou'));
    await abrir();

    expect(await screen.findByText(/Posso te mandar o catálogo hoje/)).toBeTruthy();
    expect(toastFn).not.toHaveBeenCalled();
  });

  it('cliente sem a tabela (mocks antigos) não impede gerar', async () => {
    fromMock.mockImplementation(() => { throw new Error('sem from'); });
    await abrir();

    expect(await screen.findByText(/Posso te mandar o catálogo hoje/)).toBeTruthy();
  });
});