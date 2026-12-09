import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createTestQueryClient } from '@/test/mocks/queryClient';

/**
 * X157 — aba "Agendamentos" da Tela 13 (Campanha Pausada).
 *
 * Defeito que este teste trava: a campanha pausada só mostrava as abas da tela 12,
 * então quem ia retomar não tinha onde conferir a janela de envio nem se a retomada
 * acontece sozinha. A aba lê a linha da campanha e a pré-checagem do servidor.
 *
 * Casos cobertos:
 *  1. envio único aparece como "Envio único" e sem card de recorrência;
 *  2. recorrência semanal mostra a frequência, os dias e a próxima ocorrência do banco;
 *  3. janela fechada mostra "Fechada agora · abre às 08:00" e a retomada automática;
 *  4. sem pré-checagem (`precheck` nulo) a aba não inventa janela nem retomada;
 *  5. próxima ocorrência ausente explica que o servidor cria a seguinte.
 */
const nextOccurrence = vi.fn();

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: () => ({
    select: () => ({
      eq: () => ({ maybeSingle: () => nextOccurrence() }),
    }),
  }),
}));

import { TalkXScheduleTab } from '../tracking/TalkXScheduleTab';
import type { TalkXServerResumePrecheck } from '@/hooks/integrations/useTalkXServerResumePrecheck';

const CAMPAIGN = {
  scheduled_at: null,
  send_window_start: '08:00:00',
  send_window_end: '18:00:00',
  send_weekdays: [1, 2, 3, 4, 5],
  schedule_timezone: 'America/Sao_Paulo',
  business_hours_only: false,
  recurrence_frequency: null,
  recurrence_weekdays: null,
  recurrence_end_at: null,
  recurrence_next_campaign_id: null,
};

function precheck(patch: Partial<TalkXServerResumePrecheck> = {}): TalkXServerResumePrecheck {
  return {
    canResume: false,
    blockers: ['outside_send_window'],
    connectionStatus: 'connected',
    windowOpen: false,
    suppressedPendingRecipients: 0,
    ...patch,
  };
}

function renderTab(campaign = CAMPAIGN, pre: TalkXServerResumePrecheck | null = precheck()) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <TalkXScheduleTab campaign={campaign} precheck={pre} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  nextOccurrence.mockReset();
  nextOccurrence.mockResolvedValue({ data: null, error: null });
});

describe('aba Agendamentos da Tela 13 (X157)', () => {
  it('envio único não mostra card de recorrência', async () => {
    renderTab();

    expect(screen.getByText('Agendamentos da Campanha')).toBeTruthy();
    expect(screen.getByText('Envio único')).toBeTruthy();
    expect(screen.getByText('08:00 - 18:00')).toBeTruthy();
    expect(screen.getByText('Dias úteis (seg a sex)')).toBeTruthy();
    expect(screen.queryByText('Recorrência')).toBeNull();
    await waitFor(() => expect(nextOccurrence).not.toHaveBeenCalled());
  });

  it('janela fechada mostra o horário de abertura e a retomada automática', () => {
    renderTab();

    expect(screen.getByText('Fechada agora · abre às 08:00')).toBeTruthy();
    expect(screen.getByText('Sim — quando a janela abrir (08:00)')).toBeTruthy();
  });

  it('sem pré-checagem a aba não inventa janela nem retomada', () => {
    renderTab(CAMPAIGN, null);

    expect(screen.queryByText('Janela agora')).toBeNull();
    expect(screen.queryByText('Retomada automática')).toBeNull();
    expect(screen.getByText('America/Sao_Paulo')).toBeTruthy();
  });

  it('recorrência semanal mostra a próxima ocorrência vinda do banco', async () => {
    nextOccurrence.mockResolvedValue({
      data: { id: 'cmp_next', name: 'Campanha de janeiro', scheduled_at: '2027-01-05T12:00:00Z' },
      error: null,
    });

    renderTab(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { ...CAMPAIGN, recurrence_frequency: 'weekly' as const, recurrence_weekdays: [1, 3], recurrence_next_campaign_id: 'cmp_next' } as any,
      precheck({ windowOpen: true }),
    );

    expect(screen.getByText('Recorrência')).toBeTruthy();
    expect(screen.getAllByText('Recorrente · Semanal (Seg, Qua)').length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText('Campanha de janeiro')).toBeTruthy());
  });

  it('sem próxima ocorrência criada, a aba explica quem cria a seguinte', async () => {
    renderTab(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { ...CAMPAIGN, recurrence_frequency: 'daily' as const, recurrence_next_campaign_id: 'cmp_next' } as any,
      precheck({ windowOpen: true }),
    );

    await waitFor(() =>
      expect(
        screen.getByText(/Nenhuma próxima ocorrência criada ainda/),
      ).toBeTruthy(),
    );
  });
});
