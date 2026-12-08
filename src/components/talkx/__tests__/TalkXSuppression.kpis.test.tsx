import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * X179 (TL-166) — "KPIs da supressão com janela e comparativo".
 *
 * Defeito: os quatro números do topo e o painel de proteção eram calculados no
 * navegador sobre o que a lista tinha carregado — "Opt-outs 30 dias" contava
 * `origin === 'optout'` (sem janela de 30 dias e ignorando `auto_optout`, que é
 * o único valor que o webhook grava), "Campanhas protegidas" mostrava "—" e o
 * rail mostrava o número de CONTATOS sob o rótulo "campanhas protegidas
 * automaticamente", com um '0' literal de LGPD.
 *
 * Agora os quatro leem `talkx_suppression_stats` (X176): valor, mini-barras da
 * série e variação contra o período anterior; a variação some quando o período
 * anterior é zero e "Campanhas protegidas" mostra o estado "Sem dados ainda" do
 * kit (A9) enquanto não houver campanha iniciada.
 *
 * TL-166 (refazer 1) — o caminho SEM DADOS da RPC: enquanto ela não responde
 * (carregamento, erro ou `data: null`) a tela escreve "—" nos quatro KPIs, no
 * número grande do rail e no rótulo do medidor; ausência de resposta nunca vira
 * o `0` do "0 campanhas protegidas" / "0 de 0 campanhas iniciadas".
 *
 * Vermelho antes do fix (conferido revertendo a mudança de produção):
 * "Opt-outs 30 dias" mostrava 0 (a lista mockada tem 1 bloqueio manual), o card
 * "Campanhas protegidas" mostrava "—", os KPIs 2/3 não tinham mini-barras e o
 * rail não tinha medidor.
 *
 * Vermelho do TL-166 (refazer 1), medido antes do fix com os dois testes de erro
 * e `data: null` deste arquivo: `expected '0' to be '—'` no número grande do rail
 * (e o medidor anunciava "0 de 0 campanhas iniciadas protegidas pela lista").
 */

const h = vi.hoisted(() => ({
  rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
  stats: null as unknown,
  /** Erro devolvido pela RPC: o caminho "sem dados" desta tela. */
  statsError: null as { message: string } | null,
  /** RPC que nunca responde: a tela fica no carregamento. */
  pending: false,
}));

/** Uma linha na lista de supressão: o defeito é justamente contar por ela. */
const blacklistRow = {
  id: 'bl-1',
  contact_id: 'c1',
  reason: 'Bloqueio manual',
  blocked_by: 'p1',
  created_at: '2026-09-01T10:00:00.000Z',
  origin: 'manual',
  campaign_id: null,
  removed_by: null,
  removed_at: null,
  contacts: { name: 'Ana Souza', phone: '+551****0001', company: null, avatar_url: null },
};

vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.is = () => chain;
  chain.not = () => chain;
  chain.eq = () => chain;
  // thenable (a lista) + .limit (a busca do modal), como no cliente real
  chain.order = () => Object.assign(Promise.resolve({ data: [blacklistRow], error: null }), {
    limit: () => Promise.resolve({ data: [], error: null }),
  });
  chain.limit = () => Promise.resolve({ data: [], error: null });
  return {
    supabase: {
      auth: { getUser: () => Promise.resolve({ data: { user: null }, error: null }) },
      from: () => chain,
      rpc: (fn: string, args: Record<string, unknown>) => {
        h.rpcCalls.push({ fn, args });
        if (h.pending) return new Promise(() => {});
        return Promise.resolve({ data: h.stats, error: h.statsError });
      },
    },
  };
});

// X176: a lista e a trilha agora são RPCs; este arquivo prova os KPIs, então
// as duas leem o mock que já existia (a RPC devolve `h.stats`, que só importa aqui).
vi.mock('@/hooks/integrations/useTalkXSuppression', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/hooks/integrations/useTalkXSuppression')>();
  return {
    ...real,
    useTalkXSuppressionList: () => ({ rows: [], total: 0, isLoading: false, isError: false, error: null, refetch: vi.fn() }),
    useTalkXSuppressionActivity: () => ({ items: [], total: 0, isLoading: false, isError: false, error: null, refetch: vi.fn() }),
  };
});

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: () => ({
    insert: () => Promise.resolve({ error: null }),
    select: () => Promise.resolve({ data: [], error: null }),
  }),
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'auth-1' }, profile: { id: 'p1' }, session: null, loading: false }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { TalkXSuppression } from '../TalkXSuppression';

/** Resposta de `talkx_suppression_stats` com os números do mock da tela 06. */
function statsFixture(over: Record<string, Record<string, unknown>> = {}) {
  return {
    active: { value: 4892, previous: 4368, series: [120, 180, 140, 200, 160, 90, 110, 240] },
    optouts: { value: 3, previous: 0, series: [0, 1, 1, 1, 0, 0, 0, 0] },
    manual: { value: 892, previous: 850, series: [10, 12, 9, 14, 11, 8, 13, 15] },
    protected: { value: 126, previous: 107, series: [1, 2, 3, 4, 5, 6, 7, 8], total_started: 130 },
    ...over,
  };
}

function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TalkXSuppression />
    </QueryClientProvider>,
  );
}

/** O card do KPI pelo rótulo — o <p> do rótulo é filho direto do card. */
async function kpiCard(label: string): Promise<HTMLElement> {
  const labelEl = await screen.findByText(label);
  return labelEl.closest('[data-testid="kpi-card"]') as HTMLElement;
}

function valueOf(card: HTMLElement): string {
  return within(card).getByTestId('kpi-value').textContent ?? '';
}

/**
 * Estado SEM DADOS do cartão TL-166: a RPC `talkx_suppression_stats` não entregou
 * nada (erro, `data: null` ou ainda carregando). Nesse caminho a tela não pode
 * transformar ausência de resposta em `0` — nem nos quatro KPIs, nem no número
 * grande do Centro de proteção — e o medidor não pode anunciar
 * "0 de 0 campanhas iniciadas".
 */
async function expectSemNumeroInventado() {
  const valores = await waitFor(() => {
    const nodes = screen.getAllByTestId('kpi-value');
    expect(nodes).toHaveLength(4);
    return nodes;
  });
  valores.forEach((node) => expect(node.textContent).toBe('—'));

  // o número grande do rail também é "—", e não o "0 campanhas protegidas" da recusa
  const rail = screen.getByTestId('rail-protected-value');
  expect(rail.textContent).toBe('—');

  // nenhum elemento da tela anuncia a fração "0 de 0 campanhas iniciadas"
  expect(screen.queryByLabelText(/0 de 0/)).toBeNull();
  expect(screen.queryByLabelText(/campanhas iniciadas protegidas pela lista/)).toBeNull();

  // o medidor recebe o estado explícito sem dados em vez de inventar a fração
  const gauge = screen.getByTestId('protection-gauge');
  expect(gauge.getAttribute('aria-label')).toBe('Sem dados de campanhas iniciadas');
}

describe('TalkXSuppression · KPIs da supressão (X179)', () => {
  beforeEach(() => {
    h.rpcCalls.length = 0;
    h.stats = statsFixture();
    h.statsError = null;
    h.pending = false;
  });

  it('lê os quatro números de talkx_suppression_stats, não da lista carregada', async () => {
    renderView();

    await waitFor(() => {
      expect(valueOf(document.querySelector('[data-testid="kpi-card"]') as HTMLElement)).toBe('4.892');
    });
    const optoutsCard = await kpiCard('Opt-outs 30 dias');
    await waitFor(() => expect(valueOf(optoutsCard)).toBe('3'));
    const manualCard = await kpiCard('Bloqueios manuais');
    await waitFor(() => expect(valueOf(manualCard)).toBe('892'));
    const protegidasCard = await kpiCard('Campanhas protegidas');
    await waitFor(() => expect(valueOf(protegidasCard)).toBe('126'));

    // A janela é parâmetro da RPC (30 dias é o padrão da etapa).
    // A lista (X176) e a trilha também passam pela RPC: procura a de KPIs.
    expect(h.rpcCalls.find((c) => c.fn === 'talkx_suppression_stats'))
      .toEqual({ fn: 'talkx_suppression_stats', args: { p_days: 30 } });
  });

  it('período anterior zerado esconde a variação e o card vizinho mostra "+12%"', async () => {
    renderView();

    // optouts {value:3, previous:0} → sem variação, mesmo com a base já carregada
    const optouts = await kpiCard('Opt-outs 30 dias');
    await waitFor(() => expect(valueOf(optouts)).toBe('3'));
    expect(within(optouts).queryByText('vs. período anterior')).toBeNull();
    // o card inteiro não tem variação nenhuma (nem o rótulo, nem o "+N%")
    expect(optouts.textContent).not.toContain('%');

    // o mecanismo continua vivo no card vizinho (4892 contra 4368 = +12%)
    const suprimidos = await kpiCard('Contatos suprimidos');
    await waitFor(() => expect(within(suprimidos).getByText(/\+12%/)).toBeTruthy());
  });

  it('período anterior 2 contra 3 mostra a variação de "+50%"', async () => {
    h.stats = statsFixture({ optouts: { value: 3, previous: 2, series: [0, 0, 0, 0, 1, 1, 1, 0] } });
    renderView();

    const optouts = await kpiCard('Opt-outs 30 dias');
    await waitFor(() => expect(within(optouts).getByText(/^\+50%$/)).toBeTruthy());
    expect(within(optouts).getByText('vs. período anterior')).toBeTruthy();
  });

  it('"Campanhas protegidas" mostra "Sem dados ainda" do kit enquanto não houver campanha iniciada', async () => {
    h.stats = statsFixture({
      protected: { value: 0, previous: 0, series: [], total_started: 0 },
    });
    renderView();

    await waitFor(() => expect(screen.getByText('Sem dados ainda')).toBeTruthy());
    // os outros três continuam com os números do servidor
    const optouts = await kpiCard('Opt-outs 30 dias');
    await waitFor(() => expect(valueOf(optouts)).toBe('3'));
    // sem campanha iniciada o medidor também não anuncia a fração "0 de 0"
    expect(screen.getByTestId('protection-gauge').getAttribute('aria-label')).toBe('Nenhuma campanha iniciada no período');
  });

  it('as mini-barras do KPI vêm da série do servidor', async () => {
    renderView();

    const card = await kpiCard('Contatos suprimidos');
    const bars = await waitFor(() => within(card).getByTestId('kpi-bars'));

    // série de 8 pontos → 8 barras; a última (240) é o máximo da série
    expect(bars.children).toHaveLength(8);
    expect((bars.children[7] as HTMLElement).style.height).toBe('100%');
    expect((bars.children[0] as HTMLElement).style.height).toBe('50%');
  });

  it('o Centro de proteção recebe o medidor e os quatro números com ícone', async () => {
    renderView();

    const gauge = await waitFor(() => {
      const el = screen.getByTestId('protection-gauge');
      expect(el).toHaveAttribute('aria-label', '126 de 130 campanhas iniciadas protegidas pela lista');
      return el;
    });
    // o rótulo antigo mostrava o total de CONTATOS sob "campanhas protegidas"
    expect(screen.queryByText('campanhas protegidas automaticamente')).toBeNull();
    expect(screen.getByText('campanhas protegidas')).toBeTruthy();
    expect(screen.getByText('Protegidas')).toBeTruthy();
    expect(screen.queryByText('LGPD')).toBeNull();
  });

  it('RPC com erro: os quatro KPIs e o número do rail mostram "—", sem "0" inventado', async () => {
    h.stats = null;
    h.statsError = { message: 'function talkx_suppression_stats(p_days integer) does not exist' };
    renderView();

    await expectSemNumeroInventado();
  });

  it('RPC devolvendo data: null: os quatro KPIs e o número do rail mostram "—", sem "0" inventado', async () => {
    h.stats = null;
    h.statsError = null;
    renderView();

    await expectSemNumeroInventado();
  });

  it('enquanto a RPC não responde, o rail e o medidor ficam sem número (nada de "0")', async () => {
    h.pending = true;
    renderView();

    // o rail não tem esqueleto: sem resposta ele escreve "—", nunca o 0 da recusa
    const rail = screen.getByTestId('rail-protected-value');
    expect(rail.textContent).toBe('—');
    expect(screen.getByTestId('protection-gauge').getAttribute('aria-label')).toBe('Sem dados de campanhas iniciadas');
    expect(screen.queryByLabelText(/0 de 0/)).toBeNull();
    // os quatro cards ficam no estado de carregamento do kit (esqueleto), sem número nenhum
    expect(screen.queryAllByTestId('kpi-value')).toHaveLength(0);
  });
});
