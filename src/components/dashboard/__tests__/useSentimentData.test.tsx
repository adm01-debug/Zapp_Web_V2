import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

// Regressão do bug de 25/09 (PR #764): fetchData era referenciado no
// useEffect antes de sua declaração (const). Naquela versão isso não
// chegava a virar ReferenceError em runtime (o efeito só roda depois do
// corpo do componente terminar), mas travava o lint ratchet
// (react-hooks/immutability) e, na versão final, fetchData virou
// useCallback com o useEffect dependendo de [fetchData] — se essa ordem
// for invertida de novo, a própria avaliação do array de deps do
// useEffect (síncrona, durante o render) lança um ReferenceError real.
// Este arquivo monta o hook de verdade para pegar isso antes do CI.

const h = vi.hoisted(() => ({ rpc: vi.fn(), analyses: vi.fn(), profiles: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (...args: unknown[]) => h.rpc(...args),
    from: (table: string) => {
      if (table === 'conversation_analyses') {
        // HZ2-003: a leitura agora pagina (`.range`), então o mock precisa
        // ser um construtor encadeável que responde por página.
        const chain: Record<string, unknown> = {};
        chain.gte = () => chain;
        chain.order = () => chain;
        chain.range = (from: number, to: number) => h.analyses(from, to);
        return { select: () => chain };
      }
      if (table === 'profiles') {
        return { select: () => ({ eq: () => h.profiles() }) };
      }
      throw new Error(`tabela inesperada no mock: ${table}`);
    },
  },
}));
vi.mock('@/lib/logger', () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
  getLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), withCorrelation: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })) })),}));

import { useSentimentData } from '../useSentimentData';

describe('useSentimentData', () => {
  beforeEach(() => {
    h.rpc.mockReset();
    h.analyses.mockReset();
    h.profiles.mockReset();
    h.rpc.mockResolvedValue({ data: [], error: null });
    h.analyses.mockResolvedValue({ data: [], error: null });
    h.profiles.mockResolvedValue({ data: [], error: null });
  });

  it('monta sem lançar exceção e sai do loading (guarda contra TDZ de fetchData no useEffect)', async () => {
    const { result } = renderHook(() => useSentimentData('7'));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.alerts).toEqual([]);
    expect(result.current.analyses).toEqual([]);
    expect(h.rpc).toHaveBeenCalledWith('dashboard_sentiment_alerts', expect.objectContaining({ p_since: expect.any(String) }));
  });

  it('erro na RPC é capturado — nunca escapa do hook e loading sempre volta a false', async () => {
    h.rpc.mockResolvedValue({ data: null, error: new Error('rpc indisponível') });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.alerts).toEqual([]);
    expect(result.current.isError).toBe(true);
    expect(result.current.error?.message).toBe('rpc indisponível');
    expect(result.current.incomplete).toBe(false);
  });

  it('falha na leitura secundária de agentes mantém os dados principais e sinaliza leitura incompleta', async () => {
    h.rpc.mockResolvedValue({
      data: [{ id: 'a1', entity_id: 'contact-1', created_at: '2026-09-25T00:00:00.000Z', details: { sentiment_score: 12 } }],
      error: null,
    });
    h.profiles.mockResolvedValue({ data: null, error: new Error('perfis indisponíveis') });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.stats.totalAlerts).toBe(1);
    expect(result.current.isError).toBe(false);
    expect(result.current.incomplete).toBe(true);
    expect(result.current.agentData).toEqual([]);

    h.profiles.mockResolvedValue({ data: [{ id: 'ag1', name: 'Ana', avatar_url: null }], error: null });
    await result.current.fetchData();
    await waitFor(() => expect(result.current.incomplete).toBe(false));
    expect(result.current.agents).toHaveLength(1);
  });

  it('mapeia os alertas da RPC (id/entity_id/created_at/details) para o shape do hook', async () => {
    h.rpc.mockResolvedValue({
      data: [{ id: 'a1', entity_id: 'contact-1', created_at: '2026-09-25T00:00:00.000Z', details: { sentiment_score: 12, agent_name: 'Ana' } }],
      error: null,
    });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.alerts).toEqual([
      { id: 'a1', contactId: 'contact-1', createdAt: '2026-09-25T00:00:00.000Z', sentiment_score: 12, agent_name: 'Ana' },
    ]);
    expect(result.current.stats.criticalAlerts).toBe(1);
  });

  it('refazer o fetch manualmente (fetchData) não lança e mantém referência estável entre renders com o mesmo período', async () => {
    const { result, rerender } = renderHook(({ period }) => useSentimentData(period), { initialProps: { period: '7' } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const firstFetchData = result.current.fetchData;
    rerender({ period: '7' });
    expect(result.current.fetchData).toBe(firstFetchData);
    await expect(result.current.fetchData()).resolves.toBeUndefined();
  });
});

// IA-023: ausência/valor inválido é EXCLUÍDO dos agregados (nunca vira 50) e
// nota 0 continua 0. Média sem nenhuma amostra válida é `null`, não 50.
describe('useSentimentData — zero e ausência (IA-023)', () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
  const analysis = (over: Record<string, unknown>) => ({
    id: String(over.id ?? 'x'),
    contact_id: 'c1',
    sentiment: 'neutro',
    sentiment_score: null,
    created_at: daysAgo(1),
    analyzed_by: null,
    ...over,
  });

  beforeEach(() => {
    h.rpc.mockReset();
    h.analyses.mockReset();
    h.profiles.mockReset();
    h.rpc.mockResolvedValue({ data: [], error: null });
    h.analyses.mockResolvedValue({ data: [], error: null });
    h.profiles.mockResolvedValue({ data: [], error: null });
  });

  it('nota ausente é excluída da média e 0 continua 0 (não vira 50)', async () => {
    h.analyses.mockResolvedValue({
      data: [
        analysis({ id: '1', sentiment_score: 80, sentiment: 'positivo' }),
        analysis({ id: '2', sentiment_score: null, sentiment: 'negativo' }),
        analysis({ id: '3', sentiment_score: 0, sentiment: 'neutro' }),
      ],
      error: null,
    });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    // (80 + 0) / 2 = 40 — o ausente NÃO entra como 50
    expect(result.current.stats.avgSentiment).toBe(40);
  });

  it('sem nenhuma amostra válida a média é null, não 50', async () => {
    h.analyses.mockResolvedValue({
      data: [analysis({ id: '1', sentiment_score: null }), analysis({ id: '2', sentiment_score: null })],
      error: null,
    });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.stats.avgSentiment).toBeNull();
  });

  it('criticidade: ausente não conta; 0 e 12 contam como crítico', async () => {
    h.rpc.mockResolvedValue({
      data: [
        { id: 'a', entity_id: 'c1', created_at: daysAgo(0), details: { sentiment_score: 12 } },
        { id: 'b', entity_id: 'c2', created_at: daysAgo(0), details: { sentiment_score: null } },
        { id: 'c', entity_id: 'c3', created_at: daysAgo(0), details: { sentiment_score: 0 } },
        { id: 'd', entity_id: 'c4', created_at: daysAgo(0), details: {} },
      ],
      error: null,
    });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.stats.criticalAlerts).toBe(2);
  });

  it('dailyData: dia sem amostra válida é null; nota 0 vira média 0', async () => {
    h.analyses.mockResolvedValue({
      data: [
        analysis({ id: 'today', sentiment_score: null, created_at: daysAgo(0) }),
        analysis({ id: 'old0', sentiment_score: 0, created_at: daysAgo(1) }),
      ],
      error: null,
    });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const byToday = result.current.dailyData[result.current.dailyData.length - 1];
    const byYesterday = result.current.dailyData[result.current.dailyData.length - 2];
    expect(byToday.avgScore).toBeNull();
    expect(byYesterday.avgScore).toBe(0);
  });

  it('agentData: ausente excluído da média e trend null quando falta metade', async () => {
    h.profiles.mockResolvedValue({ data: [{ id: 'ag1', name: 'Ana', avatar_url: null }], error: null });
    h.analyses.mockResolvedValue({
      data: [
        analysis({ id: 'f1', sentiment_score: 60, created_at: daysAgo(6), analyzed_by: 'ag1' }),
        analysis({ id: 's1', sentiment_score: null, created_at: daysAgo(1), analyzed_by: 'ag1' }),
      ],
      error: null,
    });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.agentData).toHaveLength(1);
    expect(result.current.agentData[0].avgScore).toBe(60);
    expect(result.current.agentData[0].trend).toBeNull();
  });

  it('agentData: agente só com ausentes tem média null (não 0)', async () => {
    h.profiles.mockResolvedValue({ data: [{ id: 'ag1', name: 'Ana', avatar_url: null }], error: null });
    h.analyses.mockResolvedValue({
      data: [analysis({ id: 'f1', sentiment_score: null, created_at: daysAgo(6), analyzed_by: 'ag1' })],
      error: null,
    });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.agentData[0].avgScore).toBeNull();
  });
});

// HZ2-003: o cutoff de 1000 linhas do PostgREST não pode mais definir o que o
// painel enxerga — a janela do período é lida até a última linha.
describe('useSentimentData — janela maior que o corte de 1000 linhas (HZ2-003)', () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
  const analise = (id: string) => ({
    id, contact_id: 'c1', sentiment: 'positivo', sentiment_score: 80,
    created_at: daysAgo(1), analyzed_by: null,
  });

  beforeEach(() => {
    h.rpc.mockReset();
    h.analyses.mockReset();
    h.profiles.mockReset();
    h.rpc.mockResolvedValue({ data: [], error: null });
    h.profiles.mockResolvedValue({ data: [], error: null });
  });

  it('lê todas as páginas: 1000 + 1 análise na janela contam 1001 (não 1000)', async () => {
    const paginaCheia = Array.from({ length: 1000 }, (_, i) => analise(`a-${i}`));
    const ultima = [analise('a-1000')];
    const faixas: unknown[] = [];
    h.analyses.mockImplementation((from: number) => {
      faixas.push(from);
      return Promise.resolve({ data: from === 0 ? paginaCheia : ultima, error: null });
    });

    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 15000 });

    // Segunda leitura começa onde a primeira parou (1000), não repete a página 1.
    expect(faixas).toEqual([0, 1000]);
    expect(result.current.analyses).toHaveLength(1001);
    expect(result.current.stats.totalAnalyses).toBe(1001);
    expect(result.current.stats.positiveAnalyses).toBe(1001);
  });

  it('erro na página seguinte derruba o fetch e volta o loading (não finge janela completa)', async () => {
    const paginaCheia = Array.from({ length: 1000 }, (_, i) => analise(`a-${i}`));
    h.analyses.mockImplementation((from: number) =>
      Promise.resolve(from === 0 ? { data: paginaCheia, error: null } : { data: null, error: new Error('pagina 2 falhou') }));

    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 15000 });

    expect(result.current.analyses).toEqual([]);
  });
});
// A2 — uma só convenção: linha legada em inglês (`positive`/`negative`/`neutral`,
// gravada por `ai-auto-tag` e `chatbot-l1`) tem de contar no mesmo balde do
// pt-BR canônico. Antes, a comparação era `=== 'positivo'` e essas linhas
// desapareciam de TODOS os números do painel (taxa de negativo, série diária e
// ranking por agente).
describe('useSentimentData — sentimento canônico (A2)', () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
  const analysis = (over: Record<string, unknown>) => ({
    id: String(over.id ?? 'x'),
    contact_id: 'c1',
    sentiment: 'neutro',
    sentiment_score: null,
    created_at: daysAgo(1),
    analyzed_by: null,
    ...over,
  });

  beforeEach(() => {
    h.rpc.mockReset();
    h.analyses.mockReset();
    h.profiles.mockReset();
    h.rpc.mockResolvedValue({ data: [], error: null });
    h.analyses.mockResolvedValue({ data: [], error: null });
    h.profiles.mockResolvedValue({ data: null, error: null });
  });

  it('linha legada em inglês entra na contagem e no rótulo como o pt-BR canônico', async () => {
    h.analyses.mockResolvedValue({
      data: [
        analysis({ id: '1', sentiment: 'positive', sentiment_score: 80 }),
        analysis({ id: '2', sentiment: 'negative', sentiment_score: 10 }),
        analysis({ id: '3', sentiment: 'neutral', sentiment_score: 50 }),
        analysis({ id: '4', sentiment: 'positivo', sentiment_score: 90 }),
        analysis({ id: '5', sentiment: 'negativo', sentiment_score: 5 }),
        analysis({ id: '6', sentiment: 'neutro', sentiment_score: 60 }),
      ],
      error: null,
    });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.stats.positiveAnalyses).toBe(2);
    expect(result.current.stats.negativeAnalyses).toBe(2);
    expect(result.current.stats.neutralAnalyses).toBe(2);
    // 4 de 6 negativos/não — a taxa só sai certa se o legado contar.
    expect(result.current.stats.negativeRate).toBe(33);

    const yesterday = result.current.dailyData[result.current.dailyData.length - 2];
    expect(yesterday.positive).toBe(2);
    expect(yesterday.negative).toBe(2);
    expect(yesterday.neutral).toBe(2);
  });

  it('o ranking por agente também soma o legado', async () => {
    h.profiles.mockResolvedValue({ data: [{ id: 'ag1', name: 'Ana', avatar_url: null }], error: null });
    h.analyses.mockResolvedValue({
      data: [
        analysis({ id: '1', sentiment: 'positive', sentiment_score: 70, analyzed_by: 'ag1' }),
        analysis({ id: '2', sentiment: 'positive', sentiment_score: 80, analyzed_by: 'ag1' }),
      ],
      error: null,
    });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.agentData[0]?.positive).toBe(2);
  });
});// ──────────────────────────────────────────────────────────────────────────────
// DASH-020 — minimizar dado sensível: o alerta carrega SÓ o que a tela mostra.
//
// O defeito: `formattedAlerts` era `{ id, contactId, createdAt, ...entry.details }`,
// um spread do jsonb inteiro do `audit_logs`. O `details` do alerta de sentimento
// traz telefone do cliente, nome do agente, trecho da mensagem e ids internos; a
// tela (`SentimentAlertsDashboard`, `SentimentTabContent`) usa 6 chaves e nunca o
// telefone. O DASH-020 já havia corrigido isso em `useAIStats` e deixou este de pé.
// ──────────────────────────────────────────────────────────────────────────────

describe('useSentimentData — DASH-020 (só os campos que a tela usa)', () => {
  beforeEach(() => {
    h.rpc.mockReset();
    h.analyses.mockReset();
    h.profiles.mockReset();
    h.analyses.mockResolvedValue({ data: [], error: null });
    h.profiles.mockResolvedValue({ data: [], error: null });
  });

  /** Chaves que o alerta PODE ter. Qualquer outra é vazamento. */
  const CHAVES_PERMITIDAS = [
    'id', 'contactId', 'createdAt',
    'contact_name', 'sentiment_score', 'consecutive_low', 'agent_name', 'message', 'email_sent',
  ].sort();

  it('descarta telefone e qualquer chave extra do `details`', async () => {
    h.rpc.mockResolvedValue({
      data: [{
        id: 'a1',
        entity_id: 'c1',
        created_at: '2026-12-02T12:00:00.000Z',
        details: {
          contact_name: 'Cliente Teste',
          sentiment_score: 12,
          consecutive_low: 3,
          agent_name: 'Atendente Teste',
          message: 'trecho da conversa',
          email_sent: true,
          // nada abaixo pode sair do banco para o estado do app:
          contact_phone: '+5511999999999',
          contact_id_interno: 'uuid-interno',
          conversation_id: 'uuid-conversa',
          raw_payload: { qualquer: 'coisa' },
        },
      }],
      error: null,
    });

    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.alerts).toHaveLength(1);

    const alerta = result.current.alerts[0] as unknown as Record<string, unknown>;
    expect(Object.keys(alerta).sort()).toEqual(CHAVES_PERMITIDAS);
    expect(JSON.stringify(alerta)).not.toContain('5511999999999');
    expect(JSON.stringify(alerta)).not.toContain('uuid-interno');
    expect(JSON.stringify(alerta)).not.toContain('raw_payload');

    // O que a tela usa continua chegando inteiro.
    expect(alerta.contact_name).toBe('Cliente Teste');
    expect(alerta.sentiment_score).toBe(12);
    expect(alerta.consecutive_low).toBe(3);
    expect(alerta.agent_name).toBe('Atendente Teste');
    expect(alerta.message).toBe('trecho da conversa');
    expect(alerta.email_sent).toBe(true);
  });

  it('tipo errado no `details` vira ausência, não valor inventado (IA-023)', async () => {
    h.rpc.mockResolvedValue({
      data: [{
        id: 'a2',
        entity_id: null,
        created_at: '2026-12-02T12:00:00.000Z',
        details: { contact_name: 42, sentiment_score: 'muito baixo', consecutive_low: null, email_sent: 'sim', message: '' },
      }],
      error: null,
    });

    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const alerta = result.current.alerts[0] as unknown as Record<string, unknown>;
    expect(alerta.contact_name).toBeUndefined();
    expect(alerta.sentiment_score).toBeUndefined();
    expect(alerta.consecutive_low).toBeUndefined();
    expect(alerta.email_sent).toBeUndefined();
    expect(alerta.message).toBeUndefined();
    expect(alerta.id).toBe('a2');
  });

  it('`details` nulo não lança e não inventa campo', async () => {
    h.rpc.mockResolvedValue({
      data: [{ id: 'a3', entity_id: 'c3', created_at: '2026-12-02T12:00:00.000Z', details: null }],
      error: null,
    });
    const { result } = renderHook(() => useSentimentData('7'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const alerta = result.current.alerts[0] as unknown as Record<string, unknown>;
    expect(Object.keys(alerta).sort()).toEqual(CHAVES_PERMITIDAS);
    expect(alerta.contact_name).toBeUndefined();
  });
});
