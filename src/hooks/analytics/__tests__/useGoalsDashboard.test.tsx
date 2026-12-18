import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { startOfDay, endOfDay, startOfMonth, endOfMonth, subDays } from 'date-fns';
import { goalPeriodRange } from '@/lib/localDay';

/**
 * Y07 — metas do Dashboard (`useGoalsDashboard`). O stub de cada tabela FILTRA
 * de verdade pelos filtros que o hook envia (`eq`/`gte`/`lte`): leitura com
 * agente/recorte errado ou contando a linha errada fica vermelha. Alvos,
 * `is_active` (E42) e resolução vêm de fixture, nunca somados no teste.
 */

type Row = Record<string, unknown>;
interface TableState { rows: Row[]; error: { message: string; code?: string } | null }

const h = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
  tables: {} as Record<string, TableState>,
  queries: [] as Array<{
    table: string;
    filters: Array<{ op: string; col: string; val: unknown }>;
    select?: { cols?: unknown; opts?: unknown };
  }>,
  held: {} as Record<string, { release: () => void } | undefined>,
  // FASE1: o hook passou a disparar DUAS leituras de `messages` (recorte atual e anterior).
  // O freio precisa liberar todas as pendentes da tabela, senao a primeira fica presa
  // e `isLoading` nunca volta a false.
  pendentes: {} as Record<string, Array<() => void>>,
  // RPC `dashboard_kpi` (DASH-054): resposta configurável e chamadas registradas.
  kpi: { data: null, error: null } as { data: unknown; error: { message: string; code?: string } | null },
  // FASE1: resposta de `dashboard_kpi` por `p_from`, para o recorte ATUAL e o ANTERIOR
  // poderem ter numeros diferentes (sem isso o delta seria sempre 0 e o teste nao morderia).
  kpiPorFrom: undefined as Record<string, { data: unknown; error: { message: string; code?: string } | null }> | undefined,
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
}));

vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: h.user }) }));

type Construtor = {
  select: (...a: unknown[]) => Construtor;
  eq: (col: string, val: unknown) => Construtor;
  gte: (col: string, val: unknown) => Construtor;
  lte: (col: string, val: unknown) => Construtor;
  order: (...a: unknown[]) => Construtor;
  limit: (n: number) => Construtor;
  single: () => Promise<unknown>;
  then: (resolve: (v: unknown) => unknown) => unknown;
};

vi.mock('@/integrations/supabase/client', () => {
  const builder = (table: string) => {
    const cfg: TableState = h.tables[table] ?? { rows: [], error: null };
    const filters: Array<{ op: string; col: string; val: unknown }> = [];
    const query = { table, filters } as {
      table: string;
      filters: Array<{ op: string; col: string; val: unknown }>;
      select?: { cols?: unknown; opts?: unknown };
    };
    h.queries.push(query);

    const matching = () =>
      cfg.rows.filter((row) =>
        filters.every((f) => {
          const v = row[f.col];
          if (f.op === 'eq') return v === f.val;
          if (f.op === 'gte') return String(v) >= String(f.val);
          if (f.op === 'lte') return String(v) <= String(f.val);
          return true;
        }),
      );

    // `head: true` devolve só a contagem (PostgREST corta a resposta em 1.000 linhas);
    // sem `count` no resultado o hook não teria como contar no servidor.
    const result = () =>
      cfg.error
        ? { data: null, count: null, error: cfg.error }
        : { data: matching(), count: matching().length, error: null };

    const b: Construtor = {
      select: (cols?: unknown, opts?: unknown) => { query.select = { cols, opts }; return b; },
      eq: (col: string, val: unknown) => { filters.push({ op: 'eq', col, val }); return b; },
      gte: (col: string, val: unknown) => { filters.push({ op: 'gte', col, val }); return b; },
      lte: (col: string, val: unknown) => { filters.push({ op: 'lte', col, val }); return b; },
      order: () => b,
      limit: () => b,
      single: () => Promise.resolve(cfg.error ? { data: null, error: cfg.error } : { data: matching()[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => unknown) => {
        const entrega = () => Promise.resolve(result());
        const freio = h.held[table];
        if (!freio) return entrega().then(resolve);
        return new Promise<void>((r) => {
          if (!h.pendentes[table]) h.pendentes[table] = [];
          h.pendentes[table].push(r);
          freio.release = () => {
            const fila = h.pendentes[table] || [];
            h.pendentes[table] = [];
            fila.forEach((soltar) => soltar());
          };
        }).then(entrega).then(resolve);
      },
    };
    return b;
  };

  return {
    supabase: {
      from: (table: string) => builder(table),
      channel: () => ({ on: () => ({ subscribe: () => ({ unsubscribe: vi.fn() }) }) }),
      removeChannel: vi.fn(),
      rpc: vi.fn((fn: string, args: Record<string, unknown>) => {
        h.rpcCalls.push({ fn, args });
        // DASH-056: a vigência da meta tem resposta própria; o resto é a RPC de KPI.
        if (fn === 'goal_target_at_period') return Promise.resolve({ data: [], error: null });
        if (fn === 'dashboard_kpi' && h.kpiPorFrom) {
          return Promise.resolve(h.kpiPorFrom[String(args.p_from)] ?? h.kpi);
        }
        return Promise.resolve(h.kpi);
      }),
    },
  };
});

import {
  useGoalsDashboard,
  getProgressColor,
  getProgressBgColor,
  PERIOD_OPTIONS,
  progressoDoRecorte,
  rotuloPeriodoAnterior,
} from '@/hooks/analytics/useGoalsDashboard';

const PERFIL = 'perfil-1';

function renderGoals() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } } });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useGoalsDashboard(), { wrapper: Wrapper });
}

/** `atendidos` = `answeredTodayCount` devolvido pela RPC dashboard_kpi (conversas respondidas). */
function tabelas(rows: Partial<Record<string, Row[]>> = {}, atendidos = 0) {
  h.user = { id: 'user-1' };
  h.tables = {
    profiles: { rows: [{ id: PERFIL, user_id: 'user-1', name: 'Ana' }], error: null },
    messages: { rows: rows.messages ?? [], error: null },
    contacts: { rows: rows.contacts ?? [], error: null },
    conversation_analyses: { rows: rows.conversation_analyses ?? [], error: null },
    conversation_closures: { rows: rows.conversation_closures ?? [], error: null },
    goals_configurations: { rows: rows.goals_configurations ?? [], error: null },
  };
  h.kpi = { data: { answeredTodayCount: atendidos, resolvedToday: 0 }, error: null };
  h.queries = [];
  h.rpcCalls = [];
  h.held = {};
  h.pendentes = {};
  h.kpiPorFrom = undefined;
}

const agora = () => new Date();
const horaAPartirDe = (d: Date) => d.toISOString();

async function esperarMetas() {
  const hook = renderGoals();
  await waitFor(() => expect(h.queries.some((q) => q.table === 'messages')).toBe(true));
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  return hook;
}

function metaPorId<T extends { id: string }>(goals: T[], id: string) {
  return goals.find((g) => g.id === id);
}

const meta = (goal_type: string, alvo: number, is_active: boolean | null = true) => ({
  id: `g-${goal_type}`, profile_id: PERFIL, goal_type,
  daily_target: alvo, weekly_target: alvo, monthly_target: alvo, is_active,
});

const metaPorPeriodo = (goal_type: string, diario: number, semanal: number, mensal: number) => ({
  id: `g-${goal_type}`, profile_id: PERFIL, goal_type,
  daily_target: diario, weekly_target: semanal, monthly_target: mensal, is_active: true,
});

const tresMetas = (alvo: number, is_active: boolean | null = true) =>
  ['messages_sent', 'contacts_handled', 'resolution_rate'].map((g) => meta(g, alvo, is_active));

describe('useGoalsDashboard — AA delta do progresso vs período anterior', () => {
  const msg = (id: string, d: Date) => ({ id, agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) });

  it('compara o progresso de hoje com o de ontem, mantendo os alvos atuais', async () => {
    const hoje = agora();
    const ontem = subDays(hoje, 1);
    tabelas({
      messages: [msg('h1', hoje), msg('h2', hoje), msg('h3', hoje), msg('h4', hoje), msg('o1', ontem), msg('o2', ontem)],
      goals_configurations: [
        meta('messages_sent', 4),
        meta('contacts_handled', 10, false),
        meta('resolution_rate', 100, false),
      ],
    });

    const { result } = await esperarMetas();
    expect(result.current.overallProgress).toBe(100);
    await waitFor(() => expect(result.current.overallDelta).not.toBeNull());
    // 4/4 hoje contra 2/4 ontem: dobrou o progresso (+100%), comparado no mesmo alvo.
    expect(result.current.overallDelta).toEqual({ pct: 100, previous: 50 });
  });

  it('sem base no período anterior, não inventa variação percentual', async () => {
    const hoje = agora();
    tabelas({
      messages: [msg('h1', hoje), msg('h2', hoje)],
      goals_configurations: [
        meta('messages_sent', 2),
        meta('contacts_handled', 10, false),
        meta('resolution_rate', 100, false),
      ],
    });

    const { result } = await esperarMetas();
    expect(result.current.overallProgress).toBe(100);
    await waitFor(() => expect(h.queries.some((q) => q.table === 'messages' && q.filters.some((f) => f.op === 'lte'))).toBe(true));
    expect(result.current.overallDelta).toBeNull();
  });
});

describe('useGoalsDashboard — funções de cor (limites)', () => {
  it.each([
    [0, 'text-destructive'],
    [49, 'text-destructive'],
    [50, 'text-warning'],
    [74, 'text-warning'],
    [75, 'text-primary'],
    [99, 'text-primary'],
    [100, 'text-success'],
    [250, 'text-success'],
  ])('progresso %i%% usa %s', (pct, esperado) => {
    expect(getProgressColor(pct)).toBe(esperado);
  });

  it.each([
    [0, 'bg-destructive'],
    [49, 'bg-destructive'],
    [50, 'bg-warning'],
    [74, 'bg-warning'],
    [75, 'bg-primary'],
    [99, 'bg-primary'],
    [100, 'bg-success'],
  ])('fundo do progresso %i%% usa %s', (pct, esperado) => {
    expect(getProgressBgColor(pct)).toBe(esperado);
  });

  it('oferece exatamente os três períodos do produto', () => {
    expect(PERIOD_OPTIONS.map((o) => o.value)).toEqual(['today', 'week', 'month']);
    expect(PERIOD_OPTIONS.every((o) => o.label.length > 0)).toBe(true);
  });
});

describe('useGoalsDashboard — recorte e leituras', () => {
  beforeEach(() => tabelas());

  it('DASH-057: a virada do dia local move o recorte de "hoje" sem trocar de período', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date(2026, 11, 4, 23, 59, 30));
    try {
      const { result } = await esperarMetas();
      const antes = result.current.dateRange;
      expect(antes.to.getDate()).toBe(4);

      vi.setSystemTime(new Date(2026, 11, 5, 0, 0, 30));
      await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

      await waitFor(() => expect(result.current.dateRange.to.getDate()).toBe(5));
      expect(result.current.period).toBe('today');
      expect(result.current.dateRange.from.getDate()).toBe(5);
    } finally {
      vi.useRealTimers();
    }
  });

  it('começa em "hoje" e o recorte cobre o dia local inteiro', async () => {
    const { result } = await esperarMetas();

    expect(result.current.period).toBe('today');
    const d = agora();
    expect(result.current.dateRange.from.toISOString()).toBe(startOfDay(d).toISOString());
    expect(result.current.dateRange.to.toISOString()).toBe(endOfDay(d).toISOString());
  });

  it('a leitura de mensagens filtra pelo agente do perfil e pelo recorte do período', async () => {
    await esperarMetas();

    const q = h.queries.find((x) => x.table === 'messages');
    expect(q).toBeDefined();
    expect(q?.filters).toEqual(
      expect.arrayContaining([
        { op: 'eq', col: 'agent_id', val: PERFIL },
        { op: 'gte', col: 'created_at', val: startOfDay(agora()).toISOString() },
        { op: 'lte', col: 'created_at', val: endOfDay(agora()).toISOString() },
      ]),
    );
  });

  it('troca o período e o recorte passa a ser a semana/mês', async () => {
    const { result } = await esperarMetas();

    await act(async () => result.current.setPeriod('week'));
    await waitFor(() => expect(h.queries.filter((x) => x.table === 'messages').length).toBeGreaterThan(1));

    const d = agora();
    // Semana de SEGUNDA a domingo, a mesma janela compartilhada com o aviso de conquista.
    expect(result.current.dateRange.from.toISOString()).toBe(goalPeriodRange('week', d).from.toISOString());
    expect(result.current.dateRange.to.toISOString()).toBe(goalPeriodRange('week', d).to.toISOString());
    expect(result.current.dateRange.from.getDay()).toBe(1);

    await act(async () => result.current.setPeriod('month'));
    await waitFor(() => expect(result.current.dateRange.to.toISOString()).toBe(endOfMonth(agora()).toISOString()));
    expect(result.current.dateRange.from.toISOString()).toBe(startOfMonth(agora()).toISOString());
  });

  it('período desconhecido cai no recorte de hoje (não estoura nem devolve vazio)', async () => {
    const { result } = await esperarMetas();

    await act(async () => result.current.setPeriod('trimestre'));
    await waitFor(() => expect(result.current.period).toBe('trimestre'));

    const d = agora();
    expect(result.current.dateRange.from.toISOString()).toBe(startOfDay(d).toISOString());
    expect(result.current.dateRange.to.toISOString()).toBe(endOfDay(d).toISOString());
  });

  it('conta só as mensagens cujo remetente é o agente', async () => {
    const d = agora();
    tabelas({
      messages: [
        { id: 'm1', agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) },
        { id: 'm2', agent_id: PERFIL, sender: 'contact', created_at: horaAPartirDe(d) },
        { id: 'm3', agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) },
      ],
    });

    const { result } = await esperarMetas();
    expect(metaPorId(result.current.goals, 'messages-sent')?.current).toBe(2);
  });

  it('conta as mensagens no SERVIDOR (`count: exact, head: true`) sem baixar linha', async () => {
    await esperarMetas();

    const q = h.queries.find((x) => x.table === 'messages');
    expect(q?.select?.opts).toEqual({ count: 'exact', head: true });
    expect(q?.filters).toEqual(expect.arrayContaining([{ op: 'eq', col: 'sender', val: 'agent' }]));
  });

  it('meta mensal de 1.500 fecha com a contagem do servidor, acima do corte de 1.000 linhas', async () => {
    const d = agora();
    const mensagens = Array.from({ length: 1500 }, (_, i) => ({
      id: `m${i}`, agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d),
    }));
    tabelas({
      messages: mensagens,
      goals_configurations: [metaPorPeriodo('messages_sent', 0, 0, 1500)],
    });

    const { result } = await esperarMetas();
    await act(async () => result.current.setPeriod('month'));
    await waitFor(() => expect(result.current.period).toBe('month'));

    const metaMensal = metaPorId(result.current.goals, 'messages-sent');
    expect(metaMensal?.target).toBe(1500);
    expect(metaMensal?.current).toBe(1500);
    expect(metaMensal!.current).toBeGreaterThanOrEqual(metaMensal!.target);
  });

  it('não conta mensagem de outro agente (o recorte é do perfil logado)', async () => {
    const d = agora();
    tabelas({
      messages: [
        { id: 'm1', agent_id: 'outro-perfil', sender: 'agent', created_at: horaAPartirDe(d) },
      ],
    });

    const { result } = await esperarMetas();
    expect(metaPorId(result.current.goals, 'messages-sent')?.current).toBe(0);
  });

  it('não conta mensagem fora do recorte do período', async () => {
    const d = agora();
    const ontem = new Date(d.getTime() - 24 * 60 * 60 * 1000);
    tabelas({
      messages: [{ id: 'm1', agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(ontem) }],
    });

    const { result } = await esperarMetas();
    expect(metaPorId(result.current.goals, 'messages-sent')?.current).toBe(0);
  });

  it('DASH-054: contatos atendidos vêm da RPC dashboard_kpi (conversas respondidas), com o recorte e o perfil', async () => {
    const d = agora();
    tabelas({
      // Contato CRIADO hoje e atribuído não é mais o critério: sem resposta, não conta.
      contacts: [{ id: 'c1', assigned_to: PERFIL, created_at: horaAPartirDe(d) }],
    }, 7);

    const { result } = await esperarMetas();
    expect(metaPorId(result.current.goals, 'contacts-handled')?.current).toBe(7);
    expect(h.rpcCalls).toContainEqual({
      fn: 'dashboard_kpi',
      args: {
        p_from: startOfDay(d).toISOString(),
        p_until: endOfDay(d).toISOString(),
        p_agent: PERFIL,
      },
    });
    expect(h.queries.some((q) => q.table === 'contacts')).toBe(false);
  });

  it('DASH-053: a taxa conta os encerramentos do perfil no período, inclusive de contato antigo', async () => {
    const d = agora();
    const ontem = new Date(d.getTime() - 24 * 60 * 60 * 1000);
    tabelas({
      conversation_closures: [
        // contato antigo (criado ontem) encerrado hoje pelo perfil: conta
        { id: 'f1', contact_id: 'c-antigo', closed_by: PERFIL, created_at: horaAPartirDe(d) },
        // encerrado por outro atendente: não conta
        { id: 'f2', contact_id: 'c2', closed_by: 'outro-perfil', created_at: horaAPartirDe(d) },
        // encerrado ontem: fora do recorte
        { id: 'f3', contact_id: 'c3', closed_by: PERFIL, created_at: horaAPartirDe(ontem) },
      ],
      // Análises de IA não entram na conta: nem todas as conversas são analisadas.
      conversation_analyses: [
        { id: 'a1', analyzed_by: PERFIL, status: 'resolvido', created_at: horaAPartirDe(d) },
      ],
    }, 2);

    const { result } = await esperarMetas();
    const taxa = metaPorId(result.current.goals, 'resolution-rate');
    expect(taxa?.current).toBe(50);
    expect(taxa?.hasData).toBe(true);

    const q = h.queries.find((x) => x.table === 'conversation_closures');
    expect(q?.select?.opts).toEqual({ count: 'exact', head: true });
    expect(q?.filters).toEqual(expect.arrayContaining([
      { op: 'eq', col: 'closed_by', val: PERFIL },
      { op: 'gte', col: 'created_at', val: startOfDay(d).toISOString() },
      { op: 'lte', col: 'created_at', val: endOfDay(d).toISOString() },
    ]));
  });

  it('a taxa tem teto de 100% quando há mais encerramentos que atendimentos no período', async () => {
    const d = agora();
    tabelas({
      conversation_closures: [1, 2, 3].map((n) => ({ id: `f${n}`, contact_id: `c${n}`, closed_by: PERFIL, created_at: horaAPartirDe(d) })),
    }, 2);

    const { result } = await esperarMetas();
    expect(metaPorId(result.current.goals, 'resolution-rate')?.current).toBe(100);
  });

  it('sem atendimento no período a taxa fica sem dado (0, não NaN)', async () => {
    const { result } = await esperarMetas();
    const taxa = metaPorId(result.current.goals, 'resolution-rate');
    expect(taxa?.current).toBe(0);
    expect(taxa?.hasData).toBe(false);
  });

  it('erro da RPC dashboard_kpi não derruba o hook: atendidos zerado e taxa sem dado', async () => {
    tabelas();
    h.kpi = { data: null, error: { message: 'permission denied for function dashboard_kpi', code: '42501' } };

    const { result } = await esperarMetas();
    expect(metaPorId(result.current.goals, 'contacts-handled')?.current).toBe(0);
    expect(metaPorId(result.current.goals, 'resolution-rate')?.hasData).toBe(false);
  });

  it('erro na leitura de encerramentos deixa a taxa sem dado (não vira 0%)', async () => {
    tabelas({}, 4);
    h.tables.conversation_closures.error = { message: 'permission denied for table conversation_closures', code: '42501' };

    const { result } = await esperarMetas();
    expect(metaPorId(result.current.goals, 'contacts-handled')?.current).toBe(4);
    const taxa = metaPorId(result.current.goals, 'resolution-rate');
    expect(taxa?.current).toBe(0);
    expect(taxa?.hasData).toBe(false);
  });

  it('usuário deslogado: nenhuma leitura é disparada e as metas ficam zeradas', async () => {
    tabelas();
    h.user = null;

    const { result } = renderGoals();
    await act(async () => { await Promise.resolve(); });
    expect(h.queries).toHaveLength(0);
    expect(h.rpcCalls).toHaveLength(0);
    expect(result.current.goals).toHaveLength(3);
    expect(result.current.goals.every((g) => g.current === 0)).toBe(true);
    expect(result.current.overallProgress).toBe(0);
  });

  it('leitura de mensagens pendente mantém isLoading ligado e solta quando responde', async () => {
    tabelas();
    h.held.messages = {} as { release: () => void };
    const hook = renderGoals();

    await waitFor(() => expect(h.queries.some((q) => q.table === 'messages')).toBe(true));
    expect(hook.result.current.isLoading).toBe(true);

    await act(async () => { (h.held.messages as { release: () => void }).release(); });
    await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
    expect(hook.result.current.goals).toHaveLength(3);
  });

  it('erro de leitura não derruba o hook: as metas continuam, com o valor zerado', async () => {
    tabelas();
    h.tables.messages.error = { message: 'permission denied for table messages', code: '42501' };

    const { result } = await esperarMetas();
    expect(result.current.goals).toHaveLength(3);
    expect(metaPorId(result.current.goals, 'messages-sent')?.current).toBe(0);
  });

  it.todo(
    'a falha de leitura (RLS/rede) deveria ser exposta ao usuário em vez de aparecer como meta zerada — hoje o hook não devolve estado de erro (useGoalsDashboard.ts: plausível cartão de correção)',
  );
});

describe('useGoalsDashboard — alvos (padrão e customizados)', () => {
  beforeEach(() => tabelas());

  it('usa o alvo padrão do período escolhido', async () => {
    const { result } = await esperarMetas();
    expect(metaPorId(result.current.goals, 'messages-sent')?.target).toBe(50);
    expect(metaPorId(result.current.goals, 'contacts-handled')?.target).toBe(10);
    expect(metaPorId(result.current.goals, 'resolution-rate')?.target).toBe(80);

    await act(async () => result.current.setPeriod('week'));
    await waitFor(() => expect(result.current.period).toBe('week'));
    expect(metaPorId(result.current.goals, 'messages-sent')?.target).toBe(250);
    expect(metaPorId(result.current.goals, 'contacts-handled')?.target).toBe(50);
    expect(metaPorId(result.current.goals, 'resolution-rate')?.target).toBe(80);

    await act(async () => result.current.setPeriod('month'));
    await waitFor(() => expect(result.current.period).toBe('month'));
    expect(metaPorId(result.current.goals, 'messages-sent')?.target).toBe(1000);
    expect(metaPorId(result.current.goals, 'contacts-handled')?.target).toBe(200);
    expect(metaPorId(result.current.goals, 'resolution-rate')?.target).toBe(85);
  });

  it('a meta configurada pelo perfil substitui o alvo padrão, campo por período', async () => {
    tabelas({ goals_configurations: [metaPorPeriodo('messages_sent', 7, 9, 11)] });

    const { result } = await esperarMetas();
    expect(metaPorId(result.current.goals, 'messages-sent')?.target).toBe(7);

    await act(async () => result.current.setPeriod('week'));
    await waitFor(() => expect(result.current.period).toBe('week'));
    expect(metaPorId(result.current.goals, 'messages-sent')?.target).toBe(9);

    await act(async () => result.current.setPeriod('month'));
    await waitFor(() => expect(result.current.period).toBe('month'));
    expect(metaPorId(result.current.goals, 'messages-sent')?.target).toBe(11);
  });

  it('configuração do período que não existe cai no alvo diário da meta customizada', async () => {
    tabelas({ goals_configurations: [metaPorPeriodo('messages_sent', 7, 9, 11)] });

    const { result } = await esperarMetas();
    await act(async () => result.current.setPeriod('trimestre'));
    await waitFor(() => expect(result.current.period).toBe('trimestre'));
    expect(metaPorId(result.current.goals, 'messages-sent')?.target).toBe(7);
  });

  it('meta desativada sai da lista de metas do período', async () => {
    tabelas({ goals_configurations: [meta('messages_sent', 5, false), meta('contacts_handled', 5, true)] });

    const { result } = await esperarMetas();
    expect(result.current.goals.map((g) => g.id)).toEqual(['contacts-handled', 'resolution-rate']);
  });

  it('E42: config sem is_active (nulo) mantém a meta ATIVA com o alvo padrão', async () => {
    tabelas({ goals_configurations: [meta('messages_sent', 999, null)] });

    const { result } = await esperarMetas();
    const metaMensagens = metaPorId(result.current.goals, 'messages-sent');
    expect(metaMensagens).toBeDefined();
    expect(metaMensagens?.target).toBe(50);
    expect(result.current.goals).toHaveLength(3);
  });
});

describe('useGoalsDashboard — progresso e celebração', () => {
  beforeEach(() => tabelas());

  it('todas as metas desativadas: lista vazia, progresso 0 e nenhuma celebração', async () => {
    const d = agora();
    tabelas({
      messages: [{ id: 'm1', agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) }],
      goals_configurations: tresMetas(1, false),
    });

    const { result } = await esperarMetas();
    expect(result.current.goals).toEqual([]);
    expect(result.current.overallProgress).toBe(0);
    expect(result.current.completedGoals).toBe(0);
    expect(result.current.showCelebration).toBe(false);
  });

  it('progresso geral limita cada meta a 100% e faz a média das metas ativas', async () => {
    const d = agora();
    tabelas({
      messages: [1, 2, 3, 4].map((n) => ({ id: `m${n}`, agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) })),
      goals_configurations: [meta('messages_sent', 1), meta('contacts_handled', 1), meta('resolution_rate', 100, false)],
    });

    const { result } = await esperarMetas();
    // (100 + 0) / 2 = 50 — o teto impede que os 400% da primeira puxem a média.
    expect(result.current.overallProgress).toBe(50);
    expect(result.current.completedGoals).toBe(1);
  });

  it('meta percentual sem denominador sai da média (não derruba o progresso)', async () => {
    const d = agora();
    tabelas({
      messages: [{ id: 'm1', agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) }],
      goals_configurations: [meta('messages_sent', 1), meta('contacts_handled', 1), meta('resolution_rate', 80)],
    });

    const { result } = await esperarMetas();
    expect(metaPorId(result.current.goals, 'resolution-rate')?.hasData).toBe(false);
    // (100 + 0) / 2 = 50 — a taxa sem atendimento não entra como 0%.
    expect(result.current.overallProgress).toBe(50);
    expect(result.current.completedGoals).toBe(1);
  });

  it('celebra quando todas as metas do período são alcançadas', async () => {
    const d = agora();
    tabelas({
      messages: [{ id: 'm1', agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) }],
      conversation_closures: [{ id: 'f1', contact_id: 'c1', closed_by: PERFIL, created_at: horaAPartirDe(d) }],
      goals_configurations: [meta('messages_sent', 1), meta('contacts_handled', 1), meta('resolution_rate', 80)],
    }, 1);

    const { result } = await esperarMetas();
    await waitFor(() => expect(result.current.showCelebration).toBe(true));
    expect(result.current.overallProgress).toBe(100);
    expect(result.current.celebrationData.title).toBe('Todas as Metas Alcançadas! 🏆');
    expect(result.current.celebrationData.emoji).toBe('🎉');
  });

  it('celebra a meta individual com o rótulo, o número e o emoji do tipo de meta', async () => {
    const d = agora();
    tabelas({
      messages: [{ id: 'm1', agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) }],
      goals_configurations: [meta('messages_sent', 1)],
    });

    const { result } = await esperarMetas();
    await waitFor(() => expect(result.current.showCelebration).toBe(true));
    expect(result.current.celebrationData.title).toBe('Meta Alcançada!');
    expect(result.current.celebrationData.subtitle).toBe('Mensagens Enviadas: 1/1 mensagens');
    expect(result.current.celebrationData.emoji).toBe('💬');
  });

  it('não repete a celebração da mesma meta enquanto ela continua concluída', async () => {
    const d = agora();
    tabelas({
      messages: [{ id: 'm1', agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) }],
      goals_configurations: [meta('messages_sent', 1)],
    });

    const { result } = await esperarMetas();
    await waitFor(() => expect(result.current.showCelebration).toBe(true));
    const primeira = result.current.celebrationData.title;

    await act(async () => result.current.setShowCelebration(false));
    await act(async () => { await Promise.resolve(); });
    expect(result.current.showCelebration).toBe(false);
    expect(result.current.celebrationData.title).toBe(primeira);
  });

  it('DASH-055: meta com alvo 0 (ou sem valor) fica fora da média — nunca NaN nem "cumprida"', async () => {
    // `daily_target` é DEFAULT 0 e sem CHECK > 0 (migration 20251224024453): com zero
    // mensagens, `(0/0)*100` = NaN e `current >= target` dava a meta por cumprida.
    tabelas({ goals_configurations: [meta('messages_sent', 0), meta('contacts_handled', 0, false), meta('resolution_rate', 0, false)] });

    const { result } = await esperarMetas();
    expect(Number.isNaN(result.current.overallProgress)).toBe(false);
    expect(result.current.completedGoals).toBe(0);
  });

  it('DASH-055: alvo 0 sai da média em vez de puxar o progresso para baixo', async () => {
    // Meta de 0 mensagens: com o alvo inválido contando como meta zerada a média cai
    // para 50; fora dela, sobra a de contatos cumprida = 100.
    const d = agora();
    tabelas({
      messages: [1, 2].map((n) => ({ id: `m${n}`, agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) })),
      contacts: [{ id: 'c1', assigned_to: PERFIL, created_at: horaAPartirDe(d) }],
      // Taxa desligada: aqui só interessa quantas metas entram na média.
      goals_configurations: [meta('messages_sent', 0), meta('contacts_handled', 2), meta('resolution_rate', 100, false)],
    }, 2);

    const { result } = await esperarMetas();
    expect(result.current.overallProgress).toBe(100);
    expect(result.current.completedGoals).toBe(1);

    // A meta de alvo 0 continua na tela (para o usuário corrigir), fora da média.
    const metaZero = result.current.goals.find((g) => g.id === 'messages-sent');
    expect(metaZero?.target).toBe(0);
    expect(metaZero?.hasData).not.toBe(false);
  });

});

describe('useGoalsDashboard ? FASE1 delta do Progresso Geral', () => {
  const META = 10;
  const criarHoje = () => tabelas();

  it('rotulo do periodo anterior acompanha o seletor', () => {
    expect(rotuloPeriodoAnterior('today')).toBe('ontem');
    expect(rotuloPeriodoAnterior('week')).toBe('semana anterior');
    expect(rotuloPeriodoAnterior('month')).toBe('m\u00eas anterior');
    // Periodo desconhecido cai no mais curto (nunca string vazia na tela).
    expect(rotuloPeriodoAnterior('qualquer')).toBe('ontem');
  });

  it('progressoDoRecorte: recorte vazio vira null, nao 0% nem "+100%"', () => {
    const goals = [
      { id: 'messages-sent', target: META } as never,
      { id: 'contacts-handled', target: META } as never,
    ];
    expect(progressoDoRecorte(goals, { messages: 0, handled: 0, closures: 0 })).toBeNull();
  });

  it('progressoDoRecorte: alvo 0 e meta sem dado ficam fora da media', () => {
    const goals = [
      { id: 'messages-sent', target: 10 } as never,
      { id: 'contacts-handled', target: 0 } as never,
      { id: 'resolution-rate', target: 10, hasData: false } as never,
    ];
    // So a meta de mensagens entra: 5/10 = 50%.
    expect(progressoDoRecorte(goals, { messages: 5, handled: 9, closures: 9 })).toBe(50);
  });

  it('progressoDoRecorte: mesma regra de teto do progresso atual (100% por meta)', () => {
    const goals = [
      { id: 'messages-sent', target: 10 } as never,
      { id: 'contacts-handled', target: 10 } as never,
    ];
    // 30 mensagens nao viram 300%: teto de 100 na meta de mensagens. A media e
    // (100 + 50) / 2 = 75 ? se o teto nao existisse seria (300 + 50) / 2 = 175.
    expect(progressoDoRecorte(goals, { messages: 30, handled: 5, closures: 0 })).toBe(75);
  });

  it('primeira leitura sem dado em ontem deixa o delta sem comparacao', async () => {
    criarHoje();
    // Hoje tem 10 mensagens; ontem nada (nenhuma linha com created_at de ontem).
    const ontem = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const { result } = await (async () => {
      h.tables.messages.rows = [{ agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(new Date()) }];
      h.tables.goals_configurations.rows = tresMetas(META);
      return esperarMetas();
    })();
    void ontem;
    expect(result.current.progressoAnterior).toBeNull();
    expect(result.current.rotuloAnterior).toBe('ontem');
  });

  it('com dado no recorte anterior, o progresso anterior e comparavel e o delta tem sinal', async () => {
    criarHoje();
    const d = new Date();
    const ontem = new Date(d.getTime() - 24 * 60 * 60 * 1000);
    // Hoje: 10 mensagens (100% da meta de mensagens).
    h.tables.messages.rows = [{ agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(d) }];
    // Ontem: 5 mensagens (50% da meta de 10).
    for (let i = 0; i < 5; i += 1) {
      h.tables.messages.rows.push({ agent_id: PERFIL, sender: 'agent', created_at: horaAPartirDe(ontem) });
    }
    // A meta so de mensagens conta: as outras duas usam RPC/taxa e ficam com atendidos 0.
    h.tables.goals_configurations.rows = [
      { id: 'g-messages', profile_id: PERFIL, goal_type: 'messages_sent',
        daily_target: 10, weekly_target: 10, monthly_target: 10, is_active: true },
      { id: 'g-contacts', profile_id: PERFIL, goal_type: 'contacts_handled',
        daily_target: 10, weekly_target: 10, monthly_target: 10, is_active: false },
      { id: 'g-res', profile_id: PERFIL, goal_type: 'resolution_rate',
        daily_target: 10, weekly_target: 10, monthly_target: 10, is_active: false },
    ];

    const hook = await esperarMetas();
    // Ontem = 50% (5/10). Hoje = 100% mas o `messages` de hoje tambem ja contava antes;
    // o que importa aqui e que o recorte ANTERIOR e lido de verdade.
    expect(hook.result.current.progressoAnterior).not.toBeNull();
    expect(hook.result.current.progressoAnterior).toBe(50);
  });

  it('atualizar() refaz a leitura das metas (acao do kebab)', async () => {
    criarHoje();
    h.tables.goals_configurations.rows = tresMetas(META);
    const { result } = await esperarMetas();
    const antes = h.queries.length;

    await act(async () => { result.current.atualizar(); });
    await waitFor(() => expect(h.queries.length).toBeGreaterThan(antes));
  });
});
