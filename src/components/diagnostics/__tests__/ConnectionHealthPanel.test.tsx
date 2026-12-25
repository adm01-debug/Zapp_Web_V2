import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';

const mockInvoke = vi.hoisted(() => vi.fn());
const mockChannel = vi.hoisted(() => vi.fn());
const mockRemoveChannel = vi.hoisted(() => vi.fn());
const mockFrom = vi.hoisted(() => vi.fn());

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: mockFrom,
    functions: { invoke: mockInvoke },
    channel: mockChannel.mockReturnValue({ on: vi.fn().mockReturnThis(), subscribe: vi.fn() }),
    removeChannel: mockRemoveChannel,
    auth: {
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    },
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return {
    ...actual,
    motion: { div: ({ children, ...props }: { children?: import("react").ReactNode } & Record<string, unknown>) => <div {...props}>{children}</div> },
      AnimatePresence: ({ children }: { children?: import("react").ReactNode }) => children,
      useReducedMotion: vi.fn(() => null),
  };
});

import { ConnectionHealthPanel } from '@/components/diagnostics/ConnectionHealthPanel';
import { toast } from 'sonner';

/** O disparo manual passa por confirmação: abre o diálogo e confirma. */
async function confirmarHealthCheck() {
  fireEvent.click(screen.getByText('Executar Health Check'));
  fireEvent.click(await screen.findByText('Verificar agora'));
}

describe('ConnectionHealthPanel', () => {
  afterEach(() => vi.useRealTimers());
  beforeEach(() => {
    vi.clearAllMocks();
    mockFrom.mockImplementation(() => {
      const response = Promise.resolve({ data: [], error: null });
      const query = Object.assign(response, { limit: vi.fn(() => query), abortSignal: vi.fn(() => query) });
      return { select: vi.fn(() => ({ order: vi.fn(() => query) })) };
    });
  });

  it('renders summary cards', async () => {
    render(<ConnectionHealthPanel />);
    await waitFor(() => {
      expect(screen.getByText('Conexões Saudáveis')).toBeInTheDocument();
      expect(screen.getByText('Tempo Médio')).toBeInTheDocument();
    });
  });

  it('shows 0/0 when no connections', async () => {
    render(<ConnectionHealthPanel />);
    await waitFor(() => expect(screen.getByText('0/0')).toBeInTheDocument());
  });

  it('shows empty log message', async () => {
    render(<ConnectionHealthPanel />);
    await waitFor(() => expect(screen.getByText(/Nenhum health check registrado/)).toBeInTheDocument());
  });

  it('shows empty reconnection log message', async () => {
    render(<ConnectionHealthPanel />);
    await waitFor(() => expect(screen.getByText(/Nenhuma tentativa de reconexão registrada/)).toBeInTheDocument());
  });

  it('renders reconnection attempts with connection label', async () => {
    mockFrom.mockImplementation((table: string) => {
      const rows =
        table === 'whatsapp_connections'
          ? [{ id: 'conn-1', instance_id: 'inst-1', status: 'connected', phone_number: '5511999999999', last_health_check: null, health_status: 'healthy', health_response_ms: 100 }]
          : table === 'reconnection_logs'
          ? [{ id: 'r1', connection_id: 'conn-1', attempt: 2, result: 'failure', reason: null, created_at: '2026-01-01T00:00:00Z' }]
          : [];
      const response = Promise.resolve({ data: rows, error: null });
      const query = Object.assign(response, { limit: vi.fn(() => query), abortSignal: vi.fn(() => query) });
      return { select: vi.fn(() => ({ order: vi.fn(() => query) })) };
    });
    render(<ConnectionHealthPanel />);
    await waitFor(() => expect(screen.getByText('Falha')).toBeInTheDocument());
    expect(screen.getByText('Tentativa 2')).toBeInTheDocument();
    expect(screen.getAllByText('5511999999999').length).toBeGreaterThan(0);
  });

  it('calls edge function on button click', async () => {
    mockInvoke.mockResolvedValue({ data: { connections: [] }, error: null });
    render(<ConnectionHealthPanel />);
    await waitFor(() => expect(screen.getByText('Executar Health Check')).toBeInTheDocument());
    await confirmarHealthCheck();
    await waitFor(() => { expect(mockInvoke).toHaveBeenCalledWith('connection-health-check'); expect(toast.success).toHaveBeenCalled(); });
  });

  it('só dispara depois da confirmação: cancelar não invoca a Edge', async () => {
    render(<ConnectionHealthPanel />);
    await waitFor(() => expect(screen.getByText('Executar Health Check')).toBeInTheDocument());

    fireEvent.click(screen.getByText('Executar Health Check'));
    fireEvent.click(await screen.findByText('Cancelar'));

    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('limita o disparo manual a 1 por minuto (a sonda manda e-mail de alerta)', async () => {
    mockInvoke.mockResolvedValue({ data: { connections: [] }, error: null });
    render(<ConnectionHealthPanel />);
    await waitFor(() => expect(screen.getByText('Executar Health Check')).toBeInTheDocument());

    await confirmarHealthCheck();
    await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(1));

    await confirmarHealthCheck();

    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalledWith(expect.stringContaining('Aguarde'));
  });

  it('shows error on failed health check', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('fail') });
    render(<ConnectionHealthPanel />);
    await waitFor(() => expect(screen.getByText('Executar Health Check')).toBeInTheDocument());
    await confirmarHealthCheck();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro ao executar health check'));
  });

  it('refreshes all three queries without relying on unpublished health logs', async () => {
    vi.useFakeTimers();
    render(<ConnectionHealthPanel />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(mockFrom).toHaveBeenCalledTimes(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(mockFrom).toHaveBeenCalledTimes(6);
    expect(mockChannel).not.toHaveBeenCalled();
    expect(mockInvoke).not.toHaveBeenCalled();
  });
  it('stops queries on unmount', async () => {
    vi.useFakeTimers();
    const { unmount } = render(<ConnectionHealthPanel />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    unmount();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(mockFrom).toHaveBeenCalledTimes(3);
  });
});
