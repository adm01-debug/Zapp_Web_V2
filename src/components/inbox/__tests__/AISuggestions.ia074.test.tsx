import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AISuggestions } from '../AISuggestions';

const invokeMock = vi.hoisted(() => vi.fn());
const toastFn = vi.hoisted(() => vi.fn());

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: invokeMock } },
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

const messages = [{ id: 'm1', content: 'Vocês têm em estoque?', sender: 'contact' as const, timestamp: new Date() }];

const TRES = [
  { type: 'direct' as const, text: 'Ana, tenho em estoque e entrego amanhã.', emoji: '✓', source: null },
  { type: 'empathetic' as const, text: 'Ana, entendo a pressa.', emoji: '💬', source: null },
  { type: 'followup' as const, text: 'Ana, quer que eu confirme o prazo?', emoji: '❓', source: null },
];

async function gerar(data: unknown) {
  const { container } = render(
    <AISuggestions messages={messages} contactName="Ana" contactId="contact-A" onSelectSuggestion={vi.fn()} />,
  );
  invokeMock.mockResolvedValue({ data, error: null });
  fireEvent.click(screen.getByTitle('Sugestões de IA'));
  await act(async () => { await Promise.resolve(); });
  return container;
}

describe('AISuggestions — promessa não confirmada é avisada antes do envio (IA-074)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('avisa a sugestão com promessa de estoque e de entrega', async () => {
    await gerar({
      suggestions: TRES,
      promises: [
        { tipo: 'direct', trecho: TRES[0].text, promessas: [], unverified: ['estoque', 'entrega'] },
        { tipo: 'empathetic', trecho: TRES[1].text, promessas: [], unverified: [] },
        { tipo: 'followup', trecho: TRES[2].text, promessas: [], unverified: [] },
      ],
    });

    expect(await screen.findByText(/tenho em estoque e entrego amanhã/)).toBeInTheDocument();
    const avisos = screen.getAllByTestId('ia074-aviso-promessa');
    expect(avisos).toHaveLength(1);
    expect(avisos[0].textContent).toMatch(/estoque/i);
    expect(avisos[0].textContent).toMatch(/entrega/i);
  });

  it('não avisa quando toda promessa foi confirmada', async () => {
    await gerar({
      suggestions: TRES,
      promises: TRES.map((s) => ({ tipo: s.type, trecho: s.text, promessas: [], unverified: [] })),
    });

    expect(await screen.findByText(/tenho em estoque e entrego amanhã/)).toBeInTheDocument();
    expect(screen.queryByTestId('ia074-aviso-promessa')).not.toBeInTheDocument();
  });

  it('resposta do servidor sem o campo `promises` não vira "confirmado"', async () => {
    await gerar({ suggestions: TRES });

    expect(await screen.findByText(/tenho em estoque e entrego amanhã/)).toBeInTheDocument();
    expect(screen.queryByTestId('ia074-aviso-promessa')).not.toBeInTheDocument();
  });

  it('mostra o dado do catálogo do produto citado junto do aviso, só do que foi prometido', async () => {
    const garrafa = { sku: '18737F', name: 'Garrafa', stock: 1200, out_of_stock: false, lead_time_days: 5, price: 12.5 };
    await gerar({
      suggestions: TRES,
      promises: [
        { tipo: 'direct', trecho: TRES[0].text, promessas: [], unverified: ['estoque', 'entrega'] },
        { tipo: 'empathetic', trecho: TRES[1].text, promessas: [], unverified: [] },
        { tipo: 'followup', trecho: TRES[2].text, promessas: [], unverified: ['desconto'] },
      ],
      catalog: [garrafa, { ...garrafa, sku: '03377', name: 'Caneta', stock: 0, out_of_stock: true, lead_time_days: null, price: null }],
    });

    const textos = (await screen.findAllByTestId('ia074-dado-catalogo')).map((n) => n.textContent?.replace(/\u00a0/g, ' '));
    expect(textos).toEqual([
      'No catálogo: 18737F Garrafa: 1.200 em estoque · produção em 5 dias, sem o frete',
      'No catálogo: 03377 Caneta: sem estoque · prazo de produção não informado',
      'No catálogo: 18737F Garrafa: preço de tabela R$ 12,50',
      'No catálogo: 03377 Caneta: preço não informado',
    ]);
    expect(screen.getAllByTestId('ia074-aviso-promessa')).toHaveLength(2);
  });
});
