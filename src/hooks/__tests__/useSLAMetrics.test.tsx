import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { startOfDay, startOfMonth, startOfWeek } from 'date-fns';

/**
 * Dublê do cliente Supabase. DASH-031: os totais de SLA saem prontos da RPC
 * `sla_first_response_metrics`; o teste prova QUAL janela foi pedida e que a resposta
 * da RPC é a fonte do número exibido.
 */
const h = vi.hoisted(() => ({
  profiles: [] as Array<Record<string, unknown>>,
  profileError: null as { message: string } | null,
  /** Resposta da RPC de métricas; `null` = erro (banco ainda sem a migration). */
  metrics: null as Record<string, unknown> | null,
  metricsError: null as { message: string; code?: string } | null,
  pending: false,
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  /** DASH-022 — linhas da RPC de autoria (por agente E por fila). */
  byActor: [] as Array<Record<string, unknown>>,
  byActorError: null as { message: string; code?: string } | null,
  /** Nomes das filas; a tabela delas é enfeite. */
  queues: [] as Array<{ id: string; name: string | null }>,
  queuesError: null as { message: string } | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      builder.select = vi.fn(chain);
      builder.then = (
        onFulfilled?: (v: unknown) => unknown,
        onRejected?: (e: unknown) => unknown
      ) => {
        if (h.pending) return new Promise(() => {});
        // DASH-022 (eixo fila): o nome da fila é enfeite — falhar aqui não pode zerar número.
        if (table === 'queues') {
          const resposta = h.queuesError
            ? { data: null, error: h.queuesError }
            : { data: h.queues, error: null };
          return Promise.resolve(resposta).then(onFulfilled, onRejected);
        }
        if (table !== 'profiles') {
          return Promise.resolve({ data: [], error: null }).then(onFulfilled, onRejected);
        }
        if (h.profileError) {
          return Promise.resolve({ data: null, error: h.profileError }).then(onFulfilled, onRejected);
        }
        return Promise.resolve({ data: h.profiles, error: null }).then(onFulfilled, onRejected);
      };
      return builder;
    },
    rpc: (fn: string, args: Record<string, unknown>) => {
      h.rpcCalls.push({ fn, args });
      // DASH-022: a RPC de autoria alimenta só o eixo fila; as métricas do topo
      // continuam vindo de `sla_first_response_metrics`.
      if (fn === 'sla_first_response_by_actor') {
        const resposta = h.byActorError
          ? { data: null, error: h.byActorError }
          : { data: h.byActor, error: null };
        return Promise.resolve(resposta);
      }
      if (h.metricsError) {
        return Promise.resolve({ data: null, error: h.metricsError });
      }
      return Promise.resolve({ data: h.metrics, error: null });
    },
  },
}));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn() },
  getLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
}));

import { useSLAMetrics } from '@/hooks/sla/useSLAMetrics';

function createWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

const metricsCall = () => h.rpcCalls.filter((c) => c.fn === 'sla_first_response_metrics');

const resposta = (overall: Record<string, number>, byAgent: Array<Record<string, unknown>> = []) => ({
  overall,
  byAgent,
});

describe('useSLAMetrics (DASH-031 — totais agregados no servidor)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.profiles = [];
    h.profileError = null;
    h.metrics = null;
    h.metricsError = null;
    h.pending = false;
    h.rpcCalls = [];
    h.byActor = [];
    h.byActorError = null;
    h.queues = [];
    h.queuesError = null;
  });

  it('usa os contadores da RPC e calcula a taxa sobre as avaliadas', async () => {
    h.metrics = resposta({
      totalConversations: 1510,
      evaluated: 1400,
      onTime: 350,
      breached: 1050,
      pending: 110,
    });

    const { result } = renderHook(() => useSLAMetrics('today'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(metricsCall()).toHaveLength(1);
    const overall = result.current.data?.overall;
    expect(overall?.totalConversations).toBe(1510);
    expect(overall?.firstResponse).toEqual({ total: 1400, onTime: 350, breached: 1050, pending: 110, rate: 25 });
    expect(overall?.hasSample).toBe(true);
    expect(overall?.overallRate).toBe(25);
  });

  it('período sem amostra mostra taxa 0 e sem amostra (nunca 100)', async () => {
    h.metrics = resposta({ totalConversations: 2, evaluated: 0, onTime: 0, breached: 0, pending: 2 });

    const { result } = renderHook(() => useSLAMetrics('today'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data?.overall.hasSample).toBe(false);
    expect(result.current.data?.overall.overallRate).toBe(0);
  });

  it('"Todos" não manda limite inferior; Hoje/Semana/Mês mantêm o recorte anterior', async () => {
    h.metrics = resposta({ totalConversations: 0, evaluated: 0, onTime: 0, breached: 0, pending: 0 });

    const todos = renderHook(() => useSLAMetrics('all'), { wrapper: createWrapper() });
    await waitFor(() => expect(todos.result.current.loading).toBe(false));
    expect(metricsCall()[0].args.p_since ?? null).toBeNull();

    h.rpcCalls = [];
    const hoje = renderHook(() => useSLAMetrics('today'), { wrapper: createWrapper() });
    await waitFor(() => expect(hoje.result.current.loading).toBe(false));
    expect(metricsCall()[0].args.p_since).toBe(startOfDay(new Date()).toISOString());

    h.rpcCalls = [];
    const semana = renderHook(() => useSLAMetrics('week'), { wrapper: createWrapper() });
    await waitFor(() => expect(semana.result.current.loading).toBe(false));
    expect(metricsCall()[0].args.p_since).toBe(startOfWeek(new Date(), { weekStartsOn: 1 }).toISOString());

    h.rpcCalls = [];
    const mes = renderHook(() => useSLAMetrics('month'), { wrapper: createWrapper() });
    await waitFor(() => expect(mes.result.current.loading).toBe(false));
    expect(metricsCall()[0].args.p_since).toBe(startOfMonth(new Date()).toISOString());
  });

  it('DASH-022: credita a 1ª resposta ao agente do fato e ordena por taxa', async () => {
    h.profiles = [
      { id: 'a1', name: 'Ana', avatar_url: null },
      { id: 'a2', name: 'Bia', avatar_url: 'https://x/b.png' },
    ];
    h.metrics = resposta(
      { totalConversations: 6, evaluated: 6, onTime: 3, breached: 3, pending: 0 },
      [
        { agentId: 'a1', evaluated: 3, onTime: 1, breached: 2, pending: 0 },
        { agentId: 'a2', evaluated: 3, onTime: 2, breached: 1, pending: 0 },
        { agentId: 'a9', evaluated: 0, onTime: 0, breached: 0, pending: 0 },
      ]
    );

    const { result } = renderHook(() => useSLAMetrics('all'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    const agentes = result.current.data?.byAgent ?? [];
    expect(agentes.map((a) => a.agentId)).toEqual(['a2', 'a1']);
    expect(agentes[0].agentName).toBe('Bia');
    expect(agentes[0].avatarUrl).toBe('https://x/b.png');
    expect(agentes[0].firstResponse.rate).toBe(66.7);
    expect(agentes[1].agentName).toBe('Ana');
    expect(agentes[1].firstResponse.rate).toBe(33.3);
  });

  it('agente sem perfil mostra rótulo genérico em vez de sumir', async () => {
    h.metrics = resposta(
      { totalConversations: 1, evaluated: 1, onTime: 0, breached: 1, pending: 0 },
      [{ agentId: 'sem-perfil', evaluated: 1, onTime: 0, breached: 1, pending: 0 }]
    );

    const { result } = renderHook(() => useSLAMetrics('all'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data?.byAgent[0]).toMatchObject({ agentId: 'sem-perfil', agentName: 'Agente', avatarUrl: undefined });
  });

  it('falha da RPC vira estado de erro explícito (nunca zero silencioso)', async () => {
    h.metricsError = { message: 'function does not exist', code: 'PGRST202' };

    const { result } = renderHook(() => useSLAMetrics('today'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data).toBeNull();
    expect(result.current.isError).toBe(true);
    expect(typeof result.current.refetch).toBe('function');
  });

  it('falha ao ler os perfis não esconde o total de SLA', async () => {
    h.profileError = { message: 'permission denied' };
    h.metrics = resposta(
      { totalConversations: 5, evaluated: 4, onTime: 1, breached: 3, pending: 1 },
      [{ agentId: 'a1', evaluated: 4, onTime: 1, breached: 3, pending: 1 }]
    );

    const { result } = renderHook(() => useSLAMetrics('today'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data?.overall.totalConversations).toBe(5);
  });

  it('não baixa linhas de conversation_sla (o total não depende do tamanho do período)', async () => {
    h.metrics = resposta({ totalConversations: 50000, evaluated: 40000, onTime: 10000, breached: 30000, pending: 10000 });

    const { result } = renderHook(() => useSLAMetrics('all'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data?.overall.totalConversations).toBe(50000);
    // DASH-022: o eixo fila é agregado no servidor (uma linha por agente/fila), não baixando
    // linhas de conversation_sla — o total do topo continua vindo só da RPC de métricas.
    expect(h.rpcCalls.filter((c) => c.fn === 'sla_first_response_by_actor')).toHaveLength(1);
    expect(h.rpcCalls.map((c) => c.fn)).not.toContain('conversation_sla');
  });

  it('DASH-022 (eixo fila): agrega a RPC de autoria por queue_id e nomeia a fila', async () => {
    h.queues = [
      { id: 'q1', name: 'Comercial' },
      { id: 'q2', name: 'Suporte' },
    ];
    h.metrics = resposta({ totalConversations: 6, evaluated: 6, onTime: 3, breached: 3, pending: 0 });
    h.byActor = [
      { agent_id: 'a1', queue_id: 'q1', evaluated: 2, on_time: 1, breached: 1, pending: 0 },
      { agent_id: 'a2', queue_id: 'q1', evaluated: 1, on_time: 0, breached: 1, pending: 0 },
      { agent_id: 'a3', queue_id: 'q2', evaluated: 3, on_time: 2, breached: 1, pending: 1 },
      { agent_id: 'a1', queue_id: null, evaluated: 1, on_time: 1, breached: 0, pending: 0 },
    ];

    const { result } = renderHook(() => useSLAMetrics('all'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    const filas = result.current.data?.byQueue ?? [];
    // Ordenado por volume (avaliadas + pendentes): Suporte 4, Comercial 3, Sem fila 1.
    expect(filas.map((f) => f.queueName)).toEqual(['Suporte', 'Comercial', 'Sem fila']);
    expect(filas[0].firstResponse).toEqual({ total: 3, onTime: 2, breached: 1, pending: 1, rate: 66.7 });
    expect(filas[1].firstResponse).toEqual({ total: 3, onTime: 1, breached: 2, pending: 0, rate: 33.3 });
    expect(filas[2]).toMatchObject({ queueId: '', queueName: 'Sem fila', overallRate: 100 });
  });

  it('DASH-022 (eixo fila): sem nome da fila usa rótulo neutro em vez de quebrar', async () => {
    h.metrics = resposta({ totalConversations: 1, evaluated: 1, onTime: 1, breached: 0, pending: 0 });
    h.byActor = [{ agent_id: 'a1', queue_id: 'q-removida', evaluated: 1, on_time: 1, breached: 0, pending: 0 }];

    const { result } = renderHook(() => useSLAMetrics('today'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.data?.byQueue[0].queueName).toBe('Fila removida');
  });

  it('DASH-022 (eixo fila): RPC de autoria falhando não derruba as métricas do topo', async () => {
    h.metrics = resposta({ totalConversations: 3, evaluated: 3, onTime: 2, breached: 1, pending: 0 });
    h.byActorError = { message: 'function does not exist', code: 'PGRST202' };

    const { result } = renderHook(() => useSLAMetrics('today'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.isError).toBe(false);
    expect(result.current.data?.overall.totalConversations).toBe(3);
    expect(result.current.data?.byQueue).toEqual([]);
  });
});
