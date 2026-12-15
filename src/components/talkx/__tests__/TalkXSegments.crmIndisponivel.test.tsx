import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

/**
 * X048 — estado "CRM 360 indisponível" na tela Segmentos.
 *
 * A tela pede o sinal do CRM (`useTalkXServiceStatus({ crm: true })`). Só a
 * resposta `false` (a edge testou e o CRM não respondeu) mostra o aviso; `null`
 * (checando ou a própria chamada falhou) e `true` não acusam nada. O aviso não
 * bloqueia a biblioteca e abre o painel de status com o CRM marcado.
 */

const h = vi.hoisted(() => ({
  crm: null as boolean | null,
  serviceStatusArgs: [] as unknown[],
}));

vi.mock('@/hooks/integrations/useTalkXServiceStatus', () => ({
  useTalkXServiceStatus: (opts?: unknown) => {
    h.serviceStatusArgs.push(opts);
    return { whatsapp: { connected: true }, crm: { available: h.crm } };
  },
}));

vi.mock('@/hooks/integrations/useTalkXSegments', async (orig) => {
  const actual = await orig<typeof import('@/hooks/integrations/useTalkXSegments')>();
  return {
    ...actual,
    useTalkXSegments: () => ({
      segments: [],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
      createSegment: { mutate: vi.fn() },
      updateSegment: { mutate: vi.fn() },
      deleteSegment: { mutate: vi.fn() },
      refreshEstimates: { mutate: vi.fn() },
    }),
  };
});

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'user-1', full_name: 'QA' }, user: { id: 'user-1' }, session: null, loading: false }),
}));

import { TalkXSegments } from '../TalkXSegments';

describe('TalkXSegments — CRM 360 indisponível (X048)', () => {
  beforeEach(() => {
    h.serviceStatusArgs.length = 0;
  });

  it('pede o sinal do CRM ao hook de status', () => {
    h.crm = true;
    render(<TalkXSegments onUseCampaign={vi.fn()} />);
    expect(h.serviceStatusArgs[0]).toEqual({ crm: true });
  });

  it('CRM respondeu (true): sem aviso', () => {
    h.crm = true;
    render(<TalkXSegments onUseCampaign={vi.fn()} />);
    expect(screen.queryByText('CRM 360 indisponível')).toBeNull();
  });

  it('sem sinal confiável (null): sem aviso — não inventa problema', () => {
    h.crm = null;
    render(<TalkXSegments onUseCampaign={vi.fn()} />);
    expect(screen.queryByText('CRM 360 indisponível')).toBeNull();
  });

  it('CRM não respondeu (false): aviso acima da biblioteca, que continua na tela', () => {
    h.crm = false;
    render(<TalkXSegments onUseCampaign={vi.fn()} />);
    expect(screen.getByText('CRM 360 indisponível')).toBeTruthy();
    expect(screen.getByText(/Segmentos de origem CRM 360° podem estar desatualizados/)).toBeTruthy();
    // aviso, não bloqueio: o vazio real da biblioteca continua aparecendo
    expect(screen.getByText('Nenhum segmento salvo')).toBeTruthy();
  });

  it('"Ver status dos serviços" abre o painel com o CRM indisponível', () => {
    h.crm = false;
    render(<TalkXSegments onUseCampaign={vi.fn()} />);
    expect(screen.queryByText('Status dos serviços')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Ver status dos serviços/i }));

    expect(screen.getByText('Status dos serviços')).toBeTruthy();
    expect(screen.getByText('Conexão com o CRM 360')).toBeTruthy();
    expect(screen.getByText('Indisponível')).toBeTruthy();
  });
});
