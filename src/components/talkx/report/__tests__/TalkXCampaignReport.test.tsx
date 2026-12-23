import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { talkxReportSeriesFromRows, talkxReportHeatmapFromTimestamps } from '../talkxReportData';
import { TalkXCampaignReport } from '../TalkXCampaignReport';

const { state } = vi.hoisted(() => ({
  state: {
    recipients: [] as unknown[],
    report: null as unknown,
    segments: [] as unknown[],
    heatmap: null as unknown,
    heatmapError: null as unknown,
    replyStats: null as unknown,
    replyStatsError: null as unknown,
  },
}));

// O card "Tempo até a resposta" depende do papel: a RPC exige admin/supervisor.
const { roleState } = vi.hoisted(() => ({ roleState: { isAdmin: true, isSupervisor: false } }));
vi.mock('@/hooks/system/useUserRole', () => ({ useUserRole: () => roleState }));
const { pdfBuilder, toastError } = vi.hoisted(() => ({
  pdfBuilder: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/lib/talkxReportPdf', () => ({ buildTalkXCampaignPdfBlob: pdfBuilder }));
vi.mock('sonner', () => ({ toast: { error: toastError, success: vi.fn() } }));

vi.mock('@/hooks/system/useDownloadPermission', () => ({
  useDownloadPermission: () => ({ canDownload: false, isLoading: false }),
}));

vi.mock('@/lib/supabaseHelpers', () => {
  const fromTable = () => {
    let selected = '';
    const builder: Record<string, unknown> = {
      select: (cols: string) => { selected = cols; return builder; },
      eq: () => builder, not: () => builder, order: () => builder,
      limit: () => builder,
      then: (resolve: (value: unknown) => void) => {
        resolve({ data: selected.includes('talkx_links') ? [] : state.recipients, error: null });
      },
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
      rpc: (name: string) => {
        if (name === 'talkx_campaign_heatmap') {
          return Promise.resolve({ data: state.heatmapError ? null : state.heatmap, error: state.heatmapError });
        }
        if (name === 'talkx_campaign_segment_progress') {
          return Promise.resolve({ data: state.segments, error: null });
        }
        if (name === 'talkx_campaign_reply_stats') {
          return Promise.resolve({ data: state.replyStats, error: state.replyStatsError });
        }
        return Promise.resolve({ data: state.report, error: null });
      },
      channel: realtimeChannel,
      removeChannel: vi.fn(),
    },
    invokeEdge: vi.fn().mockResolvedValue({ data: null, error: null }),
  };
});

vi.mock('../TalkXReportPerformance', () => ({
  TalkXReportPerformance: ({ hasConversionSource }: { hasConversionSource: boolean }) =>
    React.createElement('div', { 'data-testid': 'performance', 'data-has-conversion': String(hasConversionSource) }),
}));
vi.mock('../TalkXReportFunnel', () => ({
  TalkXReportFunnel: () => React.createElement('div', { 'data-testid': 'funnel' }),
}));
vi.mock('../TalkXReportHeatmap', () => ({
  TalkXReportHeatmap: ({ matrix, metric, onMetricChange }: {
    matrix: number[][]; metric: string; onMetricChange: (m: string) => void;
  }) =>
    React.createElement(
      'div',
      {
        'data-testid': 'heatmap',
        'data-metric': metric,
        'data-sum': String(matrix.flat().reduce((a, b) => a + b, 0)),
      },
      React.createElement('button', { type: 'button', onClick: () => onMetricChange('sent') }, 'métrica envios'),
    ),
}));

describe('talkxReportData', () => {
  describe('talkxReportSeriesFromRows', () => {
    it('retorna array vazio para entrada vazia', () => {
      expect(talkxReportSeriesFromRows([], 'day', 'America/Sao_Paulo')).toEqual([]);
    });
    it('agrupa 2 envios do mesmo dia em um único balde', () => {
      const rows = [
        { sent_at: '2026-10-05T10:00:00Z', delivered_at: '2026-10-05T10:00:05Z', replied_at: null },
        { sent_at: '2026-10-05T14:00:00Z', delivered_at: null, replied_at: '2026-10-05T15:00:00Z' },
      ];
      const series = talkxReportSeriesFromRows(rows, 'day', 'America/Sao_Paulo');
      expect(series).toHaveLength(1);
      expect(series[0].sent).toBe(2);
      expect(series[0].delivered).toBe(1);
      expect(series[0].replied).toBe(1);
      expect(series[0].conversions).toBe(0);
    });
    it('separa dois dias distintos — 2026-10-05 (segunda) e 2026-10-11 (domingo)', () => {
      const rows = [
        { sent_at: '2026-10-05T10:00:00Z', delivered_at: null, replied_at: null },
        { sent_at: '2026-10-11T10:00:00Z', delivered_at: null, replied_at: null },
      ];
      const series = talkxReportSeriesFromRows(rows, 'day', 'America/Sao_Paulo');
      expect(series).toHaveLength(2);
    });
    it('ignora linhas sem sent_at', () => {
      const rows = [
        { sent_at: null, delivered_at: null, replied_at: null },
        { sent_at: '2026-10-05T10:00:00Z', delivered_at: null, replied_at: null },
      ];
      expect(talkxReportSeriesFromRows(rows, 'day', 'America/Sao_Paulo')).toHaveLength(1);
    });
    it('granularidade hour — dois envios em horas distintas no mesmo dia geram dois baldes', () => {
      const rows = [
        { sent_at: '2026-10-05T10:00:00Z', delivered_at: null, replied_at: null },
        { sent_at: '2026-10-05T11:00:00Z', delivered_at: null, replied_at: null },
      ];
      const series = talkxReportSeriesFromRows(rows, 'hour', 'America/Sao_Paulo');
      expect(series).toHaveLength(2);
    });
  });
  describe('talkxReportHeatmapFromTimestamps', () => {
    it('retorna grade 7x24 zerada para entrada vazia', () => {
      const grid = talkxReportHeatmapFromTimestamps([], 'America/Sao_Paulo');
      expect(grid).toHaveLength(7);
      grid.forEach((row) => expect(row).toHaveLength(24));
      expect(grid.flat().every((v) => v === 0)).toBe(true);
    });
    it('incrementa célula [0][7] — 2026-10-05T10:00:00Z é segunda às 7h em Sao_Paulo', () => {
      const grid = talkxReportHeatmapFromTimestamps(['2026-10-05T10:00:00Z'], 'America/Sao_Paulo');
      expect(grid[0][7]).toBe(1);
    });
    it('domingo cai na linha 6, nao na linha 0 — guarda do mapeamento de dia', () => {
      // 2026-10-11T10:00:00Z e domingo 07h em Sao_Paulo. A tabela WEEKDAY_INDEX
      // (talkxReportData.ts:29) usa Segunda=0 ... Domingo=6, ao contrario do
      // getDay() do JS, que comeca no domingo. Sem esta guarda, trocar as duas
      // convencoes joga o envio de domingo na linha da segunda e ninguem ve.
      const grid = talkxReportHeatmapFromTimestamps(['2026-10-11T10:00:00Z'], 'America/Sao_Paulo');
      expect(grid[6][7]).toBe(1);
      expect(grid[0][7]).toBe(0);
    });
    it('terca cai na linha 1 — fecha o intervalo entre segunda e domingo', () => {
      const grid = talkxReportHeatmapFromTimestamps(['2026-10-06T10:00:00Z'], 'America/Sao_Paulo');
      expect(grid[1][7]).toBe(1);
      expect(grid[0][7]).toBe(0);
      expect(grid[6][7]).toBe(0);
    });
    it('a semana inteira mapeia uma linha distinta por dia', () => {
      // 2026-10-05 e segunda; sete dias seguidos cobrem as 7 linhas, uma vez cada.
      const semana = [
        '2026-10-05T10:00:00Z', '2026-10-06T10:00:00Z', '2026-10-07T10:00:00Z',
        '2026-10-08T10:00:00Z', '2026-10-09T10:00:00Z', '2026-10-10T10:00:00Z',
        '2026-10-11T10:00:00Z',
      ];
      const grid = talkxReportHeatmapFromTimestamps(semana, 'America/Sao_Paulo');
      expect(grid.map((linha) => linha[7])).toEqual([1, 1, 1, 1, 1, 1, 1]);
      expect(grid.flat().reduce((a, b) => a + b, 0)).toBe(7);
    });
    it('ignora valores null e undefined', () => {
      const grid = talkxReportHeatmapFromTimestamps([null, undefined], 'America/Sao_Paulo');
      expect(grid.flat().every((v) => v === 0)).toBe(true);
    });
  });
});

describe('TalkXCampaignReport', () => {
  const campaign: TalkXCampaign = {
    id: 'camp-test-1',
    name: 'Campanha Teste',
    message_template: 'Olá, {{nome}}!',
    variables_config: ['nome'],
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

  beforeEach(() => {
    state.recipients = [];
    state.report = null;
    state.segments = [];
    state.heatmap = null;
    state.heatmapError = null;
    state.replyStats = null;
    state.replyStatsError = null;
    roleState.isAdmin = true;
    roleState.isSupervisor = false;
  });

  function renderReport(campanha: TalkXCampaign = campaign, creators?: Record<string, string>) {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <TalkXCampaignReport campaign={campanha} creators={creators} onBack={vi.fn()} />
      </QueryClientProvider>,
    );
  }

  it('exibe título "Relatório da Campanha"', () => {
    renderReport();
    expect(screen.getByRole('heading', { name: /Relatório da Campanha/i })).toBeInTheDocument();
  });
  it('exibe nome da campanha no cabeçalho', () => {
    renderReport();
    expect(screen.getByText('Campanha Teste')).toBeInTheDocument();
  });
  it('mostra o nome do Responsável quando a campanha tem dono e o mapa de criadores chega', async () => {
    // TalkXCampaignReport.tsx:327 só desenha "Responsável" com campaign.owner E
    // creators[owner]. Nenhum teste passava a prop creators, então o campo podia
    // sumir da tela sem nada reclamar.
    state.report = {
      kpis: {
        total_recipients: 100, sent_count: 100, delivered_count: 90,
        read_count: 50, failed_count: 5, outcome_unknown_count: 5,
        delivery_rate_pct: 90, duration_secs: 300,
      },
    };
    renderReport({ ...campaign, owner: 'user-7' }, { 'user-7': 'Joaquim Ataides' });
    expect(await screen.findByText('Responsável')).toBeInTheDocument();
    expect(screen.getByText('Joaquim Ataides')).toBeInTheDocument();
  });

  it('omite o Responsável quando o dono não está no mapa de criadores', async () => {
    state.report = {
      kpis: {
        total_recipients: 100, sent_count: 100, delivered_count: 90,
        read_count: 50, failed_count: 5, outcome_unknown_count: 5,
        delivery_rate_pct: 90, duration_secs: 300,
      },
    };
    renderReport({ ...campaign, owner: 'user-7' }, { 'outro-user': 'Alguem' });
    await screen.findByText('Resumo da Campanha');
    expect(screen.queryByText('Responsável')).toBeNull();
  });

  it('cartão "Resumo da Campanha" mostra os rótulos e os números dos KPIs', async () => {
    // Os rótulos vivem em TalkXCampaignReport.tsx:247-254 e o cartão em :315.
    // Nenhum teste da main afirmava nenhum deles: o cartão podia perder campos
    // em silêncio.
    state.report = {
      kpis: {
        total_recipients: 100, sent_count: 100, delivered_count: 90,
        read_count: 50, failed_count: 5, outcome_unknown_count: 7,
        delivery_rate_pct: 90, duration_secs: 300,
      },
    };
    renderReport();
    expect(await screen.findByText('Resumo da Campanha')).toBeInTheDocument();
    for (const rotulo of ['Destinatários', 'Enviados', 'Entregues', 'Respostas', 'Lidas', 'Falhas', 'A confirmar', 'Duração']) {
      expect(screen.getByText(rotulo)).toBeInTheDocument();
    }
    // "A confirmar" = outcome_unknown_count: o numero tem de vir do KPI, nao de
    // outro campo. 7 e distinto de todos os outros valores deste fixture.
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('Fuso do relatório')).toBeInTheDocument();
  });

  it('mini-barras dos KPIs: só Enviados, Entregues e Respostas recebem sparkline (T13-023)', async () => {
    // A série do relatório é montada a partir de talkx_recipients.sent_at, então
    // não existe série para Lidas/Falhas/A confirmar/Duração. O cartão não pode
    // inventar barra para quem não tem fonte.
    state.report = {
      kpis: {
        total_recipients: 100, sent_count: 100, delivered_count: 90,
        read_count: 50, failed_count: 5, outcome_unknown_count: 7,
        delivery_rate_pct: 90, duration_secs: 300,
      },
    };
    state.recipients = [
      { sent_at: '2026-10-05T10:00:00Z', delivered_at: '2026-10-05T10:00:05Z', replied_at: null },
      { sent_at: '2026-10-06T10:00:00Z', delivered_at: '2026-10-06T10:00:05Z', replied_at: '2026-10-06T11:00:00Z' },
      { sent_at: '2026-10-07T10:00:00Z', delivered_at: null, replied_at: null },
    ];
    renderReport();
    expect(await screen.findByText('Resumo da Campanha')).toBeInTheDocument();
    const barras = await screen.findAllByTestId('kpi-bars');
    expect(barras).toHaveLength(3);
    barras.forEach((b) => expect(b.querySelectorAll('div').length).toBeGreaterThan(0));
  });

  it('mini-barras: sem série de envios o cartão não desenha sparkline nenhum', async () => {
    state.report = {
      kpis: {
        total_recipients: 100, sent_count: 100, delivered_count: 90,
        read_count: 50, failed_count: 5, outcome_unknown_count: 7,
        delivery_rate_pct: 90, duration_secs: 300,
      },
    };
    state.recipients = [];
    renderReport();
    expect(await screen.findByText('Resumo da Campanha')).toBeInTheDocument();
    expect(screen.queryAllByTestId('kpi-bars')).toHaveLength(0);
  });

  it('renderiza os três cartões gráficos quando KPIs estão disponíveis', async () => {
    state.report = {
      kpis: {
        total_recipients: 100, sent_count: 100, delivered_count: 90,
        read_count: 50, failed_count: 5, outcome_unknown_count: 5,
        delivery_rate_pct: 90, duration_secs: 300,
      },
    };
    renderReport();
    expect(await screen.findByTestId('performance')).toBeInTheDocument();
    expect(screen.getByTestId('funnel')).toBeInTheDocument();
    expect(screen.getByTestId('heatmap')).toBeInTheDocument();
  });
  it('hasConversionSource é false — série Conversões não é renderizada', async () => {
    state.report = {
      kpis: {
        total_recipients: 100, sent_count: 100, delivered_count: 90,
        read_count: 50, failed_count: 5, outcome_unknown_count: 5,
        delivery_rate_pct: 90, duration_secs: 300,
      },
    };
    renderReport();
    const perf = await screen.findByTestId('performance');
    expect(perf.getAttribute('data-has-conversion')).toBe('false');
  });
  it('falha ao gerar o PDF avisa o usuário e libera o botão', async () => {
    state.report = {
      kpis: {
        total_recipients: 100, sent_count: 100, delivered_count: 90,
        read_count: 50, failed_count: 5, outcome_unknown_count: 5,
        delivery_rate_pct: 90, duration_secs: 300,
      },
    };
    pdfBuilder.mockRejectedValueOnce(new Error('chunk jspdf indisponível'));
    renderReport();
    fireEvent.click(await screen.findByRole('button', { name: 'PDF' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Não foi possível gerar o PDF. Tente novamente.'));
    expect(screen.getByRole('button', { name: 'PDF' })).toBeEnabled();
  });

  it('monta os cards órfãos resgatados (Fila por Segmento e Linha do Tempo Operacional)', async () => {
    state.segments = [
      { segment_id: 's1', position: 1, total: 2, sent: 2, delivered: 2, failed: 0, remaining: 0, percent: 100, status: 'done', total_segments: 1, pending_segments: 0 },
    ];
    state.report = {
      kpis: {
        total_recipients: 2, sent_count: 2, delivered_count: 2,
        read_count: 1, failed_count: 0, outcome_unknown_count: 0,
        delivery_rate_pct: 100, duration_secs: 60,
      },
    };
    renderReport();
    expect(await screen.findByText('Fila por Segmento')).toBeInTheDocument();
    expect(screen.getByText('Linha do Tempo Operacional')).toBeInTheDocument();
  });
  describe('X074 — mapa de Envios vem da RPC talkx_campaign_heatmap', () => {
    const kpis = {
      total_recipients: 3, sent_count: 3, delivered_count: 3,
      read_count: 0, failed_count: 0, outcome_unknown_count: 0,
      delivery_rate_pct: 100, duration_secs: 60,
    };
    // Amostra do cliente: 1 envio. A RPC conta a campanha inteira: 500.
    const amostra = [{ sent_at: '2026-10-05T10:00:00Z', delivered_at: null, replied_at: '2026-10-05T11:00:00Z' }];
    // X074: a mesma célula traz o balde de resposta (responded_*), e a soma de
    // responded é só 40 para não coincidir com o 500 dos envios.
    const rpc = {
      campaign_id: 'camp-test-1', tz: 'America/Sao_Paulo',
      cells: [
        { dow: 1, hour: 7, sent: 500, delivered: 480, replied: 40, responded_dow: 1, responded_hour: 18, responded: 40 },
      ],
    };

    async function abrirEnvios() {
      fireEvent.click(await screen.findByRole('button', { name: 'métrica envios' }));
      return screen.getByTestId('heatmap');
    }

    it('com a métrica Envios, a grade é a da RPC (campanha inteira), não a da amostra', async () => {
      state.report = { kpis };
      state.recipients = amostra;
      state.heatmap = rpc;
      renderReport();
      const heatmap = await abrirEnvios();
      expect(heatmap.getAttribute('data-metric')).toBe('sent');
      await waitFor(() => expect(screen.getByTestId('heatmap').getAttribute('data-sum')).toBe('500'));
    });

    it('métrica Respostas usa a grade de responded_* da RPC (hora da resposta, campanha inteira)', async () => {
      state.report = { kpis };
      state.recipients = amostra;
      state.heatmap = rpc;
      renderReport();
      const heatmap = await screen.findByTestId('heatmap');
      expect(heatmap.getAttribute('data-metric')).toBe('replied');
      // 40 da RPC, não 1 da amostra do cliente
      await waitFor(() => expect(screen.getByTestId('heatmap').getAttribute('data-sum')).toBe('40'));
    });

    it('RPC antiga sem responded_* → métrica Respostas volta para a hora do replied_at da amostra', async () => {
      state.report = { kpis };
      state.recipients = amostra;
      state.heatmap = { campaign_id: 'camp-test-1', tz: 'America/Sao_Paulo', cells: [{ dow: 1, hour: 7, sent: 500, delivered: 480, replied: 40 }] };
      renderReport();
      const heatmap = await screen.findByTestId('heatmap');
      expect(heatmap.getAttribute('data-metric')).toBe('replied');
      // a grade de respostas do servidor estaria zerada; melhor a amostra do que uma tela vazia
      await waitFor(() => expect(screen.getByTestId('heatmap').getAttribute('data-sum')).toBe('1'));
    });

    it('fuso da campanha diferente do fuso da RPC → volta para a amostra', async () => {
      state.report = { kpis };
      state.recipients = amostra;
      state.heatmap = rpc;
      renderReport({ ...campaign, schedule_timezone: 'America/Manaus' });
      await abrirEnvios();
      await waitFor(() => expect(screen.getByTestId('heatmap').getAttribute('data-sum')).toBe('1'));
    });

    it('RPC com erro de permissão (42501) → volta para a amostra sem quebrar a tela', async () => {
      state.report = { kpis };
      state.recipients = amostra;
      state.heatmapError = { code: '42501', message: 'not found' };
      renderReport();
      await abrirEnvios();
      await waitFor(() => expect(screen.getByTestId('heatmap').getAttribute('data-sum')).toBe('1'));
      expect(screen.getByText('Resumo da Campanha')).toBeInTheDocument();
    });
  });

  // Tempo até a resposta (RPC `talkx_campaign_reply_stats`): a média/mediana saem do
  // banco sobre a campanha inteira, e o card só existe para quem tem o papel.
  describe('tempo até a resposta', () => {
    const kpisBase = {
      total_recipients: 10, sent_count: 10, delivered_count: 8, read_count: 0,
      failed_count: 0, outcome_unknown_count: 0, delivery_rate_pct: 80, duration_secs: 60,
    };

    it('admin: mostra mediana, média e a base de respostas medidas', async () => {
      state.report = { kpis: kpisBase };
      state.replyStats = { campaign_id: campaign.id, replied: 7, avg_reply_seconds: 5400, median_reply_seconds: 3600 };
      renderReport();
      await waitFor(() => expect(screen.getByTestId('reply-stats-valores')).toBeInTheDocument());
      const card = screen.getByTestId('reply-stats-valores');
      expect(card.textContent).toContain('Mediana');
      expect(card.textContent).toContain('Média');
      expect(card.textContent).toContain('7');
    });

    it('ninguém respondeu: diz que não há tempo para medir, sem número falso', async () => {
      state.report = { kpis: kpisBase };
      state.replyStats = { campaign_id: campaign.id, replied: 0, avg_reply_seconds: null, median_reply_seconds: null };
      renderReport();
      await waitFor(() => expect(screen.getByTestId('reply-stats-vazio')).toBeInTheDocument());
      expect(screen.queryByTestId('reply-stats-valores')).not.toBeInTheDocument();
    });

    it('RPC recusa (42501): o card avisa e o resto do relatório continua de pé', async () => {
      state.report = { kpis: kpisBase };
      state.replyStatsError = { code: '42501', message: 'talkx_reply_stats_role_required' };
      renderReport();
      await waitFor(() => expect(screen.getByTestId('reply-stats-erro')).toBeInTheDocument());
      expect(screen.getByText('Resumo da Campanha')).toBeInTheDocument();
    });

    it('agente: o card nem aparece (a RPC exige admin/supervisor)', async () => {
      roleState.isAdmin = false;
      roleState.isSupervisor = false;
      state.report = { kpis: kpisBase };
      state.replyStats = { campaign_id: campaign.id, replied: 7, avg_reply_seconds: 5400, median_reply_seconds: 3600 };
      renderReport();
      await waitFor(() => expect(screen.getByText('Resumo da Campanha')).toBeInTheDocument());
      expect(screen.queryByText('Tempo até a resposta')).not.toBeInTheDocument();
      expect(screen.queryByTestId('reply-stats-valores')).not.toBeInTheDocument();
    });
  });
});
