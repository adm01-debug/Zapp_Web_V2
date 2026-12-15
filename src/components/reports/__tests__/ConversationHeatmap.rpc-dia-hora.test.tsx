import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

// DASH-035 (resíduo) — o Heatmap de Volume dos Relatórios lia `messages` cru por
// `fetchAllRows` (teto de 100 páginas x 1.000 linhas, flag `incomplete` ignorado,
// dia/hora no fuso do navegador). Agora a contagem vem pronta do banco pela RPC
// `messages_heatmap_day_hour` (máx. 168 linhas, America/Sao_Paulo).
const h = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: h.rpc, from: h.from },
}));

import { ConversationHeatmap } from '../ConversationHeatmap';

const DIA_MS = 24 * 60 * 60 * 1000;

describe('ConversationHeatmap (reports) — contagem agregada no banco (DASH-035)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom não implementa `scrollIntoView`, que o <Select> do Radix chama ao abrir.
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('consulta a RPC com o intervalo do período (30 dias) e nunca lê a tabela messages', async () => {
    h.rpc.mockResolvedValue({ data: [{ dia_semana: 4, hora: 10, total: 5 }], error: null });

    render(<ConversationHeatmap />, { wrapper: TestQueryWrapper });

    await waitFor(() => expect(h.rpc).toHaveBeenCalledTimes(1));
    const [nome, args] = h.rpc.mock.calls[0] as [string, Record<string, string>];
    expect(nome).toBe('messages_heatmap_day_hour');
    expect(Date.parse(args.p_to) - Date.parse(args.p_from)).toBe(30 * DIA_MS);
    expect(h.from).not.toHaveBeenCalled();
  });

  it('célula com mais de 1.000 mensagens mostra o total da RPC, sem truncar', async () => {
    h.rpc.mockResolvedValue({
      data: [
        { dia_semana: 4, hora: 10, total: 120000 },
        { dia_semana: 4, hora: 10, total: 5 },
        { dia_semana: 0, hora: 23, total: 1 },
      ],
      error: null,
    });

    render(<ConversationHeatmap />, { wrapper: TestQueryWrapper });

    expect(await screen.findByTitle('Qui 10h: 120005 mensagens')).toBeInTheDocument();
    expect(screen.getByTitle('Dom 23h: 1 mensagens')).toBeInTheDocument();
    expect(screen.getByTitle('Seg 0h: 0 mensagens')).toBeInTheDocument();
  });

  it('trocar o período refaz a RPC com o novo intervalo', async () => {
    h.rpc.mockResolvedValue({ data: [{ dia_semana: 1, hora: 9, total: 3 }], error: null });

    render(<ConversationHeatmap />, { wrapper: TestQueryWrapper });
    await waitFor(() => expect(h.rpc).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('combobox', { name: 'Período' }));
    fireEvent.click(await screen.findByRole('option', { name: '7 dias' }));

    await waitFor(() => expect(h.rpc).toHaveBeenCalledTimes(2));
    const args = h.rpc.mock.calls[1][1] as Record<string, string>;
    expect(Date.parse(args.p_to) - Date.parse(args.p_from)).toBe(7 * DIA_MS);
    expect(h.from).not.toHaveBeenCalled();
  });

  it('mostra erro (e não um mapa zerado) quando a RPC falha, com nova tentativa', async () => {
    h.rpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });

    render(<ConversationHeatmap />, { wrapper: TestQueryWrapper });

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar o mapa de calor.');
    expect(screen.queryByTitle(/mensagens$/)).not.toBeInTheDocument();

    h.rpc.mockResolvedValue({ data: [{ dia_semana: 2, hora: 8, total: 7 }], error: null });
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByTitle('Ter 8h: 7 mensagens')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('mostra estado vazio quando o período não tem mensagens', async () => {
    h.rpc.mockResolvedValue({ data: [], error: null });

    render(<ConversationHeatmap />, { wrapper: TestQueryWrapper });

    expect(await screen.findByText('Sem mensagens no período selecionado.')).toBeInTheDocument();
    expect(screen.queryByTitle(/mensagens$/)).not.toBeInTheDocument();
  });
});
