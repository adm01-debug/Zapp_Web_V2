import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SupervisorCopilot } from '../SupervisorCopilot';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

/**
 * IA-079 — falha de leitura das métricas ou resposta vazia/erro da IA aparece
 * como ERRO (texto destrutivo + toast), nunca como insight neutro apoiado em
 * zeros ou num texto genérico.
 */
const { tableResults } = vi.hoisted(() => ({
  tableResults: {} as Record<string, unknown>,
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

vi.mock('@/integrations/supabase/client', () => {
  const makeBuilder = (result: unknown) => {
    const self: Record<string, unknown> = {};
    self.select = () => self;
    self.eq = () => self;
    self.gte = () => self;
    self.limit = () => self;
    self.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve);
    return self;
  };
  return {
    supabase: {
      from: vi.fn((table: string) => makeBuilder(tableResults[table])),
      rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
      functions: { invoke: vi.fn() },
      auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
    },
  };
});

const PERGUNTA = 'Quais filas estão em risco de SLA?';

describe('SupervisorCopilot — erros não viram resposta neutra (IA-079)', () => {
  beforeEach(() => {
    vi.mocked(supabase.functions.invoke).mockReset();
    vi.mocked(toast.error).mockClear();
    tableResults.queues = { data: [{ id: 'q1', name: 'Vendas' }], error: null };
    tableResults.profiles = { data: [{ id: 'p1', name: 'Ana', role: 'agent', is_active: true }], error: null };
    tableResults.messages = { count: 42, error: null };
  });

  it('falha ao ler as métricas: a IA não é chamada e aparece o erro', async () => {
    tableResults.queues = { data: null, error: { message: 'x' } };
    render(<SupervisorCopilot />);
    fireEvent.click(screen.getByText(PERGUNTA));

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Não foi possível ler as métricas do período');
    expect(alerta.className).toContain('text-destructive');
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('erro do ai-proxy aparece como erro, não como "Não foi possível processar"', async () => {
    vi.mocked(supabase.functions.invoke).mockResolvedValue({ data: null, error: new Error('x') } as never);
    render(<SupervisorCopilot />);
    fireEvent.click(screen.getByText(PERGUNTA));

    expect(await screen.findByRole('alert')).toHaveTextContent('A IA não respondeu. Tente novamente.');
    expect(screen.queryByText('Não foi possível processar sua pergunta.')).not.toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith('A IA não respondeu. Tente novamente.');
  });

  it('resposta 200 sem conteúdo é erro', async () => {
    vi.mocked(supabase.functions.invoke).mockResolvedValue({ data: { content: '' }, error: null } as never);
    render(<SupervisorCopilot />);
    fireEvent.click(screen.getByText(PERGUNTA));

    expect(await screen.findByRole('alert')).toHaveTextContent('A IA não devolveu resposta');
  });

  it('resposta válida continua como insight normal (sem alerta)', async () => {
    vi.mocked(supabase.functions.invoke).mockResolvedValue({ data: { content: 'Tudo certo' }, error: null } as never);
    render(<SupervisorCopilot />);
    fireEvent.click(screen.getByText(PERGUNTA));

    await waitFor(() => expect(screen.getByText('Tudo certo')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
