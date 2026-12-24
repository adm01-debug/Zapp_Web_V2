import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// Mock no LIMITE (cliente Supabase): o card e o hook reais rodam; só a leitura de
// `link_preview_cache_metrics` é controlada pelo teste.
const { mockFrom, mockLimit } = vi.hoisted(() => ({ mockFrom: vi.fn(), mockLimit: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: mockFrom },
}));

import { LinkPreviewCacheMetricsCard } from '../LinkPreviewCacheMetricsCard';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

function linha(ran_at: string, remaining_count: number, deleted_count = 0) {
  return { id: ran_at, ran_at, deleted_count, remaining_count, table_size_bytes: 24576, duration_ms: 42 };
}

function resolverHistorico(linhas: unknown[]) {
  mockLimit.mockResolvedValueOnce({ data: linhas, error: null });
}

describe('LinkPreviewCacheMetricsCard — status somente leitura do cron de limpeza', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockReturnValue({ select: () => ({ order: () => ({ limit: mockLimit }) }) });
  });

  it('anuncia o carregamento enquanto a consulta não respondeu', () => {
    mockLimit.mockReturnValue(new Promise(() => {}));
    render(<LinkPreviewCacheMetricsCard />, { wrapper: TestQueryWrapper });
    expect(screen.getByRole('status')).toHaveTextContent('Carregando métricas do cache…');
  });

  it('lê a tabela de métricas ordenada pela execução mais recente', async () => {
    resolverHistorico([linha('2026-12-20T03:00:00Z', 0, 5)]);
    render(<LinkPreviewCacheMetricsCard />, { wrapper: TestQueryWrapper });
    await screen.findByText('Removidos');
    expect(mockFrom).toHaveBeenCalledWith('link_preview_cache_metrics');
  });

  it('mostra as métricas da última execução sem alerta quando o cache zera', async () => {
    resolverHistorico([linha('2026-12-20T03:00:00Z', 0, 5)]);
    render(<LinkPreviewCacheMetricsCard />, { wrapper: TestQueryWrapper });
    expect(await screen.findByText('5')).toBeInTheDocument();
    expect(screen.queryByText('Cache crescendo sem limpar')).not.toBeInTheDocument();
  });

  it('sem nenhuma execução registrada', async () => {
    resolverHistorico([]);
    render(<LinkPreviewCacheMetricsCard />, { wrapper: TestQueryWrapper });
    expect(await screen.findByText('Nenhuma execução registrada.')).toBeInTheDocument();
  });

  it('alerta quando o restante só cresce por 7 execuções seguidas sem nunca zerar', async () => {
    resolverHistorico([
      linha('2026-12-20T03:00:00Z', 70),
      linha('2026-12-19T03:00:00Z', 60),
      linha('2026-12-18T03:00:00Z', 50),
      linha('2026-12-17T03:00:00Z', 40),
      linha('2026-12-16T03:00:00Z', 30),
      linha('2026-12-15T03:00:00Z', 20),
      linha('2026-12-14T03:00:00Z', 10),
    ]);
    render(<LinkPreviewCacheMetricsCard />, { wrapper: TestQueryWrapper });
    expect(await screen.findByText('Cache crescendo sem limpar')).toBeInTheDocument();
  });

  it('não alerta se o cache zerou em algum ponto da janela', async () => {
    resolverHistorico([
      linha('2026-12-20T03:00:00Z', 10),
      linha('2026-12-19T03:00:00Z', 5),
      linha('2026-12-18T03:00:00Z', 0),
      linha('2026-12-17T03:00:00Z', 8),
      linha('2026-12-16T03:00:00Z', 6),
      linha('2026-12-15T03:00:00Z', 4),
      linha('2026-12-14T03:00:00Z', 2),
    ]);
    render(<LinkPreviewCacheMetricsCard />, { wrapper: TestQueryWrapper });
    await screen.findByText('Removidos');
    expect(screen.queryByText('Cache crescendo sem limpar')).not.toBeInTheDocument();
  });

  it('erro de consulta mostra mensagem genérica sem nome de tabela', async () => {
    mockLimit.mockResolvedValueOnce({ data: null, error: new Error('permission denied for table link_preview_cache_metrics') });
    render(<LinkPreviewCacheMetricsCard />, { wrapper: TestQueryWrapper });
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível consultar as métricas do cache de preview de link. Tente novamente.');
    expect(alerta).not.toHaveTextContent('link_preview_cache_metrics');
  });
});
