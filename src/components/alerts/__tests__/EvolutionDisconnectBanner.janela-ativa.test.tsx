import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

/**
 * SL-017 — banner honesto da janela de bloqueio da Meta.
 *
 * Antes o operador só descobria a janela (`global_settings.whatsapp_maintenance_until`)
 * DEPOIS de clicar em Reconectar, num toast. Agora a faixa pergunta à edge
 * (`evolution-api/maintenance-status`) e, com a janela vigente, troca o texto pelo
 * motivo com o horário e desabilita o Reconectar — reconectar em loop é o que
 * estende o bloqueio (docs/runbooks/bloqueio-meta.md). Janela vencida, erro da edge
 * ou exceção mantêm o comportamento anterior.
 */
const h = vi.hoisted(() => ({
  rows: [] as unknown[],
  janela: null as unknown,
  janelaFalha: null as null | 'rejeita' | 'corpo-erro',
  connect: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () =>
        table === 'connection_alert_preferences'
          ? { maybeSingle: async () => ({ data: null, error: null }) }
          : { eq: async () => ({ data: h.rows }) },
    }),
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: () => undefined,
    functions: {
      invoke: async (name: string, opts: unknown) => {
        if (name === 'evolution-api/maintenance-status') {
          if (h.janelaFalha === 'rejeita') throw new Error('rede caiu');
          if (h.janelaFalha === 'corpo-erro') return { data: { error: true, message: 'x' }, error: null };
          return { data: h.janela, error: null };
        }
        return h.connect(name, opts);
      },
    },
  },
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, session: null, profile: null, loading: false }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { EvolutionDisconnectBanner } from '../EvolutionDisconnectBanner';
import { queryClient } from '@/lib/queryClient';

const desconectada = { id: 'c1', instance_id: 'PRINCIPAL', phone_number: null, status: 'disconnected' };

describe('SL-017 — faixa avisa a janela de bloqueio da Meta antes do clique', () => {
  beforeEach(() => {
    queryClient.clear();
    h.rows = [desconectada];
    h.janela = null;
    h.janelaFalha = null;
    h.connect.mockReset();
    h.connect.mockResolvedValue({ data: { ok: true }, error: null });
  });

  it('janela ativa: mostra o motivo com o horário e desabilita Reconectar', async () => {
    const fim = new Date(Date.now() + 2 * 60 * 60_000);
    h.janela = { until: fim.toISOString(), active: true };

    render(<EvolutionDisconnectBanner />, { wrapper: TestQueryWrapper });

    const motivo = await screen.findByTestId('evolution-banner-janela');
    expect(motivo).toHaveTextContent('WhatsApp em pausa de proteção contra bloqueio da Meta até');
    expect(motivo).toHaveTextContent('não tente reconectar');
    const horario = fim.toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
    });
    expect(motivo).toHaveTextContent(horario);

    const botao = screen.getByRole('button', { name: /reconectar/i });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute('aria-describedby', 'evolution-banner-janela');
    fireEvent.click(botao);
    expect(h.connect).not.toHaveBeenCalled();
  });

  it('janela vencida: texto e Reconectar seguem como antes', async () => {
    h.janela = { until: new Date(Date.now() - 60_000).toISOString(), active: true };

    render(<EvolutionDisconnectBanner />, { wrapper: TestQueryWrapper });

    const botao = await screen.findByRole('button', { name: /reconectar/i });
    await waitFor(() => expect(screen.getByText('Mensagens não serão enviadas/recebidas.')).toBeInTheDocument());
    expect(screen.queryByTestId('evolution-banner-janela')).toBeNull();
    expect(botao).toBeEnabled();
    fireEvent.click(botao);
    await waitFor(() => expect(h.connect).toHaveBeenCalledWith(
      'evolution-api/instance/connect',
      expect.objectContaining({ body: { instanceName: 'PRINCIPAL' } }),
    ));
  });

  it.each([['rejeita'], ['corpo-erro']] as const)('falha da leitura (%s): comportamento anterior', async (falha) => {
    h.janelaFalha = falha;

    render(<EvolutionDisconnectBanner />, { wrapper: TestQueryWrapper });

    const botao = await screen.findByRole('button', { name: /reconectar/i });
    expect(screen.queryByTestId('evolution-banner-janela')).toBeNull();
    expect(botao).toBeEnabled();
  });
});
