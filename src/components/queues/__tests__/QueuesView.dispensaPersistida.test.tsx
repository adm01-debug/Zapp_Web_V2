/**
 * FILA-PER — a dispensa do alerta de fila deixou de ser `useState` (QueuesView) e passou a
 * viver em `public.queue_alert_dismissals` com o valor medido no momento.
 *
 * Duas provas que o estado local nao dava:
 * 1. com dispensa gravada, o alerta nao aparece e o historico mostra quem dispensou;
 * 2. quando a fila PIORA em relacao ao valor dispensado, o alerta volta (dispensar pela chave,
 *    sem o valor, silenciaria a fila para sempre).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockQueues = [
  { id: 'q1', name: 'Suporte', color: '#3B82F6', is_active: true, max_wait_time_minutes: 30, priority: 1, description: null, created_at: '', updated_at: '' },
];

const mockGoals = [
  { id: 'g1', queue_id: 'q1', max_waiting_contacts: 10, max_avg_wait_minutes: 15, min_assignment_rate: 80, max_messages_pending: 50, alerts_enabled: true },
];

// A RPC mede 15 contatos aguardando (limite 10) — alerta ativo.
const mockMetrics = vi.hoisted(() => [
  {
    queue_id: 'q1',
    queue_name: 'Suporte',
    coverage: 'completa',
    contacts_open: 15,
    waiting_contacts: 15,
    avg_wait_minutes: null,
    assignment_rate: null,
    received_contacts: 20,
    assigned_contacts: 4,
    messages_pending: null,
  },
]);

// Dispensa gravada: o valor dispensado e definido por teste.
const dismissalsState = vi.hoisted(() => ({ current: [] as unknown[] }));

function contactsCountBuilder() {
  const builder = {
    eq: vi.fn(() => builder),
    is: vi.fn(() => builder),
    not: vi.fn(() => Promise.resolve({ count: 0, error: null })),
  };
  return builder;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: vi.fn().mockReturnValue({ on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnValue({ unsubscribe: vi.fn() }) }),
    removeChannel: vi.fn(),
    rpc: vi.fn().mockResolvedValue({ data: mockMetrics, error: null }),
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'queues') {
        return { select: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: mockQueues, error: null }) }) };
      }
      if (table === 'queue_members') return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
      if (table === 'queue_goals') return { select: vi.fn().mockResolvedValue({ data: mockGoals, error: null }) };
      if (table === 'contacts') return { select: vi.fn(() => contactsCountBuilder()) };
      if (table === 'queue_alert_dismissals') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue({ data: dismissalsState.current, error: null }),
            }),
          }),
        };
      }
      return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
    }),
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
  getLogger: () => ({ error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() }),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));
vi.mock('@/components/effects/AuroraBorealis', () => ({ AuroraBorealis: () => null }));
vi.mock('@/components/dashboard/FloatingParticles', () => ({ FloatingParticles: () => null }));
vi.mock('@/components/queues/CreateQueueDialog', () => ({ CreateQueueDialog: () => null }));
vi.mock('@/components/queues/AddMemberDialog', () => ({ AddMemberDialog: () => null }));
vi.mock('@/components/queues/QueueGoalsDialog', () => ({ QueueGoalsDialog: () => null }));

import { QueuesView } from '@/components/queues/QueuesView';
import { dispensaCobreAlerta } from '@/hooks/queues/useQueueAlertDismissals';

function dispensa(dismissedValue: number) {
  return {
    id: 'd1',
    queue_id: 'q1',
    alert_type: 'waiting_contacts',
    dismissed_value: dismissedValue,
    threshold_value: 10,
    severity: 'warning',
    dismissed_profile_id: 'p1',
    dismissed_at: '2026-12-13T12:00:00.000Z',
    profiles: { name: 'Ana' },
  };
}

describe('QueuesView — dispensa de alerta persistida (FILA-PER)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dismissalsState.current = [];
  });

  it('dispensa no mesmo valor esconde o alerta e aparece no historico com autor', async () => {
    dismissalsState.current = [dispensa(15)];

    render(<MemoryRouter><QueuesView /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getByText('Alertas dispensados (1)')).toBeInTheDocument();
    });
    expect(screen.queryByText('15 contatos aguardando atendimento')).not.toBeInTheDocument();
    expect(screen.getByText(/por Ana/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reexibir alerta da fila Suporte/ })).toBeInTheDocument();
  });

  it('quando a fila piora, o alerta dispensado volta', async () => {
    // Dispensado com 10 aguardando; agora a RPC mede 15 -> piorou.
    dismissalsState.current = [dispensa(10)];

    render(<MemoryRouter><QueuesView /></MemoryRouter>);

    await waitFor(() => {
      expect(screen.getByText('15 contatos aguardando atendimento')).toBeInTheDocument();
    });
    expect(screen.getByText('Alertas Ativos (1)')).toBeInTheDocument();
  });

  it('regra de cobertura: sobe piora se passar do dispensado; cair (taxa) piora se ficar abaixo', () => {
    expect(dispensaCobreAlerta({ dismissed_value: 15 }, 'waiting_contacts', 15)).toBe(true);
    expect(dispensaCobreAlerta({ dismissed_value: 15 }, 'waiting_contacts', 16)).toBe(false);
    expect(dispensaCobreAlerta({ dismissed_value: 80 }, 'assignment_rate', 80)).toBe(true);
    expect(dispensaCobreAlerta({ dismissed_value: 80 }, 'assignment_rate', 70)).toBe(false);
  });
});