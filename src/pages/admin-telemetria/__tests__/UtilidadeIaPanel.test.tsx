import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * IA-060 — antes desta aba, "a IA gerou e o atendente jogou fora" não ficava
 * registrado em lugar nenhum. Estes testes rodam o painel REAL contra o corpo da
 * RPC `ai_utility_health` e prendem: os números, a recusa como recusa e a função
 * ainda não publicada dita em palavras — nunca uma IA "saudável" inventada.
 */
const rpc = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

import { UtilidadeIaPanel } from '../UtilidadeIaPanel';

const CORPO = {
  window_hours: 168,
  since: '2026-12-15T00:00:00Z',
  suggestions: { generated: 40, offered: 120, accepted: 22, discarded: 12, pending: 6, acceptance_rate: 0.55, avg_accept_ms: 12500 },
  discard_reasons: [{ reason: 'fechou', count: 7 }, { reason: 'regerou', count: 5 }],
  sent: { total: 20, unchanged: 8, lightly_edited: 7, heavily_edited: 5, unchanged_rate: 0.4 },
  thumbs: { positive: 3, negative: 1 },
};

const VAZIO = {
  window_hours: 24,
  since: '2026-12-21T00:00:00Z',
  suggestions: { generated: 0, offered: 0, accepted: 0, discarded: 0, pending: 0, acceptance_rate: null, avg_accept_ms: null },
  discard_reasons: [],
  sent: { total: 0, unchanged: 0, lightly_edited: 0, heavily_edited: 0, unchanged_rate: null },
  thumbs: { positive: 0, negative: 0 },
};

function montar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <UtilidadeIaPanel />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  rpc.mockReset();
});

describe('UtilidadeIaPanel', () => {
  it('abre em 7 dias e mostra gerações, aceitas com taxa, descartadas e sem decisão', async () => {
    rpc.mockResolvedValue({ data: CORPO, error: null });
    montar();

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('ai_utility_health', { p_window_hours: 168 }));
    await waitFor(() => expect(screen.getByText('40')).toBeTruthy());
    expect(screen.getByText('22 (55,0%)')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('Sem decisão registrada')).toBeTruthy();
    expect(screen.getByText(/12,5 s/)).toBeTruthy();
  });

  it('mostra o motivo do descarte em português e o que foi enviado sem edição', async () => {
    rpc.mockResolvedValue({ data: CORPO, error: null });
    montar();

    await waitFor(() => screen.getByText('Fechou o painel'));
    expect(screen.getByText('Pediu outra geração')).toBeTruthy();
    expect(screen.getByText('8 (40,0%)')).toBeTruthy();
    expect(screen.getByText('Editadas muito')).toBeTruthy();
    expect(screen.getByText(/3 positivo\(s\) e 1 negativo\(s\)/)).toBeTruthy();
  });

  it('o período muda o que é pedido ao banco', async () => {
    rpc.mockResolvedValue({ data: CORPO, error: null });
    montar();
    await waitFor(() => screen.getByText('40'));

    fireEvent.click(screen.getByRole('button', { name: 'Últimas 24 horas' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('ai_utility_health', { p_window_hours: 24 }));

    fireEvent.click(screen.getByRole('button', { name: 'Últimos 30 dias' }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('ai_utility_health', { p_window_hours: 720 }));
  });

  it('acesso negado aparece como recusa e nenhum número é mostrado', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied for function ai_utility_health' } });
    montar();

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Acesso negado'));
    expect(screen.getByRole('alert').textContent).not.toContain('ai_utility_health');
    expect(screen.queryByText('Gerações')).toBeNull();
  });

  it('função ainda não aplicada no banco é dita em palavras, não como IA sem uso', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    montar();

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('ainda não está publicada'));
    expect(screen.queryByText('Nenhuma sugestão de IA gerada neste período.')).toBeNull();
  });

  it('período sem geração diz que não houve, e não mostra 0%', async () => {
    rpc.mockResolvedValue({ data: VAZIO, error: null });
    montar();

    await waitFor(() => expect(screen.getByText('Nenhuma sugestão de IA gerada neste período.')).toBeTruthy());
    expect(screen.getByText('Nenhuma sugestão descartada neste período.')).toBeTruthy();
    expect(screen.queryByText(/0,0%/)).toBeNull();
  });

  it('corpo fora do contrato é erro, não IA saudável', async () => {
    rpc.mockResolvedValue({ data: { qualquer: 'coisa' }, error: null });
    montar();

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('fora do formato esperado'));
  });

  it('avisa que texto de sugestão e de conversa não aparecem', async () => {
    rpc.mockResolvedValue({ data: CORPO, error: null });
    montar();

    await waitFor(() => expect(screen.getByText(/Nenhum texto de sugestão ou de conversa aparece aqui/)).toBeTruthy());
  });
});