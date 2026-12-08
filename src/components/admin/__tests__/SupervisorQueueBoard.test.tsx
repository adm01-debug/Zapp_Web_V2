/**
 * SupervisorQueueBoard — fila priorizada do supervisor (porte incompleto da V3).
 *
 * O defeito: `supervisorPriority`, `useSupervisorQueue` e os textos de regra já
 * estavam na V2, mas nenhuma tela os usava — a fila P1–P4 existia só no código.
 * Antes da correção (vermelho): `SupervisorQueueBoard` não existia.
 *
 * Mock só nos hooks de dados: a tela real roda e o teste controla a fila, as
 * opções de agente/fila e as ações. As linhas usam os campos exatos de
 * `SupervisorQueueRow`.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

const h = vi.hoisted(() => ({
  queue: {
    rows: [] as unknown[],
    summary: { critical: 0, high: 0, medium: 0, normal: 0 },
    loading: false,
    error: null as Error | null,
    truncated: false,
    namesUnavailable: false,
    refreshedAt: null as Date | null,
    reload: vi.fn(),
  },
  assignAgent: vi.fn(),
  moveQueue: vi.fn(),
}));

vi.mock('@/hooks/admin/useSupervisorQueue', () => ({ useSupervisorQueue: () => h.queue }));
vi.mock('@/hooks/admin/useSupervisorQueueActions', () => ({
  useSupervisorQueueActions: () => ({ assignAgent: h.assignAgent, moveQueue: h.moveQueue, isPending: false }),
}));
vi.mock('@/hooks/crm/useAgents', () => ({
  useAgents: () => ({ agents: [{ id: 'ag-1', name: 'Ana Souza' }], stats: {}, isLoading: false, error: null, errors: {}, refetch: vi.fn() }),
}));
vi.mock('@/hooks/business/useQueues', () => ({
  useQueues: () => ({ queues: [{ id: 'q-1', name: 'Comercial' }], loading: false, error: null, refetch: vi.fn() }),
}));

import { SupervisorQueueBoard } from '../SupervisorQueueBoard';

/** Conversa aberta no nível informado. */
function linha(over: Record<string, unknown> = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Cliente Alfa',
    phone: '11999998888',
    assigned_to: null,
    queue_id: null,
    ai_priority: null,
    risk_score: null,
    updated_at: new Date().toISOString(),
    conversation_status: 'open',
    agentName: null,
    queueName: null,
    priority: { level: 'critical', label: 'P1 · Crítica', reason: 'Sem atendente há 45 min' },
    ...over,
  };
}

beforeEach(() => {
  h.queue.rows = [];
  h.queue.summary = { critical: 0, high: 0, medium: 0, normal: 0 };
  h.queue.loading = false;
  h.queue.error = null;
  h.queue.truncated = false;
  h.queue.namesUnavailable = false;
  h.queue.reload.mockClear();
  h.assignAgent.mockClear();
  h.moveQueue.mockClear();
});

describe('SupervisorQueueBoard', () => {
  it('lista a conversa com o nível de prioridade, o motivo e o atendente/fila', () => {
    h.queue.rows = [linha({ agentName: 'Ana Souza', queueName: 'Comercial', assigned_to: 'ag-1', queue_id: 'q-1' })];
    h.queue.summary = { critical: 1, high: 0, medium: 0, normal: 0 };

    render(<SupervisorQueueBoard />);

    expect(screen.getByText('P1 · Crítica')).toBeInTheDocument();
    expect(screen.getByText('Cliente Alfa')).toBeInTheDocument();
    expect(screen.getByText('Sem atendente há 45 min')).toBeInTheDocument();
    // O nome também aparece como opção do select de agente — a linha é conferida dentro do `li`.
    const item = screen.getByText('Cliente Alfa').closest('li') as HTMLElement;
    // `Ana Souza` aparece duas vezes no `li`: no texto da linha e no valor do select.
    expect(within(item).getAllByText('Ana Souza').length).toBeGreaterThan(0);
    expect(within(item).getAllByText('Comercial').length).toBeGreaterThan(0);
  });

  it('filtra por nível e usa a contagem da fila inteira no botão', () => {
    h.queue.rows = [
      { id: 'a', name: 'Critica', priority: { level: 'critical', label: 'P1 · Crítica', reason: 'r1' }, agentName: null, queueName: null, phone: '', assigned_to: null, queue_id: null },
      { id: 'b', name: 'Normal', priority: { level: 'normal', label: 'P4 · Normal', reason: 'r2' }, agentName: null, queueName: null, phone: '', assigned_to: null, queue_id: null },
    ];
    // A contagem do botão vem de `summary` (fila inteira), não do filtro atual.
    h.queue.summary = { critical: 3, high: 0, medium: 0, normal: 5 };

    render(<SupervisorQueueBoard />);
    expect(screen.getByText('Critica')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^P4/ }));

    expect(screen.queryByText('Critica')).not.toBeInTheDocument();
    expect(screen.getByText('Normal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^P1/ })).toHaveTextContent('3');
  });

  it('avisa quando o teto de linhas cortou a fila e quando os nomes faltaram', () => {
    h.queue.rows = [linha()];
    h.queue.truncated = true;
    h.queue.namesUnavailable = true;

    render(<SupervisorQueueBoard />);

    expect(screen.getByText(/Há mais conversas na fila do que as listadas/)).toBeInTheDocument();
    expect(screen.getByText(/Nomes de atendentes e filas indisponíveis/)).toBeInTheDocument();
  });

  it('mantém a fila anterior na tela e avisa quando a última atualização falhou', () => {
    h.queue.rows = [linha()];
    h.queue.error = new Error('rede');

    render(<SupervisorQueueBoard />);

    expect(screen.getByRole('alert')).toHaveTextContent(/última atualização da fila falhou/);
    expect(screen.getByText('Cliente Alfa')).toBeInTheDocument();
  });

  it('recarregar chama o reload do hook', async () => {
    h.queue.rows = [linha()];

    render(<SupervisorQueueBoard />);
    fireEvent.click(screen.getByRole('button', { name: 'Recarregar fila de prioridades' }));

    await waitFor(() => expect(h.queue.reload).toHaveBeenCalledTimes(1));
  });

  it('mostra as regras de prioridade da fonte única', () => {
    h.queue.rows = [linha()];

    render(<SupervisorQueueBoard />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver regras de prioridade' }));

    expect(screen.getByText(/P1 Crítica → sem atendente há 30 min ou mais/)).toBeInTheDocument();
  });
});
