import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { TalkXCampaignReport } from '../TalkXCampaignReport';

/**
 * A edge `talkx-report` monta e envia o relatório consolidado da campanha por e-mail.
 * Ela responde em produção desde E81, mas nenhuma tela a disparava — era órfã do grupo E
 * no `ESTADO.md`, função pronta e paga sem botão. Este teste fixa a entrada na UI.
 */

const { enviar, estado } = vi.hoisted(() => ({
  enviar: vi.fn(),
  // `kpis` liga/desliga o retorno da RPC: CSV e PDF saem do portão `kpis`, o
  // e-mail não (a edge `talkx-report` monta com as contagens dela).
  estado: { isSending: false, kpis: true as boolean },
}));

vi.mock('@/hooks/integrations/useTalkXReportEmail', () => ({
  useTalkXReportEmail: () => ({ enviar, isSending: estado.isSending }),
}));

vi.mock('@/hooks/system/useUserRole', () => ({
  // O relatorio passou a ler o papel para decidir o card "Tempo ate a resposta"
  // (`useUserRole` chama `useAuth`, que exige AuthProvider). Estes casos nao sao
  // sobre papel: fixam o papel sem permissao, que e o estado em que o card nao
  // entra, e assim nada aqui muda de comportamento.
  useUserRole: () => ({ isAdmin: false, isSupervisor: false }),
}));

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
                        total_recipients: 100, sent_count: 100, delivered_count: 90, read_count: 50,
                        failed_count: 0, outcome_unknown_count: 0, delivery_rate_pct: 90, duration_secs: 300,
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
  name: 'Campanha do Relatório',
  message_template: 'Olá',
  variables_config: [],
  typing_delay_min: 1,
  typing_delay_max: 2,
  send_interval_min: 3,
  send_interval_max: 5,
  status: 'completed',
  total_recipients: 100,
  schedule_timezone: 'America/Sao_Paulo',
  sent_count: 100,
  failed_count: 0,
  delivered_count: 90,
  replied_count: 10,
  whatsapp_connection_id: null,
  created_by: null,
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

beforeEach(() => {
  vi.clearAllMocks();
  estado.isSending = false;
  estado.kpis = true;
  enviar.mockResolvedValue(true);
});

describe('TalkXCampaignReport — enviar relatório por e-mail', () => {
  it('oferece o botão ao lado de CSV e PDF', async () => {
    renderReport();
    expect(await screen.findByRole('button', { name: /enviar por e-mail/i })).toBeInTheDocument();
    // `findBy` porque o e-mail aparece antes da RPC dos KPIs responder: o
    // `getBy` síncrono rodaria enquanto CSV e PDF ainda não existem.
    expect(await screen.findByRole('button', { name: 'CSV' })).toBeInTheDocument();
  });

  // Caso trazido de copilot/resgate-unificado-261218
  // (`TalkXCampaignReport.email.test.tsx`, duplicata removida): o relatório sem
  // KPI apurado perde CSV e PDF, mas o envio por e-mail continua de pé.
  it('relatório ainda sem KPI continua oferecendo o envio', async () => {
    estado.kpis = false;
    renderReport();
    expect(await screen.findByText('Relatório da Campanha')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /enviar por e-mail/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'CSV' })).toBeNull();
  });

  it('dispara a edge com o id da campanha aberta', async () => {
    renderReport();
    fireEvent.click(await screen.findByRole('button', { name: /enviar por e-mail/i }));
    await waitFor(() => expect(enviar).toHaveBeenCalledWith('camp-email-1'));
  });

  it('enquanto envia, o botão fica desabilitado para não mandar dois e-mails', async () => {
    estado.isSending = true;
    renderReport();
    const botao = await screen.findByRole('button', { name: /enviando/i });
    expect(botao).toBeDisabled();
    fireEvent.click(botao);
    expect(enviar).not.toHaveBeenCalled();
  });
});
