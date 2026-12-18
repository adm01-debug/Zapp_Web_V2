/**
 * FILA-PER — a dispensa de alerta de fila passa a viver em `public.queue_alert_dismissals`.
 *
 * Prova do defeito (vermelho antes, verde depois): a dispensa era `useState<Set<string>>` em
 * `QueuesView` (linha 62 antes desta entrega), então bastava recarregar a tela para o alerta
 * voltar e não havia histórico nenhum. Aqui a tela nasce com uma dispensa JÁ GRAVADA no banco —
 * o equivalente a recarregar depois de dispensar — e o alerta tem de continuar fora.
 *
 * Regra de negócio conferida: dispensa de "Atenção" (`warning`) NÃO cobre o mesmo alerta quando
 * ele vira "Crítico" (`critical`).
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

/** `waiting_contacts` é a única métrica medida: 8 de limite 10 = faixa 75 % = "Atenção". */
const estado = vi.hoisted(() => ({
  aguardando: 8 as number,
  dispensas: [] as Record<string, unknown>[],
  erroDeLeitura: null as { message: string; code?: string } | null,
  inseridos: [] as Record<string, unknown>[],
}));

const mockMetrics = vi.hoisted(() => () => ([
  {
    queue_id: 'q1',
    queue_name: 'Suporte',
    coverage: 'completa',
    contacts_open: 8,
    waiting_contacts: estado.aguardando,
    avg_wait_minutes: null,
    assignment_rate: null,
    received_contacts: null,
    assigned_contacts: null,
    messages_pending: null,
  },
]));

function dispensasBuilder() {
  const consulta = {
    select: vi.fn(() => consulta),
<<<<<<< HEAD
    order: vi.fn(() => consulta),
    // O hook encadeia `.order(...).limit(500)`; o objeto precisa continuar "thenable" até o fim.
    limit: vi.fn(() => Promise.resolve({ data: estado.dispensas, error: estado.erroDeLeitura })),
    then: (ok: (v: unknown) => unknown) =>
      Promise.resolve({ data: estado.dispensas, error: estado.erroDeLeitura }).then(ok),
    insert: vi.fn((entrada: Record<string, unknown> | Record<string, unknown>[]) => {
      // O hook grava uma linha por dispensa; o builder aceita linha solta.
      const linhas = Array.isArray(entrada) ? entrada : [entrada];
=======
    order: vi.fn(() => Promise.resolve({ data: estado.dispensas, error: estado.erroDeLeitura })),
    insert: vi.fn((linhas: Record<string, unknown>[]) => {
>>>>>>> origin/copilot/chore-resgate-features-261217
      estado.inseridos.push(...linhas);
      // Append-only de verdade: o que foi gravado passa a voltar na leitura seguinte.
      estado.dispensas = [...linhas.map(l => ({ ...l, created_at: new Date().toISOString() })), ...estado.dispensas];
      return Promise.resolve({ error: null });
    }),
  };
  return consulta;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: vi.fn().mockReturnValue({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnValue({ unsubscribe: vi.fn() }),
    }),
    removeChannel: vi.fn(),
<<<<<<< HEAD
    auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'profile-1' } }, error: null })) },
    rpc: vi.fn().mockImplementation((fn: string) => Promise.resolve({
      // PM-02: as métricas reais vêm de `rpc_queue_goal_metrics`; `inbox_wait_summary` é outra leitura.
      data: fn === 'rpc_queue_goal_metrics' ? mockMetrics() : [],
      error: null,
    })),
=======
    rpc: vi.fn().mockImplementation(() => Promise.resolve({ data: mockMetrics(), error: null })),
>>>>>>> origin/copilot/chore-resgate-features-261217
    from: vi.fn().mockImplementation((table: string) => {
      if (table === 'queues') {
        return { select: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: mockQueues, error: null }) }) };
      }
      if (table === 'queue_members') return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
      if (table === 'queue_goals') return { select: vi.fn().mockResolvedValue({ data: mockGoals, error: null }) };
      if (table === 'queue_alert_dismissals') return dispensasBuilder();
      if (table === 'contacts') {
        const builder: Record<string, unknown> = {};
        builder.eq = vi.fn(() => builder);
        builder.is = vi.fn(() => builder);
        builder.not = vi.fn(() => Promise.resolve({ count: 0, error: null }));
        return { select: vi.fn(() => builder) };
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

function renderizar() {
  return render(
    <MemoryRouter>
      <QueuesView />
    </MemoryRouter>
  );
}

describe('QueuesView — dispensa de alerta persistida (FILA-PER)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    estado.aguardando = 8;
    estado.dispensas = [];
    estado.erroDeLeitura = null;
    estado.inseridos = [];
  });

  it('alerta já dispensado no banco não volta ao recarregar a tela', async () => {
    estado.dispensas = [
      { queue_id: 'q1', alert_type: 'waiting_contacts', kind: 'dismiss', severity: 'warning', created_at: '2026-12-17T03:00:00Z' },
    ];

    renderizar();

    await waitFor(() => {
      expect(screen.getByText('1 alerta(s) dispensado(s) por você')).toBeInTheDocument();
    });
    expect(screen.queryByText('8 contatos aguardando atendimento')).not.toBeInTheDocument();
    expect(screen.queryByText(/Alertas Ativos/)).not.toBeInTheDocument();
  });

  it('dispensa de "Atenção" não cobre o mesmo alerta quando ele vira "Crítico"', async () => {
    // 15 de limite 10 = faixa 100 % = crítico. A dispensa gravada era de `warning`.
    estado.aguardando = 15;
    estado.dispensas = [
      { queue_id: 'q1', alert_type: 'waiting_contacts', kind: 'dismiss', severity: 'warning', created_at: '2026-12-17T03:00:00Z' },
    ];

    renderizar();

    await waitFor(() => {
      expect(screen.getByText('15 contatos aguardando atendimento')).toBeInTheDocument();
    });
    expect(screen.getByText('Alertas Ativos (1)')).toBeInTheDocument();
  });

  it('dispensa de "Crítico" cobre o alerta em qualquer faixa', async () => {
    estado.aguardando = 15;
    estado.dispensas = [
      { queue_id: 'q1', alert_type: 'waiting_contacts', kind: 'dismiss', severity: 'critical', created_at: '2026-12-17T03:00:00Z' },
    ];

    renderizar();

    await waitFor(() => {
      expect(screen.getByText('1 alerta(s) dispensado(s) por você')).toBeInTheDocument();
    });
    expect(screen.queryByText('15 contatos aguardando atendimento')).not.toBeInTheDocument();
  });

  it('o botão Dispensar grava a linha na tabela, com métrica e limite medidos', async () => {
    renderizar();

    const botao = await screen.findByRole('button', { name: /^Dispensar alerta / });
    fireEvent.click(botao);

    await waitFor(() => {
      expect(estado.inseridos).toHaveLength(1);
    });
    expect(estado.inseridos[0]).toEqual({
      queue_id: 'q1',
      alert_type: 'waiting_contacts',
      kind: 'dismiss',
      severity: 'warning',
      metric_value: 8,
      threshold_value: 10,
<<<<<<< HEAD
      // O autor da dispensa é o usuário logado; a coluna é NOT NULL e a RLS confere o mesmo id.
      profile_id: 'profile-1',
    });
=======
    });
    // Nada de `profile_id` no insert: quem decide é o default/gatilho do banco.
    expect(Object.keys(estado.inseridos[0])).not.toContain('profile_id');
>>>>>>> origin/copilot/chore-resgate-features-261217
    await waitFor(() => {
      expect(screen.queryByText('8 contatos aguardando atendimento')).not.toBeInTheDocument();
    });
  });

  it('Reexibir grava o evento restore e o alerta volta', async () => {
    estado.dispensas = [
      { queue_id: 'q1', alert_type: 'waiting_contacts', kind: 'dismiss', severity: 'warning', created_at: '2026-12-17T03:00:00Z' },
    ];

    renderizar();

    const botao = await screen.findByRole('button', { name: 'Reexibir' });
    fireEvent.click(botao);

    await waitFor(() => {
      expect(estado.inseridos).toHaveLength(1);
    });
    expect(estado.inseridos[0]).toMatchObject({ queue_id: 'q1', alert_type: 'waiting_contacts', kind: 'restore' });
    await waitFor(() => {
      expect(screen.getByText('8 contatos aguardando atendimento')).toBeInTheDocument();
    });
  });

  it('histórico indisponível não esconde alerta: a tela avisa e o alerta continua visível', async () => {
    estado.erroDeLeitura = { message: 'relation "public.queue_alert_dismissals" does not exist', code: '42P01' };

    renderizar();

    await waitFor(() => {
      expect(screen.getByText('8 contatos aguardando atendimento')).toBeInTheDocument();
    });
    expect(screen.getByText(/Histórico de dispensa indisponível/)).toBeInTheDocument();
  });
});
