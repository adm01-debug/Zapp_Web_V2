import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * X078 — a lista da Visão geral é recortada no SERVIDOR.
 *
 * A prova é do contrato entre a tela e `useTalkXCampaignList`: com
 * `paginateOnServer` a tela entrega busca, status, segmento, criador, período,
 * ordem e página ao hook (que monta a consulta), renderiza a página que ele
 * devolve — mesmo com `campaigns` lotada de linhas — e pagina pelo `totalCount`
 * do servidor, não pelo tamanho do array.
 */

const h = vi.hoisted(() => ({
  filtros: [] as Record<string, unknown>[],
  pagina: { rows: [] as unknown[], count: 0, total: 0, pagina: 1 },
  goToPage: null as unknown as ReturnType<typeof vi.fn>,
  refetch: null as unknown as ReturnType<typeof vi.fn>,
}));

vi.mock('@/hooks/integrations/useTalkXInsights', () => ({
  useTalkXInsights: () => ({ data: undefined, isLoading: false, isError: false, error: null }),
}));

vi.mock('@/hooks/integrations/useTalkXOverviewStats', () => ({
  useTalkXOverviewStats: () => ({ data: undefined }),
}));

vi.mock('@/hooks/integrations/useTalkX', () => ({
  useTalkX: () => ({
    startCampaign: vi.fn(),
    pauseCampaign: vi.fn(),
    cancelCampaign: vi.fn(),
    updateCampaign: { mutateAsync: vi.fn() },
  }),
}));

vi.mock('@/hooks/integrations/useTalkXCampaignList', () => ({
  TALKX_CAMPAIGN_DEFAULT_PAGE_SIZE: 10,
  TALKX_CAMPAIGN_PAGE_SIZES: [10, 20, 50] as const,
  useTalkXCampaignList: (filtros: Record<string, unknown>) => {
    h.filtros.push(filtros);
    return {
      campaigns: h.pagina.rows,
      rows: h.pagina.rows,
      totalCount: h.pagina.total,
      totalPages: Math.max(1, Math.ceil(h.pagina.total / 10)),
      page: h.pagina.pagina,
      pageSize: 10,
      pageSizeOptions: [10, 20, 50],
      goToPage: h.goToPage,
      setPageSize: vi.fn(),
      isLive: false,
      isLoading: false,
      isFetching: false,
      isError: false,
      error: null,
      hasNextPage: false,
      hasPreviousPage: false,
      refetch: h.refetch,
    };
  },
}));

import { TalkXOverview } from '../TalkXOverview';
import type { TalkXCampaign } from '@/hooks/integrations/useTalkX';

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
});

function campanha(id: string, name: string, over: Partial<TalkXCampaign> = {}): TalkXCampaign {
  return {
    id, name, message_template: 'Oi', status: 'completed', total_recipients: 10,
    sent_count: 10, failed_count: 0, delivered_count: 10, created_by: 'u1',
    created_at: '2026-10-08T09:00:00.000Z', updated_at: '2026-10-08T11:00:00.000Z',
    started_at: '2026-10-08T10:00:00.000Z', completed_at: '2026-10-08T11:00:00.000Z',
    media_url: null, media_type: null, scheduled_at: null, description: '',
    objective: 'engajamento', segment_id: null, ...over,
  } as unknown as TalkXCampaign;
}

function props(over: Record<string, unknown> = {}) {
  return {
    campaigns: [campanha('local-1', 'Fora da página do servidor')],
    segments: [], creators: {}, isLoading: false,
    onNew: vi.fn(), onEdit: vi.fn(), onView: vi.fn(), onDuplicate: vi.fn(),
    onStart: vi.fn(), onPause: vi.fn(), onCancel: vi.fn(), onDelete: vi.fn(), onGoTab: vi.fn(),
    paginateOnServer: true,
    ...over,
  };
}

const ultimos = () => h.filtros[h.filtros.length - 1];

describe('X078 · lista da Visão geral recortada no servidor', () => {
  beforeEach(() => {
    h.filtros.length = 0;
    h.goToPage = vi.fn();
    h.refetch = vi.fn();
    h.pagina = { rows: [campanha('srv-1', 'Campanha da página do servidor')], count: 1, total: 1, pagina: 1 };
    sessionStorage.clear();
    localStorage.clear();
  });

  it('mostra a página do servidor e ignora a coleção em memória', () => {
    render(<TalkXOverview {...props()} />);
    // A TABELA (única fonte da lista) mostra a página do servidor; a linha da
    // coleção em memória pode aparecer só na seção "Últimas campanhas", que é
    // rail de KPI e lê `campaigns` por decisão de escopo.
    const tabela = screen.getByRole('table');
    expect(tabela.textContent).toContain('Campanha da página do servidor');
    expect(tabela.textContent).not.toContain('Fora da página do servidor');
  });

  it('busca, status, segmento, criador e período vão no recorte do servidor', async () => {
    render(<TalkXOverview {...props()} />);
    expect(ultimos()).toMatchObject({ search: '', status: 'all', segmentId: 'all', createdBy: 'all', from: null, to: null });

    // A barra aplica a busca com debounce de 250 ms (timers reais nesta prova
    // de recorte; só `waitFor` alcança a atualização).
    fireEvent.change(screen.getByPlaceholderText('Buscar campanhas…'), { target: { value: 'promo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Período' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '7 dias' }));
    fireEvent.pointerDown(screen.getByRole('combobox', { name: 'Todos os status' }), { button: 0, pointerType: 'mouse' });
    fireEvent.click(screen.getByRole('option', { name: 'Concluída' }));

    await waitFor(() => expect((ultimos() as Record<string, unknown>).search).toBe('promo'));
    const filtros = ultimos() as Record<string, unknown>;
    expect(filtros.status).not.toBe('all');
    expect(typeof filtros.from).toBe('string');
    expect(typeof filtros.to).toBe('string');
  });

  it('ordenação de coluna que o servidor conhece vira `sortBy` da consulta', () => {
    render(<TalkXOverview {...props()} />);
    const cabecalho = screen.getAllByRole('button', { name: /Campanha/ })
      .find((b) => b.closest('thead') !== null);
    fireEvent.click(cabecalho!);
    expect(ultimos()).toMatchObject({ sortBy: 'name' });
    expect(typeof (ultimos() as Record<string, unknown>).sortAscending).toBe('boolean');
  });

  it('pagina pelo total do servidor e passa a página ao hook', () => {
    h.pagina = { rows: [campanha('srv-1', 'Página um')], count: 1, total: 25, pagina: 1 };
    render(<TalkXOverview {...props()} />);
    // 25 do servidor, não 1 da página nem 1 da coleção local.
    expect(screen.getByText(/de 25 campanhas/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Próxima página' }));
    expect(h.goToPage).toHaveBeenCalledWith(2);
  });

  it('objetivo é refinado sobre a página sem ir na consulta', () => {
    h.pagina = {
      rows: [campanha('srv-1', 'Vendas boa', { objective: 'vendas' }), campanha('srv-2', 'Engajamento boa', { objective: 'engajamento' })],
      count: 2, total: 2, pagina: 1,
    };
    render(<TalkXOverview {...props()} />);
    const filtros = ultimos() as { refinar?: (rows: TalkXCampaign[]) => TalkXCampaign[] };
    expect(typeof filtros.refinar).toBe('function');
    const refinadas = filtros.refinar!(h.pagina.rows as TalkXCampaign[]);
    expect(refinadas.map((c) => c.id)).toEqual(['srv-1', 'srv-2']);
  });

  it('sem o modo servidor a tela volta ao recorte em memória (sem regressão)', async () => {
    const { unmount } = render(<TalkXOverview {...props({ paginateOnServer: false })} />);
    await waitFor(() => expect(screen.getAllByText('Fora da página do servidor').length).toBeGreaterThan(0));
    unmount();
  });
});
