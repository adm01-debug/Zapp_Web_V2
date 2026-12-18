/**
 * FILA-PER — o alerta dispensado não pode voltar no recarregamento.
 *
 * Antes: dispensar morava em `useState<Set<string>>`; ao recarregar a tela o alerta reaparecia e não
 * havia histórico. Aqui a dispensa vem do banco e a tela mostra o que foi dispensado com a opção de
 * reexibir. Alerta que PIORA (era atenção, virou crítico) volta a aparecer sozinho.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockQueues = [
  { id: 'q1', name: 'Suporte', color: '#3B82F6', is_active: true, max_wait_time_minutes: 30, priority: 1, description: null, created_at: '', updated_at: '' },
];

const mockGoals = [
  { id: 'g1', queue_id: 'q1', max_waiting_contacts: 10, max_avg_wait_minutes: 15, min_assignment_rate: 80, max_messages_pending: 50, alerts_enabled: true },
];

// 15 contatos para meta 10 = 150% da meta -> severidade "critica".
// 40% de atribuicao para minimo 80% = 50% da meta -> severidade "atencao" (warning).
const mockMetrics = vi.hoisted(() => [
  {
    queue_id: 'q1',
    queue_name: 'Suporte',
    coverage: 'completa',
    contacts_open: 15,
    waiting_contacts: 15,
    avg_wait_minutes: null,
    assignment_rate: 40,
    received_contacts: 20,
    assigned_contacts: 8,
    messages_pending: null,
  },
]);

// Dispensa gravada ANTES do recarregamento: "atencao" na taxa de atribuicao.
const dismissals = vi.hoisted(() => [
  { id: 'd1', queue_id: 'q1', alert_type: 'assignment_rate', kind: 'dismiss', severity: 'warning', metric_value: 40, created_at: '2026-12-12T10:00:00Z' },
]);

const insertSpy = vi.hoisted(() => vi.fn().mockResolvedValue({ error: null }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'u1' } } }) },
    channel: vi.fn().mockReturnValue({ on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnValue({ unsubscribe: vi.fn() }) }),
    removeChannel: vi.fn(),
    rpc: vi.fn().mockResolvedValue({ data: mockMetrics, error: null }),
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'queues') {
        return { select: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: mockQueues, error: null }) }) };
      }
      if (table === 'queue_members') {
        return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
      }
      if (table === 'queue_goals') {
        return { select: vi.fn().mockResolvedValue({ data: mockGoals, error: null }) };
      }
      if (table === 'queue_alert_dismissals') {
        return {
          // O hook encadeia `.select().order()` e o builder precisa continuar "thenable".
          select: vi.fn(() => {
            const consulta = {
              order: vi.fn(() => consulta),
              then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: dismissals, error: null }).then(ok),
            };
            return consulta;
          }),
          insert: insertSpy,
        };
      }
      if (table === 'contacts') {
        return { select: vi.fn(() => ({ eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), not: vi.fn().mockResolvedValue({ count: 0, error: null }) })) };
      }
      return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
    }),
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
  getLogger: () => ({ error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() }),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn() })),
}));

vi.mock('@/components/effects/AuroraBorealis', () => ({ AuroraBorealis: () => null }));
vi.mock('@/components/dashboard/FloatingParticles', () => ({ FloatingParticles: () => null }));
vi.mock('@/components/queues/CreateQueueDialog', () => ({ CreateQueueDialog: () => null }));
vi.mock('@/components/queues/AddMemberDialog', () => ({ AddMemberDialog: () => null }));
vi.mock('@/components/queues/QueueGoalsDialog', () => ({ QueueGoalsDialog: () => null }));

import { QueuesView } from '@/components/queues/QueuesView';

describe('QueuesView — dispensa de alerta persistida (FILA-PER)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('alerta dispensado antes do recarregamento continua escondido e aparece a opção de reexibir', async () => {
    render(
      <MemoryRouter>
        <QueuesView />
      </MemoryRouter>
    );

    // A dispensa vem do banco ("atencao" na taxa) e o valor nao piorou: o alerta segue escondido.
    await waitFor(() => expect(screen.getByTestId('filaper-dispensados')).toBeInTheDocument());
    expect(screen.getByTestId('filaper-dispensados')).toHaveTextContent('1 alerta(s) dispensado(s)');
    expect(screen.queryByText('Taxa de atribuição em 40% (mínimo 80%)')).not.toBeInTheDocument();
    // O outro alerta, não dispensado, segue visível.
    expect(screen.getByText('15 contatos aguardando atendimento')).toBeInTheDocument();
  });

  it('dispensar grava no banco, não só no estado da tela', async () => {
    render(
      <MemoryRouter>
        <QueuesView />
      </MemoryRouter>
    );

    fireEvent.click(
      await screen.findByRole('button', { name: 'Dispensar alerta da fila Suporte: contatos aguardando' }),
    );

    await waitFor(() => {
      // O hook grava uma lista de linhas (uma por evento) — o insert recebe o array.
      expect(insertSpy).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({
        queue_id: 'q1',
        alert_type: 'waiting_contacts',
        kind: 'dismiss',
        severity: 'critical',
        metric_value: 15,
        threshold_value: 10,
        // `profile_id` e DEFAULT current_profile_id() no banco (migration 20261213150000).
      })]));
    });
  });

  it('reexibir grava a reexibição e mantém o histórico', async () => {
    render(
      <MemoryRouter>
        <QueuesView />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Reexibir' }));

    await waitFor(() => {
      expect(insertSpy).toHaveBeenCalledWith(expect.arrayContaining([
        expect.objectContaining({ kind: 'restore', alert_type: 'assignment_rate', queue_id: 'q1' }),
      ]));
    });
  });
});
