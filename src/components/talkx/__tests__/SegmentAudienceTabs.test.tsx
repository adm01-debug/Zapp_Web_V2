import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * X109 — sub-abas "Prévia e Contatos" e "Sobreposição" do detalhe do segmento.
 * Hook real (useTalkXSegments) com o cliente Supabase espionado.
 */
const f = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'user-1' }, user: { id: 'user-1' }, session: null, loading: false }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (name: string, args: Record<string, unknown>) => f.rpc(name, args) },
}));
vi.mock('@/lib/supabaseHelpers', () => ({ fromTable: vi.fn() }));

import { SegmentAudienceTabs } from '../segments/SegmentAudienceTabs';
import type { TalkXSegment } from '@/hooks/integrations/useTalkXSegments';

const seg = (id: string, value: string): TalkXSegment => ({
  id, name: `Segmento ${id}`, description: null, origin: 'zapp', status: 'active', is_favorite: false,
  rules: { groups: [{ id: `g-${id}`, match: 'and', rules: [{ id: `r-${id}`, field: 'tags', op: 'contains', value }] }] },
  estimated_count: 0, last_used_at: null, created_by: null,
  created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z',
});

function renderTabs(others: TalkXSegment[] = [seg('b', 'Office')], segment: TalkXSegment = seg('a', 'VIP')) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SegmentAudienceTabs segment={segment} others={others} />
    </QueryClientProvider>,
  );
}

const contagens = () => f.rpc.mock.calls.filter(([, args]) => (args as { p_mode?: string }).p_mode === 'count').length;

beforeEach(() => { f.rpc.mockReset(); });

describe('SegmentAudienceTabs', () => {
  it('Prévia lista os contatos (telefone mascarado do servidor) e não conta nada antes de abrir Sobreposição', async () => {
    f.rpc.mockImplementation((_n: string, args: { p_mode: string }) => Promise.resolve({
      data: args.p_mode === 'page'
        ? { mode: 'page', rows: [{ id: 'c1', name: 'Ana Souza', nickname: null, phone: '55119****0001', company: 'Acme', avatar_url: null, tags: ['vip'] }], has_more: false, next_after: null }
        : { mode: 'count', eligible: 10 },
      error: null,
    }));
    renderTabs();

    expect(await screen.findByText('Ana Souza')).toBeInTheDocument();
    expect(screen.getByText('Acme · 55119****0001')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Próxima/ })).toBeDisabled();
    expect(contagens()).toBe(0);
  });

  it('Prévia vazia mostra o estado vazio', async () => {
    f.rpc.mockResolvedValue({ data: { mode: 'page', rows: [], has_more: false, next_after: null }, error: null });
    renderTabs();
    expect(await screen.findByText('Nenhum contato elegível para este segmento.')).toBeInTheDocument();
  });

  it('erro da Prévia mostra "Tentar de novo"', async () => {
    f.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    renderTabs();
    expect(await screen.findByText('Não foi possível carregar os contatos do público.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tentar de novo/ })).toBeInTheDocument();
  });

  it('Prévia de segmento com setor/UF do CRM diz "indisponível", sem "Tentar de novo" e sem chamar a RPC', async () => {
    const ponte: TalkXSegment = {
      ...seg('p', 'x'),
      rules: { groups: [{ id: 'gp', match: 'and', rules: [{ id: 'rp', field: 'real_uf', op: 'eq', value: 'SP' }] }] },
    };
    renderTabs([], ponte);
    expect(await screen.findByText(/Prévia indisponível: este segmento usa setor\/UF do CRM/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tentar de novo/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Não foi possível carregar os contatos do público.')).not.toBeInTheDocument();
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it('público múltiplo exato da página: "Próxima" na última página cheia mostra "Fim da lista", não uma lista em branco', async () => {
    const contato = (id: string) => ({ id, name: `Contato ${id}`, nickname: null, phone: null, company: null, avatar_url: null, tags: null });
    f.rpc.mockImplementation((_n: string, args: { p_after: string | null }) => Promise.resolve({
      data: args.p_after === 'cur-1'
        ? { mode: 'page', rows: [], has_more: false, next_after: null }
        : { mode: 'page', rows: [contato('c1')], has_more: true, next_after: 'cur-1' },
      error: null,
    }));
    renderTabs();
    expect(await screen.findByText('Contato c1')).toBeInTheDocument();
    expect(screen.queryByText(/Fim da lista/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Próxima/ }));
    expect(await screen.findByText(/Fim da lista/)).toBeInTheDocument();
    expect(screen.getByText('Página 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Próxima/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Anterior/ })).toBeEnabled();
    expect(screen.queryByText('Nenhum contato elegível para este segmento.')).not.toBeInTheDocument();
  });

  it('Sobreposição só conta ao abrir a aba e mostra intersecção e %', async () => {
    const porValor: Record<string, number> = { VIP: 10, Office: 8, 'Office+VIP': 14 };
    f.rpc.mockImplementation((_n: string, args: { p_mode: string; p_rules: { groups: { rules: { value: string }[] }[] } }) => {
      if (args.p_mode === 'page') return Promise.resolve({ data: { mode: 'page', rows: [], has_more: false, next_after: null }, error: null });
      const chave = args.p_rules.groups.flatMap((g) => g.rules.map((r) => r.value)).sort().join('+');
      return Promise.resolve({ data: { mode: 'count', eligible: porValor[chave] }, error: null });
    });
    renderTabs();
    await screen.findByText('Nenhum contato elegível para este segmento.');
    expect(contagens()).toBe(0);

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sobreposição' }), { button: 0, ctrlKey: false });
    expect(await screen.findByText('4 · 40,0%')).toBeInTheDocument();
    expect(screen.getAllByText('Segmento b')).not.toHaveLength(0);
    // base do segmento + os 2 comparados
    await waitFor(() => expect(contagens()).toBe(2 + 1));
  });

  it('Sobreposição sem outros segmentos mostra o estado vazio', async () => {
    f.rpc.mockResolvedValue({ data: { mode: 'count', eligible: 3 }, error: null });
    renderTabs([]);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sobreposição' }), { button: 0, ctrlKey: false });
    expect(await screen.findByText('Não há outros segmentos para comparar.')).toBeInTheDocument();
  });
  it('X109 busca filtra a página por nome, telefone ou empresa sem refazer a RPC', async () => {
    const contato = (id: string, name: string, company: string | null, phone: string | null) => ({ id, name, nickname: null, phone, company, avatar_url: null, tags: null });
    f.rpc.mockResolvedValue({
      data: { mode: 'page', rows: [contato('c1', 'Ana Souza', 'Acme', '55119****0001'), contato('c2', 'Bruno Lima', 'Beta', '55219****0002')], has_more: false, next_after: null },
      error: null,
    });
    renderTabs();
    await screen.findByText('Ana Souza');
    const chamadas = f.rpc.mock.calls.length;

    fireEvent.change(screen.getByLabelText('Buscar contato na prévia'), { target: { value: 'beta' } });
    expect(screen.queryByText('Ana Souza')).not.toBeInTheDocument();
    expect(screen.getByText('Bruno Lima')).toBeInTheDocument();
    expect(f.rpc.mock.calls.length).toBe(chamadas);

    fireEvent.change(screen.getByLabelText('Buscar contato na prévia'), { target: { value: '55119' } });
    expect(screen.getByText('Ana Souza')).toBeInTheDocument();
    expect(screen.queryByText('Bruno Lima')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Buscar contato na prévia'), { target: { value: 'nao existe' } });
    expect(screen.getByText(/Nenhum contato desta página bate/)).toBeInTheDocument();
  });

  it('X109 troca de 25 para 50 contatos por página refaz a consulta com o novo limite', async () => {
    f.rpc.mockResolvedValue({ data: { mode: 'page', rows: [], has_more: false, next_after: null }, error: null });
    renderTabs();
    await screen.findByText('Nenhum contato elegível para este segmento.');
    const primeiroLimite = (f.rpc.mock.calls[0][1] as { p_limit: number }).p_limit;
    expect(primeiroLimite).toBe(25);

    fireEvent.change(screen.getByLabelText('Contatos por página'), { target: { value: '50' } });
    await waitFor(() => expect(f.rpc.mock.calls.some(([, a]) => (a as { p_limit: number }).p_limit === 50)).toBe(true));
  });

  it('X109 clique na linha do contato abre a conversa (onOpenContact)', async () => {
    f.rpc.mockResolvedValue({
      data: { mode: 'page', rows: [{ id: 'c9', name: 'Carla Dias', nickname: null, phone: null, company: null, avatar_url: null, tags: null }], has_more: false, next_after: null },
      error: null,
    });
    const onOpenContact = vi.fn();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <SegmentAudienceTabs segment={seg('a', 'VIP')} others={[]} onOpenContact={onOpenContact} />
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByTitle('Abrir o contato'));
    expect(onOpenContact).toHaveBeenCalledWith(expect.objectContaining({ id: 'c9' }));
  });

  it('X109 sub-aba controlada pelo endereço: abre em Sobreposição e avisa a troca', async () => {
    f.rpc.mockResolvedValue({ data: { mode: 'count', eligible: 5 }, error: null });
    const onTabChange = vi.fn();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <SegmentAudienceTabs segment={seg('a', 'VIP')} others={[seg('b', 'Office')]} activeTab="overlap" onTabChange={onTabChange} />
      </QueryClientProvider>,
    );
    expect(await screen.findAllByText('Segmento b')).not.toHaveLength(0);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Prévia e Contatos' }), { button: 0, ctrlKey: false });
    expect(onTabChange).toHaveBeenCalledWith('preview');
  });

  it('X109 Sobreposição compara no máximo 3 segmentos por vez', async () => {
    f.rpc.mockImplementation((_n: string, args: { p_mode: string }) => Promise.resolve({
      data: args.p_mode === 'count'
        ? { mode: 'count', eligible: 4 }
        : { mode: 'page', rows: [], has_more: false, next_after: null },
      error: null,
    }));
    const outros = ['b', 'c', 'd', 'e'].map((id) => seg(id, `T${id}`));
    renderTabs(outros);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Sobreposição' }), { button: 0, ctrlKey: false });
    expect(await screen.findAllByText('Segmento b')).not.toHaveLength(0);
    // base + (comparam + união) de cada segmento comparado
    await waitFor(() => expect(contagens()).toBe(1 + 3 * 2), { timeout: 3000 });
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Comparar com Segmento e' })).toBeDisabled();
  });
});
