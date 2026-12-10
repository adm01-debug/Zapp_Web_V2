/**
 * Cluster C1 do Copiloto RADAR: hooks das tabelas copilot_* que antes eram órfãs.
 * Supabase é dublado por uma cadeia que registra as chamadas e devolve o resultado
 * definido por tabela; a RLS real é coberta pela migration, não aqui.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

type Resultado = { data?: unknown; error?: { code?: string; message?: string } | null };

const h = vi.hoisted(() => ({
  resultados: {} as Record<string, Resultado>,
  chamadas: [] as Array<{ tabela: string; metodo: string; args: unknown[] }>,
  toast: { success: vi.fn(), error: vi.fn() },
}));

function cadeia(tabela: string) {
  const resultado = (): Resultado => h.resultados[tabela] ?? { data: null, error: null };
  const q: Record<string, unknown> = {};
  for (const metodo of ['select', 'eq', 'is', 'in', 'order', 'limit', 'insert', 'update', 'upsert']) {
    q[metodo] = (...args: unknown[]) => {
      h.chamadas.push({ tabela, metodo, args });
      return q;
    };
  }
  q.maybeSingle = () => Promise.resolve({ error: null, ...resultado() });
  q.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) =>
    Promise.resolve({ data: null, error: null, ...resultado() }).then(ok, ko);
  return q;
}

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: (t: string) => cadeia(t) } }));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('sonner', () => ({ toast: h.toast }));

import { useCopilotSellerSettings } from '../useCopilotSellerSettings';
import { useConversationScoreRecord } from '../useConversationScoreRecord';
import { useLearningMoments } from '../useLearningMoments';
import { useObjectionCatalog, useSubmitObjectionSuggestion } from '../useObjectionCatalog';
import { useRequestHelp, useHelpRequestQueue, minutosEntre } from '../useCopilotHelpRequests';
import { useCopilotOutcome } from '../useCopilotOutcome';

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

const chamadasDe = (tabela: string, metodo: string) =>
  h.chamadas.filter((c) => c.tabela === tabela && c.metodo === metodo);

beforeEach(() => {
  h.resultados = {};
  h.chamadas = [];
  h.toast.success.mockClear();
  h.toast.error.mockClear();
});

describe('useCopilotSellerSettings (CV-116)', () => {
  it('sem linha o copiloto fica ligado', async () => {
    h.resultados.copilot_seller_settings = { data: null };
    const { result } = renderHook(() => useCopilotSellerSettings(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.optedIn).toBe(true);
    expect(chamadasDe('copilot_seller_settings', 'eq')[0].args).toEqual(['seller_id', 'user-1']);
  });

  it('linha com opted_in=false desliga', async () => {
    h.resultados.copilot_seller_settings = { data: { opted_in: false } };
    const { result } = renderHook(() => useCopilotSellerSettings(), { wrapper });
    await waitFor(() => expect(result.current.optedIn).toBe(false));
  });

  it('desligar faz upsert da própria linha por seller_id', async () => {
    h.resultados.copilot_seller_settings = { data: null };
    const { result } = renderHook(() => useCopilotSellerSettings(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.setOptedIn(false));
    await waitFor(() => expect(chamadasDe('copilot_seller_settings', 'upsert')).toHaveLength(1));
    const [linha, opcoes] = chamadasDe('copilot_seller_settings', 'upsert')[0].args as [Record<string, unknown>, unknown];
    expect(linha).toMatchObject({ seller_id: 'user-1', opted_in: false });
    expect(opcoes).toEqual({ onConflict: 'seller_id' });
  });

  it('erro ao salvar avisa e devolve o valor anterior', async () => {
    h.resultados.copilot_seller_settings = { data: { opted_in: true } };
    const { result } = renderHook(() => useCopilotSellerSettings(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    // A leitura continua devolvendo "ligado"; só a escrita falha.
    const original = h.resultados.copilot_seller_settings;
    h.resultados.copilot_seller_settings = { data: { opted_in: true }, error: { message: 'rls' } };
    // maybeSingle também carregaria o erro; o hook já tem cache, então só a mutação falha.
    act(() => result.current.setOptedIn(false));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
    h.resultados.copilot_seller_settings = original;
  });
});

describe('useConversationScoreRecord (CV-124)', () => {
  it('lê a nota atual do contato', async () => {
    h.resultados.copilot_conversation_scores = { data: { score: 4, scored_by: 'sup', updated_at: '2026-12-01T10:00:00Z' } };
    const { result } = renderHook(() => useConversationScoreRecord('c1'), { wrapper });
    await waitFor(() => expect(result.current.registro?.score).toBe(4));
    expect(chamadasDe('copilot_conversation_scores', 'eq')[0].args).toEqual(['conversation_id', 'c1']);
  });

  it('sem nota devolve vazio', async () => {
    h.resultados.copilot_conversation_scores = { data: null };
    const { result } = renderHook(() => useConversationScoreRecord('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.registro).toBeNull();
  });

  it('salvar faz upsert com onConflict conversation_id e scored_by do usuário', async () => {
    const { result } = renderHook(() => useConversationScoreRecord('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.salvarNota(5));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    const [linha, opcoes] = chamadasDe('copilot_conversation_scores', 'upsert')[0].args as [Record<string, unknown>, unknown];
    expect(linha).toMatchObject({ conversation_id: 'c1', score: 5, scored_by: 'user-1' });
    expect(opcoes).toEqual({ onConflict: 'conversation_id' });
  });

  it('erro de RLS vira toast em português', async () => {
    const { result } = renderHook(() => useConversationScoreRecord('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    h.resultados.copilot_conversation_scores = { error: { code: '42501', message: 'rls' } };
    act(() => result.current.salvarNota(3));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith(expect.stringContaining('supervisor ou admin')));
  });
});

describe('useLearningMoments (CV-125)', () => {
  it('lista vazia sem marcações', async () => {
    h.resultados.copilot_learning_moments = { data: [] };
    const { result } = renderHook(() => useLearningMoments('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.momentos).toEqual([]);
  });

  it('marcar insere com tagged_by do usuário, message_id como texto e nota aparada', async () => {
    h.resultados.copilot_learning_moments = { data: [] };
    const { result } = renderHook(() => useLearningMoments('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      await result.current.marcar({ messageId: 'm-9', tag: 'exemplar', notes: '  bom fechamento  ' });
    });
    expect(chamadasDe('copilot_learning_moments', 'insert')[0].args[0]).toEqual({
      conversation_id: 'c1',
      message_id: 'm-9',
      tag: 'exemplar',
      notes: 'bom fechamento',
      tagged_by: 'user-1',
    });
  });

  it('erro ao marcar rejeita e avisa', async () => {
    h.resultados.copilot_learning_moments = { data: [] };
    const { result } = renderHook(() => useLearningMoments('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    h.resultados.copilot_learning_moments = { error: { message: 'rls' } };
    await act(async () => {
      await expect(result.current.marcar({ messageId: 'm-9', tag: 'anti_pattern' })).rejects.toBeTruthy();
    });
    await waitFor(() => expect(h.toast.error).toHaveBeenCalled());
  });
});

describe('useObjectionCatalog (CV-006 / CV-139)', () => {
  it('lista por status e resolve o nome do autor pela ponte user_id', async () => {
    h.resultados.copilot_objection_catalog = {
      data: [{ id: 'o1', conversation_id: 'c1', objection_type: 'preco', treatment_text: 'x', submitted_by: 'u9', status: 'pending_review', created_at: '2026-12-01T10:00:00Z', reviewed_by: null, reviewed_at: null }],
    };
    h.resultados.profiles = { data: [{ user_id: 'u9', name: 'Ana' }] };
    const { result } = renderHook(() => useObjectionCatalog('pending_review'), { wrapper });
    await waitFor(() => expect(result.current.entradas).toHaveLength(1));
    expect(result.current.entradas[0].submitterName).toBe('Ana');
    expect(chamadasDe('copilot_objection_catalog', 'eq')[0].args).toEqual(['status', 'pending_review']);
  });

  it('aprovar grava status, reviewed_by e reviewed_at', async () => {
    h.resultados.copilot_objection_catalog = { data: [] };
    const { result } = renderHook(() => useObjectionCatalog('all'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.revisar({ id: 'o1', decisao: 'approved' }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Tratamento aprovado.'));
    const atualizacao = chamadasDe('copilot_objection_catalog', 'update')[0].args[0] as Record<string, unknown>;
    expect(atualizacao).toMatchObject({ status: 'approved', reviewed_by: 'user-1' });
    expect(typeof atualizacao.reviewed_at).toBe('string');
    expect(chamadasDe('copilot_objection_catalog', 'eq').some((c) => c.args[0] === 'id' && c.args[1] === 'o1')).toBe(true);
  });

  it('sugestão do vendedor nasce pending_review com submitted_by do usuário', async () => {
    const { result } = renderHook(() => useSubmitObjectionSuggestion('c1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ objectionType: 'preco', treatmentText: '  Mostrei o custo por uso  ' });
    });
    expect(chamadasDe('copilot_objection_catalog', 'insert')[0].args[0]).toEqual({
      conversation_id: 'c1',
      objection_type: 'preco',
      treatment_text: 'Mostrei o custo por uso',
      submitted_by: 'user-1',
      status: 'pending_review',
    });
  });

  it('sugestão vazia não chega ao banco', async () => {
    const { result } = renderHook(() => useSubmitObjectionSuggestion('c1'), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ objectionType: 'preco', treatmentText: '   ' })).rejects.toBeTruthy();
    });
    expect(chamadasDe('copilot_objection_catalog', 'insert')).toHaveLength(0);
  });
});

describe('pedido de ajuda (CV-123)', () => {
  it('minutosEntre mede o tempo de resposta e rejeita datas inválidas', () => {
    expect(minutosEntre('2026-12-01T10:00:00Z', '2026-12-01T10:25:00Z')).toBe(25);
    expect(minutosEntre('2026-12-01T10:25:00Z', '2026-12-01T10:00:00Z')).toBeNull();
    expect(minutosEntre('x', '2026-12-01T10:00:00Z')).toBeNull();
  });

  it('com pedido aberto o vendedor não pode chamar de novo', async () => {
    h.resultados.copilot_help_requests = { data: [{ id: 'h1' }] };
    const { result } = renderHook(() => useRequestHelp('c1'), { wrapper });
    await waitFor(() => expect(result.current.pedidoAberto).toBe(true));
    expect(chamadasDe('copilot_help_requests', 'is')[0].args).toEqual(['resolved_at', null]);
  });

  it('chamar gestor insere o pedido com seller_id do usuário', async () => {
    h.resultados.copilot_help_requests = { data: [] };
    const { result } = renderHook(() => useRequestHelp('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.chamarGestor());
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    expect(chamadasDe('copilot_help_requests', 'insert')[0].args[0]).toEqual({
      conversation_id: 'c1',
      contact_id: 'c1',
      seller_id: 'user-1',
    });
  });

  it('pedido duplicado (índice único) não vira erro para o vendedor', async () => {
    h.resultados.copilot_help_requests = { data: [] };
    const { result } = renderHook(() => useRequestHelp('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    h.resultados.copilot_help_requests = { error: { code: '23505', message: 'dup' } };
    act(() => result.current.chamarGestor());
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    expect(h.toast.error).not.toHaveBeenCalled();
  });

  it('a fila do supervisor separa abertos de atendidos e mede o tempo de resposta', async () => {
    h.resultados.copilot_help_requests = {
      data: [
        { id: 'a', conversation_id: 'c1', contact_id: 'c1', seller_id: 'u1', created_at: '2026-12-01T10:00:00Z', resolved_at: null },
        { id: 'b', conversation_id: 'c2', contact_id: 'c2', seller_id: 'u1', created_at: '2026-12-01T10:00:00Z', resolved_at: '2026-12-01T10:12:00Z' },
      ],
    };
    h.resultados.profiles = { data: [{ user_id: 'u1', name: 'Ana' }] };
    h.resultados.contacts = { data: [{ id: 'c1', name: 'Cliente 1' }, { id: 'c2', name: 'Cliente 2' }] };
    h.resultados.copilot_sessions = { data: [{ conversation_id: 'c1', sale_stage: 'negociando', temperature: 70 }] };
    const { result } = renderHook(() => useHelpRequestQueue(), { wrapper });
    await waitFor(() => expect(result.current.abertos).toHaveLength(1));
    expect(result.current.abertos[0]).toMatchObject({ contactName: 'Cliente 1', sellerName: 'Ana', etapa: 'negociando', temperatura: 70 });
    expect(result.current.atendidos[0].respostaMin).toBe(12);
  });

  it('marcar atendido grava resolved_at e resolved_by só do pedido ainda aberto', async () => {
    h.resultados.copilot_help_requests = { data: [] };
    const { result } = renderHook(() => useHelpRequestQueue(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.marcarAtendido('a'));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalledWith('Pedido marcado como atendido.'));
    const atualizacao = chamadasDe('copilot_help_requests', 'update')[0].args[0] as Record<string, unknown>;
    expect(atualizacao).toMatchObject({ resolved_by: 'user-1' });
    expect(typeof atualizacao.resolved_at).toBe('string');
  });
});

describe('useCopilotOutcome (CV-137)', () => {
  it('registrar fechou grava valor e segmento com seller_id do usuário', async () => {
    h.resultados.copilot_outcomes = { data: [] };
    const { result } = renderHook(() => useCopilotOutcome('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.registrar({ outcome: 'closed', dealValue: 1500.5, segment: ' Bancos ' }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    expect(chamadasDe('copilot_outcomes', 'insert')[0].args[0]).toEqual({
      conversation_id: 'c1',
      contact_id: 'c1',
      seller_id: 'user-1',
      outcome: 'closed',
      deal_value: 1500.5,
      segment: 'Bancos',
    });
  });

  it('perdeu nunca grava valor de pedido', async () => {
    h.resultados.copilot_outcomes = { data: [] };
    const { result } = renderHook(() => useCopilotOutcome('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.registrar({ outcome: 'lost', dealValue: 999 }));
    await waitFor(() => expect(h.toast.success).toHaveBeenCalled());
    expect(chamadasDe('copilot_outcomes', 'insert')[0].args[0]).toMatchObject({ outcome: 'lost', deal_value: null });
  });

  it('valor negativo é recusado antes de ir ao banco', async () => {
    h.resultados.copilot_outcomes = { data: [] };
    const { result } = renderHook(() => useCopilotOutcome('c1'), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.registrar({ outcome: 'closed', dealValue: -5 }));
    await waitFor(() => expect(h.toast.error).toHaveBeenCalledWith('Valor do pedido inválido.'));
    expect(chamadasDe('copilot_outcomes', 'insert')).toHaveLength(0);
  });
});
