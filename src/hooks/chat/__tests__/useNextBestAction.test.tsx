import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

type Row = Record<string, unknown>;
interface TableConfig { rows: Row[]; error: { message: string } | null }
interface QueryLog {
  table: string;
  filters: Array<{ op: string; col: string; val: unknown }>;
  order: { col: string; asc: boolean } | null;
  limit: number | null;
}

const h = vi.hoisted(() => ({
  tables: {} as Record<string, TableConfig>,
  queries: [] as QueryLog[],
}));

/**
 * Stub de PostgREST: conta/filtra como o backend real (o filtro por status é
 * aplicado à fixture), em vez de devolver sempre o mesmo valor. É o que permite
 * provar que a leitura com o status errado devolve zero.
 */
vi.mock('@/integrations/supabase/client', () => {
  const makeBuilder = (table: string) => {
    const filters: QueryLog['filters'] = [];
    const entry: QueryLog = { table, filters, order: null, limit: null };
    h.queries.push(entry);

    const cfg = (): TableConfig => h.tables[table] ?? { rows: [], error: null };

    const matching = () =>
      cfg().rows.filter((row) =>
        filters.every((f) => {
          const value = row[f.col];
          if (f.op === 'eq') return value === f.val;
          if (f.op === 'in') return (f.val as unknown[]).includes(value);
          if (f.op === 'gte') return String(value) >= String(f.val);
          return true;
        }),
      );

    // Ordena/limita de verdade: é o que permite provar que o hook lê a linha MAIS
    // RECENTE de `conversation_sla` e não a primeira que o dublê devolver.
    const orderedRows = () => {
      const rows = matching();
      if (!entry.order) return rows;
      const { col, asc } = entry.order;
      return [...rows].sort((a, b) => {
        const av = String(a[col] ?? '');
        const bv = String(b[col] ?? '');
        return asc ? av.localeCompare(bv) : bv.localeCompare(av);
      });
    };

    const finalRows = () => {
      const rows = orderedRows();
      return entry.limit === null ? rows : rows.slice(0, entry.limit);
    };

    const result = () => {
      const { error } = cfg();
      if (error) return { data: null, count: null, error };
      const rows = finalRows();
      return { data: rows, count: rows.length, error: null };
    };

    const builder = {
      select: () => builder,
      eq: (col: string, val: unknown) => { filters.push({ op: 'eq', col, val }); return builder; },
      in: (col: string, val: unknown) => { filters.push({ op: 'in', col, val }); return builder; },
      gte: (col: string, val: unknown) => { filters.push({ op: 'gte', col, val }); return builder; },
      order: (col: string, opts?: { ascending?: boolean }) => {
        entry.order = { col, asc: opts?.ascending !== false };
        return builder;
      },
      limit: (n: number) => { entry.limit = n; return builder; },
      maybeSingle: () => {
        const { error } = cfg();
        if (error) return Promise.resolve({ data: null, error });
        const rows = finalRows();
        // PostgREST: `.maybeSingle()` SEM limite estoura quando há mais de uma linha.
        if (entry.limit === null && rows.length > 1) {
          return Promise.resolve({
            data: null,
            error: { message: 'JSON object requested, multiple (or no) rows returned' },
          });
        }
        return Promise.resolve({ data: rows[0] ?? null, error: null });
      },
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve),
    };
    return builder;
  };

  return { supabase: { from: (table: string) => makeBuilder(table) } };
});

import { useNextBestAction, OPEN_TASK_STATUSES, nextBestActionKey } from '@/hooks/chat/useNextBestAction';
import { act } from '@testing-library/react';

const CONTACT = 'c1';

function emptyTables() {
  h.tables = {
    messages: { rows: [], error: null },
    conversation_tasks: { rows: [], error: null },
    conversation_sla: { rows: [], error: null },
    conversation_memory: { rows: [], error: null },
  };
  h.queries = [];
}

async function render(contactId = CONTACT) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children);
  const hook = renderHook(() => useNextBestAction(contactId, 'Maria Silva'), { wrapper });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook.result.current.actions;
}

describe('useNextBestAction', () => {
  beforeEach(() => {
    emptyTables();
  });

  it('conta como abertas as tarefas do domínio atual do quadro (todo/doing/waiting) e ignora done/cancelled', async () => {
    h.tables.conversation_tasks = {
      rows: [
        { id: 't1', contact_id: CONTACT, status: 'todo' },
        { id: 't2', contact_id: CONTACT, status: 'doing' },
        { id: 't3', contact_id: CONTACT, status: 'waiting' },
        { id: 't4', contact_id: CONTACT, status: 'done' },
        { id: 't5', contact_id: CONTACT, status: 'cancelled' },
      ],
      error: null,
    };

    const actions = await render();

    expect(actions.some(a => a.type === 'complete_tasks' && a.label === 'Completar 3 tarefa(s)')).toBe(true);
    expect(actions.some(a => a.type === 'upsell')).toBe(false);
    expect(OPEN_TASK_STATUSES).toEqual(['backlog', 'todo', 'doing', 'waiting']);
  });

  it('consulta conversation_tasks pelo domínio de status atual, não pelo extinto "pending"', async () => {
    await render();

    const taskQuery = h.queries.find(q => q.table === 'conversation_tasks');
    expect(taskQuery).toBeDefined();

    const statusFilter = taskQuery?.filters.find(f => f.col === 'status');
    expect(statusFilter).toBeDefined();
    expect(statusFilter?.op).toBe('in');
    expect(statusFilter?.val).toEqual(expect.arrayContaining(['backlog', 'todo', 'doing', 'waiting']));
    expect(statusFilter?.val).not.toContain('pending');
  });

  it('falha de leitura vira aviso explícito e nunca "sem ações urgentes"', async () => {
    const failure = { message: 'permission denied' };
    h.tables = {
      messages: { rows: [], error: failure },
      conversation_tasks: { rows: [], error: failure },
      conversation_sla: { rows: [], error: failure },
      conversation_memory: { rows: [], error: failure },
    };

    const actions = await render();

    expect(actions.some(a => a.type === 'data_unavailable')).toBe(true);
    expect(actions.some(a => a.type === 'upsell')).toBe(false);
    expect(actions.some(a => a.type === 'data_unavailable' && a.priority === 'high')).toBe(true);
  });

  it('erro em uma fonte não apaga as ações das fontes que responderam, mas mantém o aviso', async () => {
    h.tables = {
      messages: {
        rows: [
          {
            id: 'm1',
            contact_id: CONTACT,
            sender: 'contact',
            created_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
          },
        ],
        error: null,
      },
      conversation_tasks: { rows: [], error: { message: 'timeout' } },
      conversation_sla: { rows: [], error: null },
      conversation_memory: { rows: [], error: null },
    };

    const actions = await render();

    expect(actions.some(a => a.type === 'respond')).toBe(true);
    expect(actions.some(a => a.type === 'data_unavailable')).toBe(true);
    expect(actions.some(a => a.type === 'upsell')).toBe(false);
  });

  it('IA-091: promessa/pendência no formato com origem mostra o texto, nunca "[object Object]"', async () => {
    h.tables.conversation_memory = {
      rows: [{
        contact_id: CONTACT,
        promises_made: [{ texto: 'Enviar amostra', origem: 'humano', natureza: 'declarado', autor_profile_id: 'p1', em: null }],
        pending_items: [{ texto: 'Confirmar CNPJ', origem: 'humano', natureza: 'hipotese', autor_profile_id: null, em: null }],
      }],
      error: null,
    };
    const actions = await render();

    expect(actions.find(a => a.type === 'fulfill_promise')?.description).toBe('Enviar amostra');
    expect(actions.find(a => a.type === 'resolve_pending')?.description).toBe('Confirmar CNPJ');
  });

  it('contato sem pendência e sem falha continua recebendo a sugestão de oportunidade', async () => {
    const actions = await render();

    expect(actions).toHaveLength(1);
    expect(actions[0].type).toBe('upsell');
  });

  it('só a primeira resposta estourada sugere escalar, nomeando esse prazo', async () => {
    h.tables.conversation_sla = {
      rows: [{ contact_id: CONTACT, first_response_breached: true, resolution_breached: false }],
      error: null,
    };

    const actions = await render();
    const escalate = actions.filter(a => a.type === 'escalate');

    expect(escalate).toHaveLength(1);
    expect(escalate[0].description).toBe('Primeira resposta atrasada');
    expect(escalate[0].priority).toBe('high');
  });

  it('prazo de resolução estourado NÃO sugere escalar (fora de escopo)', async () => {
    h.tables.conversation_sla = {
      rows: [{ contact_id: CONTACT, first_response_breached: false, resolution_breached: true }],
      error: null,
    };

    const actions = await render();

    expect(actions.some(a => a.type === 'escalate')).toBe(false);
    expect(actions.some(a => a.type === 'data_unavailable')).toBe(false);
    expect(actions.some(a => a.type === 'upsell')).toBe(true);
  });

  it('1ª resposta e resolução estouradas juntas geram uma única sugestão, nomeando a 1ª resposta', async () => {
    h.tables.conversation_sla = {
      rows: [{ contact_id: CONTACT, first_response_breached: true, resolution_breached: true }],
      error: null,
    };

    const actions = await render();
    const escalate = actions.filter(a => a.type === 'escalate');

    expect(escalate).toHaveLength(1);
    expect(escalate[0].description).toBe('Primeira resposta atrasada');
    expect(escalate[0].label).toBe('Escalar para supervisor');
  });

  it('nenhum prazo estourado não sugere escalar', async () => {
    h.tables.conversation_sla = {
      rows: [{ contact_id: CONTACT, first_response_breached: false, resolution_breached: false }],
      error: null,
    };

    const actions = await render();

    expect(actions.some(a => a.type === 'escalate')).toBe(false);
    expect(actions.some(a => a.type === 'upsell')).toBe(true);
  });

  it('com várias linhas de SLA lê a mais recente (order created_at desc + limit 1) e não perde o alerta', async () => {
    h.tables.conversation_sla = {
      rows: [
        { contact_id: CONTACT, first_response_breached: false, created_at: '2026-10-01T10:00:00Z' },
        { contact_id: CONTACT, first_response_breached: false, created_at: '2026-10-05T10:00:00Z' },
        { contact_id: CONTACT, first_response_breached: true, created_at: '2026-10-09T10:00:00Z' },
      ],
      error: null,
    };

    const actions = await render();
    const escalate = actions.filter(a => a.type === 'escalate');

    expect(escalate).toHaveLength(1);
    expect(escalate[0].description).toBe('Primeira resposta atrasada');
    expect(actions.some(a => a.type === 'data_unavailable')).toBe(false);

    const slaQuery = h.queries.find(q => q.table === 'conversation_sla');
    expect(slaQuery?.order).toEqual({ col: 'created_at', asc: false });
    expect(slaQuery?.limit).toBe(1);
  });

  it('sem nenhuma linha de SLA não escala nem aponta falha de leitura', async () => {
    const actions = await render();

    expect(actions.some(a => a.type === 'escalate')).toBe(false);
    expect(actions.some(a => a.type === 'data_unavailable')).toBe(false);
    expect(actions.some(a => a.type === 'upsell')).toBe(true);
  });

  it('erro de leitura do SLA vira aviso explícito, sem escalar nem sugerir oportunidade', async () => {
    h.tables.conversation_sla = { rows: [], error: { message: 'permission denied' } };

    const actions = await render();

    expect(actions.some(a => a.type === 'data_unavailable')).toBe(true);
    expect(actions.some(a => a.type === 'escalate')).toBe(false);
    expect(actions.some(a => a.type === 'upsell')).toBe(false);
  });

  it('P1-8: três montagens do mesmo contato dividem UMA leitura de cada fonte', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children);
    const hook = renderHook(() => [
      useNextBestAction(CONTACT, 'Maria Silva'),
      useNextBestAction(CONTACT, 'Maria Silva'),
      useNextBestAction(CONTACT, 'Maria'),
    ], { wrapper });
    await waitFor(() => expect(hook.result.current.every((r) => !r.loading)).toBe(true));

    expect(h.queries.filter((q) => q.table === 'messages')).toHaveLength(1);
    expect(h.queries.filter((q) => q.table === 'conversation_tasks')).toHaveLength(1);
    expect(h.queries.filter((q) => q.table === 'conversation_sla')).toHaveLength(1);
    expect(h.queries.filter((q) => q.table === 'conversation_memory')).toHaveLength(1);
  });

  it('P1-8: "Responder agora" some depois da resposta quando o painel invalida a chave', async () => {
    h.tables.messages = {
      rows: [{ id: 'm1', contact_id: CONTACT, sender: 'contact', created_at: new Date(Date.now() - 3 * 3600_000).toISOString() }],
      error: null,
    };
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children);
    const hook = renderHook(() => useNextBestAction(CONTACT, 'Maria Silva'), { wrapper });
    await waitFor(() => expect(hook.result.current.actions.some((a) => a.type === 'respond')).toBe(true));

    // O atendente respondeu: a mensagem mais recente agora é do agente.
    h.tables.messages.rows.push({ id: 'm2', contact_id: CONTACT, sender: 'agent', created_at: new Date().toISOString() });
    await act(async () => { await qc.invalidateQueries({ queryKey: nextBestActionKey(CONTACT) }); });

    await waitFor(() => expect(hook.result.current.actions.some((a) => a.type === 'respond')).toBe(false));
  });
});
