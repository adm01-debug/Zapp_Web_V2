import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { talkxHeatmapCellsToGrid, useTalkXCampaignHeatmap } from '../useTalkXCampaignHeatmap';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabaseHelpers', () => ({ supabase: { rpc } }));

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client: qc }, children);
}

describe('talkxHeatmapCellsToGrid', () => {
  it('dow 0 (domingo no Postgres) vai para a linha 6 e dow 1 (segunda) para a linha 0', () => {
    const out = talkxHeatmapCellsToGrid({
      tz: 'America/Sao_Paulo',
      cells: [
        { dow: 0, hour: 9, sent: 3, delivered: 2, replied: 1 },
        { dow: 1, hour: 14, sent: 5, delivered: 4, replied: 0 },
      ],
    }, 'sent');
    expect(out?.tz).toBe('America/Sao_Paulo');
    expect(out?.grid[6][9]).toBe(3);
    expect(out?.grid[0][14]).toBe(5);
    expect(out?.grid.flat().reduce((a, b) => a + b, 0)).toBe(8);
  });

  it('lê a métrica pedida (delivered/replied) da mesma célula', () => {
    const payload = { tz: 'America/Sao_Paulo', cells: [{ dow: 6, hour: 23, sent: 10, delivered: 7, replied: 2 }] };
    expect(talkxHeatmapCellsToGrid(payload, 'delivered')?.grid[5][23]).toBe(7);
    expect(talkxHeatmapCellsToGrid(payload, 'replied')?.grid[5][23]).toBe(2);
  });

  it('cells vazio dá grade 7x24 de zeros', () => {
    const out = talkxHeatmapCellsToGrid({ tz: 'America/Sao_Paulo', cells: [] }, 'sent');
    expect(out?.grid).toHaveLength(7);
    out?.grid.forEach((row) => expect(row).toHaveLength(24));
    expect(out?.grid.flat().every((v) => v === 0)).toBe(true);
  });

  it('payload sem cells (ou nulo) dá null para cair na amostra do cliente', () => {
    expect(talkxHeatmapCellsToGrid(null, 'sent')).toBeNull();
    expect(talkxHeatmapCellsToGrid({ tz: 'America/Sao_Paulo' }, 'sent')).toBeNull();
    expect(talkxHeatmapCellsToGrid({ kpis: {} } as never, 'sent')).toBeNull();
  });

  it('ignora dow/hour fora da faixa', () => {
    const out = talkxHeatmapCellsToGrid({
      tz: 'America/Sao_Paulo',
      cells: [
        { dow: 7, hour: 1, sent: 9 },
        { dow: -1, hour: 1, sent: 9 },
        { dow: 2, hour: 24, sent: 9 },
        { dow: 2, hour: 3, sent: 4 },
      ],
    }, 'sent');
    expect(out?.grid.flat().reduce((a, b) => a + b, 0)).toBe(4);
    expect(out?.grid[1][3]).toBe(4);
  });

  // X074 — a RPC devolve, na mesma célula, o balde de envio e o de resposta.
  const cells = [
    { dow: 1, hour: 9, sent: 5, delivered: 4, replied: 2, responded_dow: 1, responded_hour: 9, responded: 1 },
    { dow: 1, hour: 9, sent: 5, delivered: 4, replied: 2, responded_dow: 1, responded_hour: 18, responded: 1 },
    { dow: 2, hour: 10, sent: 1, delivered: 1, replied: 1, responded_dow: 2, responded_hour: 10, responded: 1 },
  ];

  it('métrica responded agrupa pela hora da RESPOSTA, não pela do envio', () => {
    const out = talkxHeatmapCellsToGrid({ tz: 'America/Sao_Paulo', cells }, 'responded');
    // linha 0 = segunda: 09h (resposta imediata) e 18h (resposta à tarde)
    expect(out?.grid[0][9]).toBe(1);
    expect(out?.grid[0][18]).toBe(1);
    expect(out?.grid[1][10]).toBe(1);
    expect(out?.grid.flat().reduce((a, b) => a + b, 0)).toBe(3);
  });

  it('métrica sent continua pela hora do envio e ignora responded_*', () => {
    const out = talkxHeatmapCellsToGrid({ tz: 'America/Sao_Paulo', cells }, 'sent');
    expect(out?.grid[0][9]).toBe(10);
    expect(out?.grid[0][18]).toBe(0);
    expect(out?.grid[1][10]).toBe(1);
  });

  it('responded ignora célula sem responded_dow/responded_hour (payload da RPC antiga)', () => {
    const out = talkxHeatmapCellsToGrid({
      tz: 'America/Sao_Paulo',
      cells: [{ dow: 1, hour: 9, sent: 5, replied: 2 }],
    }, 'responded');
    expect(out?.grid.flat().reduce((a, b) => a + b, 0)).toBe(0);
  });
});

describe('useTalkXCampaignHeatmap', () => {
  beforeEach(() => { rpc.mockReset(); });

  it('chama talkx_campaign_heatmap com o id da campanha', async () => {
    rpc.mockResolvedValue({ data: { tz: 'America/Sao_Paulo', cells: [] }, error: null });
    const { result } = renderHook(() => useTalkXCampaignHeatmap('camp-1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(rpc).toHaveBeenCalledWith('talkx_campaign_heatmap', { p_campaign_id: 'camp-1' });
    expect(result.current.data).toEqual({ tz: 'America/Sao_Paulo', cells: [] });
  });

  it('erro 42501 (sem permissão) vira isError, sem retry', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'not found' } });
    const { result } = renderHook(() => useTalkXCampaignHeatmap('camp-1'), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('sem campanha não consulta', () => {
    renderHook(() => useTalkXCampaignHeatmap(null), { wrapper });
    expect(rpc).not.toHaveBeenCalled();
  });
});
