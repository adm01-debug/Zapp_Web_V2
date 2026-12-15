import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

interface GoalRow {
  id: string;
  goal_type: string;
  daily_target: number;
  weekly_target: number;
  monthly_target: number;
  profile_id: string | null;
  queue_id: string | null;
  is_active: boolean;
}

interface NotificationRow {
  user_id: string;
  title: string;
  message: string;
  type: string;
  metadata: {
    goal_id: string;
    goal_type: string;
    period: string;
    current: number;
    target: number;
  };
}

// Estado compartilhado com o cliente Supabase mockado (vi.mock é hoisted).
const h = vi.hoisted(() => ({
  state: {
    goals: [] as GoalRow[],
    // `answeredTodayCount` da RPC dashboard_kpi (conversas respondidas, DASH-054).
    contactsCount: 0,
    // Linhas de `conversation_closures` do perfil no período (DASH-053).
    closuresCount: 0,
    rpcArgs: [] as Array<{ fn: string; args: Record<string, unknown> }>,
    inserts: [] as NotificationRow[][],
    progressQueries: 0,
  },
}));

vi.mock('@/integrations/supabase/client', () => {
  // Builder "thenable": encadeia eq/gte/lte/or/select e resolve por tabela,
  // permitindo devolver contagens distintas para cada filtro aplicado.
  class Builder {
    private filters: Array<[string, unknown]> = [];
    constructor(private table: string) {}

    select() { return this; }
    eq(col: string, val: unknown) { this.filters.push([col, val]); return this; }
    not() { return this; }
    gte() { return this; }
    lte() { return this; }
    or() { return this; }

    insert(rows: NotificationRow[]) { h.state.inserts.push(rows); return Promise.resolve({ error: null }); }
    maybeSingle() { return Promise.resolve(this.result()); }

    private result(): { data?: unknown; count?: number; error: unknown } {
      const s = h.state;
      switch (this.table) {
        case 'profiles':
          return { data: { id: 'p1' }, error: null };
        case 'goals_configurations':
          return { data: s.goals, error: null };
        case 'agent_stats':
          return { data: null, error: null };
        case 'conversation_closures': {
          s.progressQueries += 1;
          const doPerfil = this.filters.some(([c, v]) => c === 'closed_by' && v === 'p1');
          return { count: doPerfil ? s.closuresCount : 0, error: null };
        }
        case 'notifications':
          return { data: null, error: null };
        default:
          return { data: [], error: null };
      }
    }

    then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
      return Promise.resolve(this.result()).then(resolve, reject);
    }
  }

  return {
    supabase: {
      from: (table: string) => new Builder(table),
      rpc: (fn: string, args: Record<string, unknown>) => {
        h.state.progressQueries += 1;
        h.state.rpcArgs.push({ fn, args });
        return Promise.resolve({ data: { answeredTodayCount: h.state.contactsCount }, error: null });
      },
      auth: {
        onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
        getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      },
    },
  };
});

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));

vi.mock('@/hooks/system/useNotificationSettings', () => ({
  useNotificationSettings: () => ({
    settings: { soundEnabled: false, browserNotifications: false },
    isQuietHours: () => false,
  }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/utils/notificationSounds', () => ({
  playNotificationSound: vi.fn(),
  showBrowserNotification: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
  getLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

import { useGoalNotifications } from '@/hooks/analytics/useGoalNotifications';
import { log } from '@/lib/logger';

function goal(overrides: Partial<GoalRow>): GoalRow {
  return {
    id: 'g1',
    goal_type: 'contacts_handled',
    daily_target: 0,
    weekly_target: 0,
    monthly_target: 0,
    profile_id: 'p1',
    queue_id: null,
    is_active: true,
    ...overrides,
  };
}

describe('useGoalNotifications — metas configuráveis da UI (contacts_handled / resolution_rate)', () => {
  beforeEach(() => {
    h.state.goals = [];
    h.state.contactsCount = 0;
    h.state.closuresCount = 0;
    h.state.rpcArgs = [];
    h.state.inserts = [];
    h.state.progressQueries = 0;
    vi.clearAllMocks();
  });

  it('cria notificação quando a meta de contatos atendidos é atingida (R2-MOD-063)', async () => {
    h.state.goals = [goal({ id: 'g-contacts', goal_type: 'contacts_handled', daily_target: 10 })];
    h.state.contactsCount = 12; // 12 >= 10

    const { unmount } = renderHook(() => useGoalNotifications());

    await waitFor(() => expect(h.state.inserts.length).toBe(1));
    unmount();

    const [payload] = h.state.inserts[0];
    expect(payload.type).toBe('goal');
    expect(payload.metadata.goal_type).toBe('contacts_handled');
    expect(payload.metadata.period).toBe('daily');
    expect(payload.metadata.current).toBe(12);
    expect(payload.metadata.target).toBe(10);
    // DASH-054: o atendimento vem da mesma RPC do painel, com o perfil e o recorte do dia.
    expect(h.state.rpcArgs[0]).toMatchObject({ fn: 'dashboard_kpi', args: { p_agent: 'p1' } });
    expect(typeof h.state.rpcArgs[0].args.p_from).toBe('string');
    expect(typeof h.state.rpcArgs[0].args.p_until).toBe('string');
  });

  it('cria notificação quando a meta de taxa de resolução é atingida, sem análise de IA (R2-MOD-063)', async () => {
    h.state.goals = [goal({ id: 'g-resolution', goal_type: 'resolution_rate', daily_target: 80 })];
    h.state.contactsCount = 10; // 10 atendimentos no período
    h.state.closuresCount = 8; // 8 encerramentos do perfil -> 80%

    const { unmount } = renderHook(() => useGoalNotifications());

    await waitFor(() => expect(h.state.inserts.length).toBe(1));
    unmount();

    const [payload] = h.state.inserts[0];
    expect(payload.metadata.goal_type).toBe('resolution_rate');
    expect(payload.metadata.current).toBe(80);
    expect(payload.metadata.target).toBe(80);
  });

  it('sem atendimento no período a taxa não é anunciada (0/0 não é 0% cumprido)', async () => {
    h.state.goals = [goal({ id: 'g-resolution', goal_type: 'resolution_rate', daily_target: 80 })];
    h.state.contactsCount = 0; // 0/0: sem denominador
    h.state.closuresCount = 0;

    const { unmount } = renderHook(() => useGoalNotifications());

    await waitFor(() => expect(h.state.progressQueries).toBeGreaterThanOrEqual(1));
    expect(h.state.inserts.length).toBe(0);
    unmount();
  });

  it('DASH-053: taxa com mais encerramentos que atendimentos fica em 100%, igual ao painel', async () => {
    h.state.goals = [goal({ id: 'g-resolution', goal_type: 'resolution_rate', daily_target: 100 })];
    h.state.contactsCount = 2;
    h.state.closuresCount = 3;

    const { unmount } = renderHook(() => useGoalNotifications());

    await waitFor(() => expect(h.state.inserts.length).toBe(1));
    unmount();
    expect(h.state.inserts[0][0].metadata.current).toBe(100);
  });

  it('não cria notificação quando a meta de contatos não é atingida', async () => {
    h.state.goals = [goal({ id: 'g-contacts', goal_type: 'contacts_handled', daily_target: 10 })];
    h.state.contactsCount = 3; // 3 < 10

    const { unmount } = renderHook(() => useGoalNotifications());

    await waitFor(() => expect(h.state.progressQueries).toBeGreaterThan(0));
    expect(h.state.inserts.length).toBe(0);
    unmount();
  });

  it('não trata tipo desconhecido como progresso zero silencioso', async () => {
    h.state.goals = [goal({ id: 'g-unknown', goal_type: 'campaigns_created', daily_target: 1 })];

    const { unmount } = renderHook(() => useGoalNotifications());

    await waitFor(() => expect(log.warn).toHaveBeenCalled());
    unmount();
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('campaigns_created'));
    expect(h.state.inserts.length).toBe(0);
  });

  it('P1-7: contatos atendidos e taxa de resolução no mesmo período dividem a contagem do total', async () => {
    h.state.goals = [
      goal({ id: 'g-contacts', goal_type: 'contacts_handled', daily_target: 100 }),
      goal({ id: 'g-resolution', goal_type: 'resolution_rate', daily_target: 100 }),
      // meta global do mesmo tipo: também reaproveita
      goal({ id: 'g-contacts-global', goal_type: 'contacts_handled', daily_target: 200, profile_id: null }),
    ];
    h.state.contactsCount = 10;
    h.state.closuresCount = 5;

    const { unmount } = renderHook(() => useGoalNotifications());

    await waitFor(() => expect(h.state.progressQueries).toBeGreaterThanOrEqual(2));
    await new Promise((r) => setTimeout(r, 20));
    unmount();
    // 1 chamada da RPC do total (compartilhada por 3 metas) + 1 contagem de encerramentos.
    expect(h.state.progressQueries).toBe(2);
  });

  it('P1-7: aba em segundo plano não consulta metas', async () => {
    h.state.goals = [goal({ id: 'g-contacts', goal_type: 'contacts_handled', daily_target: 10 })];
    h.state.contactsCount = 12;
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');

    const { unmount } = renderHook(() => useGoalNotifications());
    await new Promise((r) => setTimeout(r, 20));
    expect(h.state.progressQueries).toBe(0);

    // Voltou a ficar visível: confere na hora.
    spy.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(h.state.inserts.length).toBe(1));
    unmount();
    spy.mockRestore();
  });
});

