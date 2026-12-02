import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AISuggestions } from '../AISuggestions';

/**
 * IA-079 — resposta 200 sem sugestões (vazia ou fora do formato) é ERRO: o
 * operador vê o toast destrutivo, não um painel vazio como se fosse resultado.
 */
const { invokeMock, toastMock } = vi.hoisted(() => ({ invokeMock: vi.fn(), toastMock: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: invokeMock } } }));
vi.mock('@/hooks/ui/use-toast', () => ({ useToast: () => ({ toast: toastMock }) }));
vi.mock('@/lib/logger', () => ({
  getLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }),
  log: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

type AnyProps = Record<string, unknown> & { children?: ReactNode };
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  const passthrough =
    (tag: 'div' | 'button') =>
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

const messages = [{ id: 'm1', content: 'Oi', sender: 'contact' as const, timestamp: new Date() }];

describe('AISuggestions — resposta sem sugestões vira erro (IA-079)', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['sem campo suggestions', {}],
    ['lista vazia', { suggestions: [] }],
    ['fora do formato', { suggestions: 'texto' }],
  ])('%s → toast destrutivo', async (_caso, data) => {
    invokeMock.mockResolvedValue({ data, error: null });
    render(<AISuggestions messages={messages} contactName="Ana" contactId="ct1" onSelectSuggestion={vi.fn()} />);

    fireEvent.click(screen.getByTitle('Sugestões de IA'));

    await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
    expect(toastMock.mock.calls[0][0]).toMatchObject({
      title: 'Erro ao gerar sugestões',
      description: 'A IA não devolveu sugestões. Tente novamente.',
      variant: 'destructive',
    });
  });
});
