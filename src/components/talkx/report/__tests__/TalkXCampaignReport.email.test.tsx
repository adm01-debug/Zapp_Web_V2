import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { TalkXCampaignReport } from '../TalkXCampaignReport';

/**
 * E81 — o botão "E-mail" do relatório. A edge `talkx-report` não tinha chamador
 * nenhum no front; estes casos provam a fiação: clicar manda o id DESTA campanha,
 * o sucesso mostra para quem foi, e o erro mostra a frase da edge (não o texto
 * cru do supabase-js). Sem KPI na tela os botões de exportação não aparecem, então
 * o caso vazio também é coberto.
 */

const { sendReport, estado, toastSuccess, toastError } = vi.hoisted(() => ({
  sendReport: vi.fn(),
  estado: { sending: false, kpis: true as boolean },
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/hooks/integrations/useTalkXReportEmail', () => ({
  useTalkXReportEmail: () => ({ sendReport, sending: estado.sending }),
}));

vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError } }));

vi.mock('@/hooks/system/useDownloadPermission', () => ({
  useDownloadPermission: () => ({ canDownload: false, isLoading: false }),
}));

vi.mock('@/lib/supabaseHelpers', () => {
  const fromTable = () => {
    const builder: Record<string, unknown> = {
      select: () => builder, eq: () => builder, not: () => builder, order: () => builder,
      limit: () => builder,
      then: (resolve: (value: unknown) => void) => resolve({ data: [], error: null }),
    };
    return builder;
  };
  const realtimeChannel = () => {
    const channel = { on: () => channel, subscribe: () => channel };
    return channel;
  };
  return {
    fromTable,
    supabase: {
      from: fromTable,
      rpc: (name: string) =>
        Promise.resolve({
          data:
            name === 'talkx_campaign_queue_by_segment'
              ? { by_segment: [] }
              : {
                  kpis: estado.kpis
                    ? {
                        total_recipients: 10, sent_count: 10, delivered_count: 9, read_count: 5,
                        failed_count: 0, outcome_unknown_count: 0, delivery_rate_pct: 90, duration_secs: 60,
                      }
                    : null,
                },
          error: null,
        }),
      channel: realtimeChannel,
      removeChannel: vi.fn(),
    },
    invokeEdge: vi.fn().mockResolvedValue({ data: null, error: null }),
  };
});

vi.mock('../TalkXReportPerformance', () => ({
  TalkXReportPerformance: () => React.createElement('div', { 'data-testid': 'performance' }),
}));
vi.mock('../TalkXReportHeatmap', () => ({
  TalkXReportHeatmap: () => React.createElement('div', { 'data-testid': 'heatmap' }),
}));
vi.mock('../TalkXReportFunnel', () => ({
  TalkXReportFunnel: () => React.createElement('div', { 'data-testid': 'funnel' }),
}));

const campaign: TalkXCampaign = {
  id: 'camp-email-1',
  name: 'Campanha com relatório',
  message_template: 'Olá',
  variables_config: [],
  typing_delay_min: 1,
  typing_delay_max: 2,
  send_interval_min: 3,
  send_interval_max: 5,
  status: 'completed',
  total_recipients: 10,
  schedule_timezone: 'America/Sao_Paulo',
  sent_count: 10,
  failed_count: 0,
  delivered_count: 9,
  replied_count: 2,
  whatsapp_connection_id: null,
  created_by: 'perfil-1',
  started_at: '2026-10-05T10:00:00Z',
  completed_at: '2026-10-05T10:05:00Z',
  created_at: '2026-10-05T09:00:00Z',
  updated_at: '2026-10-05T10:05:00Z',
  media_url: null,
  media_type: null,
  scheduled_at: null,
};

function renderReport() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TalkXCampaignReport campaign={campaign} onBack={vi.fn()} />
    </QueryClientProvider>,
  );
}

describe('TalkXCampaignReport — enviar relatório por e-mail (E81)', () => {
  beforeEach(() => {
    sendReport.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
    estado.sending = false;
    estado.kpis = true;
  });

  it('clicar em E-mail manda o id desta campanha para a edge', async () => {
    sendReport.mockResolvedValue({ ok: true, to: 'dono@exemplo.com' });
    renderReport();
    fireEvent.click(await screen.findByRole('button', { name: /E-mail/ }));
    await waitFor(() => expect(sendReport).toHaveBeenCalledWith('camp-email-1'));
  });

  it('sucesso diz para qual e-mail foi', async () => {
    sendReport.mockResolvedValue({ ok: true, to: 'dono@exemplo.com' });
    renderReport();
    fireEvent.click(await screen.findByRole('button', { name: /E-mail/ }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Relatório enviado para dono@exemplo.com'));
    expect(toastError).not.toHaveBeenCalled();
  });

  it('erro mostra a frase da edge, não o texto cru do supabase-js', async () => {
    sendReport.mockResolvedValue({ ok: false, message: 'Só quem criou a campanha pode receber o relatório por e-mail.' });
    renderReport();
    fireEvent.click(await screen.findByRole('button', { name: /E-mail/ }));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith('Só quem criou a campanha pode receber o relatório por e-mail.'),
    );
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('enquanto envia o botão fica desabilitado e avisa', async () => {
    estado.sending = true;
    renderReport();
    const botao = await screen.findByRole('button', { name: /Enviando/ });
    expect(botao).toBeDisabled();
    fireEvent.click(botao);
    expect(sendReport).not.toHaveBeenCalled();
  });

  it('sem KPI (relatório vazio) não oferece o envio', async () => {
    estado.kpis = false;
    renderReport();
    expect(await screen.findByText('Relatório da Campanha')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /E-mail/ })).not.toBeInTheDocument();
  });
});
