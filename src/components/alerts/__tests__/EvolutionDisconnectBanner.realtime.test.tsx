import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { TestQueryWrapper } from '@/test/mocks/queryClient';
import { EvolutionDisconnectBanner } from '../EvolutionDisconnectBanner';
import { toast } from 'sonner';

/**
 * B2 (12/10/2026, recuperado em 25/11/2026): a faixa de desconexão abria um
 * canal de nome FIXO ('disconnect-banner') e o gerente de conexões abria outro
 * tipo de canal com nome fixo. O `supabase.channel(nome)` devolve o canal
 * existente quando o nome repete, e `.on()` num canal já inscrito lança. Aqui
 * provamos que a faixa usa o hook de canal único e fecha o canal ao desmontar.
 *
 * Refazer 1 (15/10/2026): a faixa refazia a leitura (`fetchStatus`) em QUALQUER
 * evento da tabela — até QR renovado de conexão alheia. Agora o `onChange`
 * filtra por conexão/situação ANTES do refetch, e o `handleReconnect` anuncia o
 * erro lógico da Edge (`{ error: true, message }` com HTTP 200) em vez de um
 * "Reconectando..." mudo. Os testes abaixo provam os dois.
 *
 * A faixa consulta `connection_alert_preferences` (PD-38), por isso o render
 * vai dentro do `TestQueryWrapper` e o mock do client distingue as tabelas.
 */
const h = vi.hoisted(() => ({
  channel: vi.fn(),
  removeChannel: vi.fn(),
  from: vi.fn(),
  invoke: vi.fn(),
  avisoConexao: vi.fn(),
  linhasDesconectadas: [] as Array<{ id: string; instance_id: string; phone_number: string | null; status: string }>,
}));

// Aqui interessa a leitura própria; a leitura conjunta da abertura tem teste em `leiturasAoAbrir`.
vi.mock('@/lib/conexoesAoAbrir', () => ({ conexoesAoAbrir: async () => null }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      if (table === 'connection_alert_preferences') {
        return { select: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) };
      }
      h.from(table);
      return { select: () => ({ eq: async () => ({ data: h.linhasDesconectadas, error: null }) }) };
    },
    channel: (...args: unknown[]) => h.channel(...args),
    removeChannel: (...args: unknown[]) => h.removeChannel(...args),
    functions: { invoke: (...args: unknown[]) => h.invoke(...args) },
  },
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, session: null, profile: null, loading: false }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: (...args: unknown[]) => h.avisoConexao(...args) }));

vi.mock('@/lib/logger', () => ({
  log: { debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

function topicos(): string[] {
  return h.channel.mock.calls.map((call) => call[0] as string);
}

/** Callback de `postgres_changes` registrada pelo hook de canal único. */
function onRealtime(): (payload: unknown) => void {
  const canal = h.channel.mock.results[0].value as { on: ReturnType<typeof vi.fn> };
  return canal.on.mock.calls[0][2] as (payload: unknown) => void;
}

function renderBanner() {
  return render(<EvolutionDisconnectBanner />, { wrapper: TestQueryWrapper });
}

beforeEach(() => {
  h.channel.mockReset();
  h.removeChannel.mockReset();
  h.from.mockReset();
  h.invoke.mockReset();
  h.linhasDesconectadas = [];
  vi.clearAllMocks();
  h.channel.mockImplementation(() => {
    const canal = { on: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn() };
    canal.on.mockReturnValue(canal);
    canal.subscribe.mockReturnValue(canal);
    return canal;
  });
});

describe('EvolutionDisconnectBanner — realtime com tópico único', () => {
  it('não usa mais o tópico fixo "disconnect-banner"', async () => {
    renderBanner();
    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(1));

    expect(h.channel).toHaveBeenCalledTimes(1);
    const topico = topicos()[0];
    expect(topico).toMatch(/^whatsapp-connections-changes:/);
    expect(topico).not.toContain('disconnect-banner');
  });

  it('duas faixas montadas ao mesmo tempo não compartilham o mesmo canal', async () => {
    render(
      <>
        <EvolutionDisconnectBanner />
        <EvolutionDisconnectBanner />
      </>,
      { wrapper: TestQueryWrapper }
    );
    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(2));

    const nomes = topicos();
    expect(nomes).toHaveLength(2);
    expect(new Set(nomes).size).toBe(2);
  });

  it('remove o canal ao desmontar', async () => {
    const { unmount } = renderBanner();
    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(1));
    const canal = h.channel.mock.results[0].value;

    unmount();

    expect(h.removeChannel).toHaveBeenCalledWith(canal);
  });
});

describe('EvolutionDisconnectBanner — refetch filtrado por conexão', () => {
  it('ignora UPDATE de conexão alheia que continua fora de "disconnected"', async () => {
    renderBanner();
    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(1));

    await act(async () => {
      onRealtime()({ eventType: 'UPDATE', new: { id: 'outra', status: 'connected' }, old: { id: 'outra', status: 'connecting' } });
    });

    expect(h.from).toHaveBeenCalledTimes(1);
  });

  it('refaz a leitura quando uma conexão ENTRA em "disconnected"', async () => {
    renderBanner();
    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(1));

    await act(async () => {
      onRealtime()({ eventType: 'UPDATE', new: { id: 'c1', status: 'disconnected' }, old: { id: 'c1', status: 'connected' } });
    });

    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(2));
  });

  it('refaz a leitura quando uma conexão SAI de "disconnected"', async () => {
    renderBanner();
    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(1));

    await act(async () => {
      onRealtime()({ eventType: 'UPDATE', new: { id: 'c1', status: 'connected' }, old: { id: 'c1', status: 'disconnected' } });
    });

    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(2));
  });

  it('ignora DELETE de conexão que não estava na lista exibida', async () => {
    renderBanner();
    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(1));

    await act(async () => {
      onRealtime()({ eventType: 'DELETE', new: {}, old: { id: 'alheia' } });
    });

    expect(h.from).toHaveBeenCalledTimes(1);
  });

  it('não dispara o aviso "conectado" (announce:false — o dono do aviso é o gerente)', async () => {
    renderBanner();
    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(1));

    await act(async () => {
      onRealtime()({ eventType: 'UPDATE', new: { id: 'c1', status: 'connected' }, old: { id: 'c1', status: 'disconnected' } });
    });

    await waitFor(() => expect(h.from).toHaveBeenCalledTimes(2));
    expect(h.avisoConexao).not.toHaveBeenCalled();
  });
});

describe('EvolutionDisconnectBanner — reconnect anuncia o erro real', () => {
  const CONEXAO = { id: 'c1', instance_id: 'inst-1', phone_number: null, status: 'disconnected' };

  async function abrirFaixaComUmaDesconectada() {
    h.linhasDesconectadas = [CONEXAO];
    renderBanner();
    await waitFor(() => expect(screen.queryByText('Reconectar')).not.toBeNull());
  }

  it('erro lógico da Edge (HTTP 200 com error no corpo) vira toast de erro, sem "Reconectando..."', async () => {
    h.invoke.mockResolvedValue({ data: { error: true, message: 'WhatsApp em manutenção até 18h.' }, error: null });
    await abrirFaixaComUmaDesconectada();

    await act(async () => { fireEvent.click(screen.getByText('Reconectar')); });
    await waitFor(() => expect(vi.mocked(toast.error)).toHaveBeenCalled());

    expect(vi.mocked(toast.error)).toHaveBeenCalledWith('WhatsApp em manutenção até 18h.');
    expect(vi.mocked(toast.success)).not.toHaveBeenCalled();
  });

  it('aceite real vira um único "Reconectando...", sem erro junto', async () => {
    h.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    await abrirFaixaComUmaDesconectada();

    await act(async () => { fireEvent.click(screen.getByText('Reconectar')); });
    await waitFor(() => expect(vi.mocked(toast.success)).toHaveBeenCalled());

    expect(vi.mocked(toast.success)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(toast.error)).not.toHaveBeenCalled();
  });

  it('falha de transporte vira toast de erro (nunca silêncio)', async () => {
    h.invoke.mockRejectedValue(new Error('rede caiu'));
    await abrirFaixaComUmaDesconectada();

    await act(async () => { fireEvent.click(screen.getByText('Reconectar')); });
    await waitFor(() => expect(vi.mocked(toast.error)).toHaveBeenCalled());

    expect(vi.mocked(toast.error)).toHaveBeenCalledWith('Erro ao reconectar inst-1');
    expect(vi.mocked(toast.success)).not.toHaveBeenCalled();
  });
});