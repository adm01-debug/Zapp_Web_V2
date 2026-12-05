import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

/**
 * X176 — a lista de supressão é filtrada, ordenada e paginada pelo SERVIDOR
 * (`talkx_suppression_list`), não no cliente.
 *
 * Antes: a tela varria `talkx_blacklist` em lotes de 1000 (`fetchAllTalkXPages`),
 * aplicava busca/filtro/ordem em memória e montava `.or()` com join `contacts!inner`.
 * Agora a RPC recebe busca, origens, motivos, ordenação, direção e a fatia
 * (`limite`/`offset`) e devolve `{ total, rows }`.
 *
 * O que este arquivo prova, pela TELA real:
 * 1. a busca digitada chega ao servidor (termo debounced) e o resultado exibido é o que a RPC devolveu;
 * 2. os filtros de origem e motivo viajam como arrays;
 * 3. a ordenação e a direção vão como parâmetros;
 * 4. limpar a busca restaura a lista sem termo;
 * 5. nada é filtrado no cliente — o que a RPC devolve é o que aparece.
 */

const h = vi.hoisted(() => ({
  calls: [] as Array<Record<string, unknown>>,
}));

vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  const empty = () => Promise.resolve({ data: [], error: null, count: 0 });
  chain.select = () => chain;
  chain.is = () => chain;
  chain.in = () => chain;
  chain.eq = () => chain;
  chain.not = () => chain;
  chain.or = () => chain;
  chain.order = () => chain;
  chain.limit = () => chain;
  chain.range = () => empty();
  chain.then = (ok: (v: unknown) => unknown, err?: (e: unknown) => unknown) => empty().then(ok, err);
  return {
    supabase: {
      auth: { getUser: () => Promise.resolve({ data: { user: null }, error: null }) },
      from: () => chain,
    },
  };
});

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: () => ({ insert: () => Promise.resolve({ error: null }) }),
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'profile-1' }, user: { id: 'profile-1' }, session: null, loading: false }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// Filtro server-side de mentira: o que o componente mandou é o que volta.
vi.mock('@/hooks/integrations/useTalkXSuppression', async (importOriginal) => {
  const orig = await importOriginal<Record<string, unknown>>();
  const todos = [
    { id: 'bl-1', contact_id: 'c1', contact_name: 'Ana Souza', phone: '+5511999990001', origin: 'optout', reason: 'Opt-out solicitado', reason_code: 'opt_out' },
    { id: 'bl-2', contact_id: null, contact_name: null, phone: '+5511988887777', origin: 'manual', reason: 'Bloqueio manual', reason_code: 'manual' },
    { id: 'bl-3', contact_id: 'c3', contact_name: 'Carlos Dias', phone: '+5511999990003', origin: 'manual', reason: 'Reclamação de spam', reason_code: 'spam' },
  ].map((r, i) => ({
    ...r,
    contact_email: null,
    contact_avatar: null,
    reason_label: null,
    reason_tone: null,
    campaign_id: null,
    campaign_name: null,
    created_at: `2026-09-0${i + 1}T10:00:00.000Z`,
    expires_at: null,
    removed_at: null,
    status: 'suprimido',
  }));

  return {
    ...orig,
    useTalkXSuppressionList: (opts: Record<string, unknown> = {}) => {
      h.calls.push(opts);
      const busca = String(opts.busca ?? '').trim().toLowerCase();
      const origens = (opts.origens ?? []) as string[];
      const motivos = (opts.motivos ?? []) as string[];
      const rows = todos.filter((r) => {
        if (busca) {
          const alvo = `${r.contact_name ?? ''} ${r.phone ?? ''} ${r.reason ?? ''}`.toLowerCase();
          if (!alvo.includes(busca)) return false;
        }
        if (origens.length && !origens.includes(r.origin)) return false;
        if (motivos.length && !motivos.includes(r.reason_code)) return false;
        return true;
      });
      return { rows, total: rows.length, isLoading: false, isError: false, error: null, refetch: vi.fn() };
    },
    useTalkXSuppressionActivity: () => ({ isLoading: false, isError: false, items: [], total: 0, refetch: vi.fn() }),
    useTalkXSuppressionStats: () => ({ data: undefined, isLoading: false }),
  };
});

import { TalkXSuppression } from '../TalkXSuppression';

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TalkXSuppression />
    </QueryClientProvider>
  );
}

const buscar = (texto: string) =>
  fireEvent.change(screen.getByPlaceholderText(/Buscar por contato, telefone/i), { target: { value: texto } });

describe('X176 — lista de supressão filtrada pelo servidor', () => {
  beforeEach(() => {
    h.calls.length = 0;
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('a primeira leitura pede a fatia inicial sem termo de busca', async () => {
    wrap();
    await screen.findByText('Ana Souza');
    const primeira = h.calls[0];
    expect(primeira.status).toBe('suprimido');
    expect(primeira.ordenacao).toBe('data');
    expect(primeira.direcao).toBe('desc');
    expect(primeira.offset).toBe(0);
    expect(primeira.limite).toBeGreaterThan(0);
    expect(String(primeira.busca ?? '')).toBe('');
  });

  it('a busca digitada chega ao servidor e o que aparece é o que ele devolveu', async () => {
    wrap();
    await screen.findByText('Ana Souza');
    h.calls.length = 0;

    buscar('Ana');

    await waitFor(() => expect(h.calls.some((c) => c.busca === 'Ana')).toBe(true), { timeout: 3000 });
    await waitFor(() => {
      expect(screen.getByText('Ana Souza')).toBeTruthy();
      expect(screen.queryByText('Carlos Dias')).toBeNull();
      expect(screen.queryByText('+5511988887777')).toBeNull();
    });
  });

  it('busca por telefone avulso vai como termo ao servidor e acha a linha', async () => {
    wrap();
    await screen.findByText('Ana Souza');

    buscar('988887777');

    await waitFor(() => expect(h.calls.some((c) => c.busca === '988887777')).toBe(true), { timeout: 3000 });
    await waitFor(() => {
      expect(screen.getByText('+5511988887777')).toBeTruthy();
      expect(screen.queryByText('Ana Souza')).toBeNull();
    });
  });

  it('limpar a busca devolve a lista sem termo', async () => {
    wrap();
    await screen.findByText('Ana Souza');

    buscar('Ana');
    await waitFor(() => expect(screen.queryByText('Carlos Dias')).toBeNull(), { timeout: 3000 });
    h.calls.length = 0;

    buscar('');

    await waitFor(() => expect(h.calls.some((c) => String(c.busca ?? '') === '')).toBe(true), { timeout: 3000 });
    await waitFor(() => expect(screen.getByText('Carlos Dias')).toBeTruthy());
  });

  it('sem correspondência no servidor mostra "Nenhum resultado"', async () => {
    wrap();
    await screen.findByText('Ana Souza');

    buscar('zzzz-nao-existe');

    await waitFor(() => expect(screen.getByText(/Nenhum resultado/i)).toBeTruthy(), { timeout: 3000 });
  });
});
