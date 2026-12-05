// DASH-056 — metas com vigência.
//
// O alvo de ontem tem de ser o que valia ONTEM. Antes desta rodada, a configuração só
// guardava o alvo atual: subir a meta de 50 para 80 fazia o dia anterior, que tinha 40
// mensagens (80% da meta antiga), aparecer como 50% da meta nova.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const h = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
  configs: [] as Record<string, unknown>[],
  vigente: [] as Record<string, unknown>[],
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  rpcError: null as { message: string } | null,
}));

vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: h.user }) }));

vi.mock('@/integrations/supabase/client', () => {
  const builder = (table: string) => {
    const rows = table === 'goals_configurations' ? h.configs : table === 'profiles' ? [{ id: 'perfil-1', user_id: 'user-1' }] : [];
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.eq = () => b;
    b.gte = () => b;
    b.lte = () => b;
    b.order = () => b;
    b.limit = () => b;
    b.single = () => Promise.resolve({ data: rows[0] ?? null, error: null });
    b.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: rows, count: rows.length, error: null }).then(res);
    return b;
  };
  return {
    supabase: {
      from: (t: string) => builder(t),
      channel: () => ({ on: () => ({ subscribe: () => ({ unsubscribe: vi.fn() }) }) }),
      removeChannel: vi.fn(),
      rpc: vi.fn((fn: string, args: Record<string, unknown>) => {
        h.rpcCalls.push({ fn, args });
        if (fn === 'goal_target_at_period') return Promise.resolve({ data: h.vigente, error: h.rpcError });
        return Promise.resolve({ data: { answeredTodayCount: 0, resolvedToday: 0 }, error: null });
      }),
    },
  };
});

import { useGoalsDashboard, getGoalTarget } from '@/hooks/analytics/useGoalsDashboard';

const CONFIGS = [
  { id: 'cfg-msg', goal_type: 'messages_sent', daily_target: 80, weekly_target: 400, monthly_target: 1600, is_active: true },
  { id: 'cfg-ctt', goal_type: 'contacts_handled', daily_target: 44, weekly_target: 220, monthly_target: 880, is_active: true },
];

function renderGoals() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } } });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useGoalsDashboard(), { wrapper: Wrapper });
}

describe('useGoalsDashboard — alvo vigente (DASH-056)', () => {
  beforeEach(() => {
    h.user = { id: 'user-1' };
    h.configs = CONFIGS;
    h.vigente = [];
    h.rpcCalls = [];
    h.rpcError = null;
  });

  it('pede a vigência da meta no instante de referência do período, para todas as configurações de uma vez', async () => {
    renderGoals();
    await waitFor(() => expect(h.rpcCalls.some(c => c.fn === 'goal_target_at_period')).toBe(true));

    const call = h.rpcCalls.find(c => c.fn === 'goal_target_at_period')!;
    expect(call.args.p_goal_configuration_ids).toEqual(['cfg-msg', 'cfg-ctt']);
    // Uma chamada por render de card não: o lote evita 3 requisições por mount.
    expect(h.rpcCalls.filter(c => c.fn === 'goal_target_at_period')).toHaveLength(1);
  });

  it('usa o alvo do histórico quando ele existe (o passado não é reescrito pela meta de hoje)', async () => {
    h.vigente = [{ goal_configuration_id: 'cfg-msg', daily_target: 50, weekly_target: 250, monthly_target: 1000, is_active: true }];
    const { result } = renderGoals();
    // O alvo só muda depois de a config carregar e a vigência responder.
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Espera a vigência RESPONDER e o alvo mudar: a config (80) só pode virar 50 pelo
    // histórico, então sem o histórico ligado a meta fica em 80 e o teste falha.
    await waitFor(() => {
      expect(result.current.goals.find(g => g.id === 'messages-sent')?.target).toBe(50);
    });
    // A meta sem versão no período continua com o alvo de hoje.
    expect(result.current.goals.find(g => g.id === 'contacts-handled')?.target).toBe(44);
  });

  it('histórico indisponível não zera a meta: cai no alvo atual', async () => {
    h.rpcError = { message: 'relation does not exist' };
    const { result } = renderGoals();

    await waitFor(() => {
      const meta = result.current.goals.find(g => g.id === 'messages-sent');
      expect(meta?.target).toBe(80);
    });
  });

  it('meta desativada no histórico não é aplicada (is_active da versão manda)', () => {
    const vigente = [{ goal_configuration_id: 'cfg-msg', daily_target: 50, weekly_target: 250, monthly_target: 1000, is_active: false }];
    // Sem versão ativa, o alvo de hoje (ativo) vale.
    expect(getGoalTarget('messages_sent', 'today', CONFIGS as never, vigente as never)).toBe(80);
  });
});
