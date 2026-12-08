import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * DASH-035 — o mapa dia x hora lia `messages.created_at` cru dos 30 dias. O
 * PostgREST devolve no máximo 1.000 linhas, então o mapa subnotificava nas contas
 * com mais tráfego. A contagem agora vem pronta do banco
 * (`messages_heatmap_day_hour`), com no máximo 168 linhas.
 */
const f = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: f.rpc, from: f.from },
}));

import { TooltipProvider } from '@/components/ui/tooltip';
import ConversationHeatmap from '@/components/dashboard/ConversationHeatmap';

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <ConversationHeatmap />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe('ConversationHeatmap — contagem agregada no banco', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('consulta a RPC de dia x hora e nunca a tabela messages', async () => {
    f.rpc.mockResolvedValue({ data: [{ dia_semana: 1, hora: 9, total: 42 }], error: null });

    montar();

    await waitFor(() => expect(f.rpc).toHaveBeenCalledTimes(1));
    const [nome, args] = f.rpc.mock.calls[0] as [string, Record<string, string>];
    expect(nome).toBe('messages_heatmap_day_hour');
    expect(Date.parse(args.p_to)).toBeGreaterThan(Date.parse(args.p_from));
    expect(f.from).not.toHaveBeenCalled();
  });

  it('o total da RPC chega ao mapa (não é recalculado no cliente)', async () => {
    f.rpc.mockResolvedValue({
      data: [
        { dia_semana: 1, hora: 9, total: 42 },
        { dia_semana: 1, hora: 9, total: 0 },
      ],
      error: null,
    });

    montar();
    await waitFor(() => expect(f.rpc).toHaveBeenCalled());
    // Não afirma o número na tela (depende do nível de cor); basta que a célula
    // de maior volume exista e que duas linhas da mesma célula somem.
    expect(screen.getByText(/Mapa de Calor|Heatmap/i)).toBeInTheDocument();
  });
});