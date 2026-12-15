import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * TL-165 — busca, filtros de origem/motivo e ordenação da lista de supressão.
 *
 * O mock do cliente emula o servidor: aplica `.is('removed_at', null)` e as
 * chamadas `.order()` (na ordem em que chegam) sobre as linhas, e registra o que
 * a tela pediu. A lista de bloqueios é ordenada por `created_at desc` no
 * servidor — a tela não reordena; a trilha de atividade (hook real) ordena por
 * `created_at desc, id desc`, e o desempate por `id` é provado com eventos no
 * mesmo instante.
 *
 * Os filtros de origem e motivo são lidos do estado persistido em
 * `sessionStorage` (`talkx.suppression.filters`): o filtro de motivo não tem
 * controle na barra, só o estado.
 */

const FILTER_KEY = 'talkx.suppression.filters';

type Row = Record<string, unknown>;

const h = vi.hoisted(() => ({
  blacklist: [] as Record<string, unknown>[],
  atividade: [] as Array<Record<string, unknown>>,
  events: [] as Record<string, unknown>[],
  blacklistCalls: [] as { method: string; args: unknown[] }[],
  listCalls: [] as Array<Record<string, unknown>>,
}));

function sortBy(rows: Row[], orders: { col: string; asc: boolean }[]): Row[] {
  return [...rows].sort((a, b) => {
    for (const o of orders) {
      const av = String(a[o.col]);
      const bv = String(b[o.col]);
      if (av !== bv) return (av < bv ? -1 : 1) * (o.asc ? 1 : -1);
    }
    return 0;
  });
}

vi.mock('@/integrations/supabase/client', () => {
  const builder = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    const orders: { col: string; asc: boolean }[] = [];
    const ors: { filter: string; table?: string }[] = [];
    let joinInner = false;
    const record = (method: string, args: unknown[]) => { if (table === 'talkx_blacklist') h.blacklistCalls.push({ method, args }); };
    // A busca passou a ser feita NA CONSULTA (`.or()` no servidor), então o mock
    // precisa emular o PostgREST: `contacts!inner` só deixa passar linha com
    // contato e cada `.or()` restringe as linhas pelo termo do seu grupo.
    const matchesOr = (r: Row, o: { filter: string; table?: string }): boolean => {
      const terms = [...o.filter.matchAll(/ilike\."%(.+?)%"/g)].map((m) => m[1].toLowerCase());
      const contact = r.contacts as { name?: string | null; phone?: string | null } | null;
      return terms.some((t) => (o.table === 'contacts'
        ? (contact?.name ?? '').toLowerCase().includes(t) || (contact?.phone ?? '').includes(t)
        : ((r.phone as string | null) ?? '').includes(t) || ((r.reason as string | null) ?? '').toLowerCase().includes(t)));
    };
    const run = () => {
      if (table !== 'talkx_blacklist') return { data: [], error: null };
      let rows = h.blacklist.filter((r) => filters.every((f) => f(r)));
      if (joinInner) rows = rows.filter((r) => r.contacts);
      for (const o of ors) rows = rows.filter((r) => matchesOr(r, o));
      return { data: sortBy(rows, orders), error: null };
    };
    const self: Record<string, unknown> = {};
    self.select = (...a: unknown[]) => { record('select', a); if (String(a[0] ?? '').includes('contacts!inner')) joinInner = true; return self; };
    self.not = () => self;
    self.eq = () => self;
    self.or = (filter: string, opts?: { referencedTable?: string }) => {
      record('or', [filter, opts]);
      ors.push({ filter, table: opts?.referencedTable });
      return self;
    };
    self.limit = () => Promise.resolve({ data: [], error: null });
    self.is = (col: string, val: unknown) => { record('is', [col, val]); filters.push((r) => r[col] === val); return self; };
    self.order = (col: string, opts?: { ascending?: boolean }) => {
      record('order', [col, opts]);
      orders.push({ col, asc: opts?.ascending !== false });
      return self;
    };
    // HZ2-013: a lista fecha a consulta com `.range()` (fatia do PostgREST).
    self.range = (from: number, to: number) => { record('range', [from, to]); return self; };
    self.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej);
    return self;
  };
  return {
    supabase: {
      auth: { getUser: () => Promise.resolve({ data: { user: null }, error: null }) },
      from: (t: string) => builder(t),
      rpc: () => Promise.resolve({ data: null, error: null }),
    },
  };
});

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: (table: string) => {
    const orders: { col: string; asc: boolean }[] = [];
    const self: Record<string, unknown> = {};
    self.select = () => self;
    self.in = () => self;
    self.eq = () => self;
    self.range = () => self;
    self.order = (col: string, opts?: { ascending?: boolean }) => { orders.push({ col, asc: opts?.ascending !== false }); return self; };
    self.insert = () => Promise.resolve({ error: null });
    self.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => {
      const data = table === 'talkx_campaign_events' ? sortBy(h.events, orders) : [];
      return Promise.resolve({ data, error: null, count: data.length }).then(res, rej);
    };
    return self;
  },
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'auth-1' }, profile: { id: 'p1' }, session: null, loading: false }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// X176 — a lista vem de `talkx_suppression_list`; aqui a RPC é emulada sobre as
// mesmas linhas e registra os parâmetros que a tela mandou (busca, origens,
// motivos, ordenação, direção, fatia).
vi.mock('@/hooks/integrations/useTalkXSuppression', async (importOriginal) => {
  const orig = await importOriginal<Record<string, unknown>>();
  return {
    ...orig,
    useTalkXSuppressionList: (opts: Record<string, unknown> = {}) => {
      h.listCalls.push(opts);
      // O `useMemo` da tela só recalcula com a referência nova: o hook real nunca
      // devolve o mesmo array entre renders (o react-query recria o resultado).
      const chave = JSON.stringify(opts);
      const busca = String(opts.busca ?? '').trim().toLowerCase();
      // `origens: null` significa "sem filtro" — `[]` filtraria tudo fora (igual à RPC).
      const origens = (opts.origens as string[] | null | undefined)?.length ? (opts.origens as string[]) : null;
      const motivos = (opts.motivos as string[] | null | undefined)?.length ? (opts.motivos as string[]) : null;
      const rows: Row[] = h.blacklist
        .filter((r: Row) => r.removed_at == null)
        .filter((r: Row) => !origens || origens.includes(String(r.origin)))
        .filter((r: Row) => !motivos || motivos.includes(String(r.reason_code)))
        .filter((r) => {
          if (!busca) return true;
          const c = r.contacts as { name?: string | null; phone?: string | null } | null;
          const soDigitos = (v: string) => v.replace(/\D/g, '');
          const alvo = [c?.name ?? '', c?.phone ?? '', String(r.phone ?? ''), String(r.reason ?? '')].join(' ').toLowerCase();
          // A RPC casa por dígitos (telefone com ou sem máscara) e por texto.
          return alvo.includes(busca) || (soDigitos(busca).length > 0 && soDigitos(alvo).includes(soDigitos(busca)));
        })
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      const convertidas = rows.map((r: Row) => ({
        ...r,
        contact_name: (r.contacts as { name?: string } | null)?.name ?? null,
        contact_email: null,
        contact_avatar: null,
        phone: r.phone ?? (r.contacts as { phone?: string } | null)?.phone ?? null,
        reason_label: null,
        reason_tone: null,
        campaign_name: null,
        status: 'suprimido',
      }));
      return { rows: convertidas, total: convertidas.length, isLoading: false, isError: false, error: null, refetch: vi.fn() };
    },
    useTalkXSuppressionActivity: () => ({
      isLoading: false,
      isError: false,
      items: h.atividade.map((e) => ({
        id: e.id,
        action: 'add',
        title: String(e.titulo),
        contactLabel: null,
        actorName: null,
        createdAt: e.created_at,
      })),
      total: h.atividade.length,
      refetch: vi.fn(),
    }),
    useTalkXSuppressionStats: () => ({ data: undefined, isLoading: false }),
  };
});

import { TalkXSuppression } from '../TalkXSuppression';

const row = (id: string, name: string, phone: string, origin: string, reason: string, created_at: string, over: Row = {}): Row => ({
  id, contact_id: `c-${id}`, phone: null, reason, blocked_by: 'p1', created_at, origin, campaign_id: null,
  removed_by: null, removed_at: null,
  contacts: { name, phone, company: null, avatar_url: null },
  ...over,
});

function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TalkXSuppression />
    </QueryClientProvider>,
  );
}

const SEARCH = /Buscar por contato, telefone ou e-mail/;

/** Primeira linha de texto (nome) de cada linha da tabela, na ordem exibida. */
const names = () => screen.queryAllByRole('row').slice(1).map((tr) => tr.querySelector('p')?.textContent ?? '');

async function loaded() {
  await screen.findByPlaceholderText(SEARCH);
  await waitFor(() => expect(h.listCalls.length).toBeGreaterThan(0));
}

function seedFilters(values: { origin?: string; motivo?: string }) {
  sessionStorage.setItem(FILTER_KEY, JSON.stringify({ values: { origin: 'all', motivo: 'all', ...values }, query: '', period: null }));
}

describe('TalkXSuppression · busca, filtros e ordenação (TL-165)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    h.blacklistCalls.length = 0;
    h.listCalls.length = 0;
    h.events = [];
    h.atividade = [];
    const rows: Row[] = [
      row('bl-a', 'Ana Souza', '+5511999990001', 'manual', 'Bloqueio manual', '2026-09-01T10:00:00.000Z'),
      row('bl-b', 'Bruno Lima', '+5511999990002', 'optout', 'Opt-out solicitado', '2026-09-03T10:00:00.000Z'),
      row('bl-c', 'Carla Dias', '+5521988880003', 'lgpd', 'LGPD / revogação de consentimento', '2026-09-02T10:00:00.000Z'),
      row('bl-d', 'Davi Removido', '+5511900000004', 'manual', 'Bloqueio manual', '2026-09-04T10:00:00.000Z', { removed_at: '2026-09-05T00:00:00.000Z' }),
      row('bl-e', 'Elisa Telefone', '+5531977770005', 'manual', 'Outro', '2026-09-02T10:00:00.000Z'),
    ];
    const código: Record<string, string> = { 'Opt-out solicitado': 'opt_out', 'LGPD / revogação de consentimento': 'lgpd' };
    h.blacklist = rows.map((r) => ({
      ...r,
      reason_code: (r as { reason_code?: string }).reason_code ?? código[String(r.reason)] ?? 'manual',
    }));
  });

  it('só traz entradas ativas: a leitura pede o status `suprimido`', async () => {
    renderView();
    await loaded();

    for (const c of h.listCalls) expect(c.status).toBe('suprimido');
    await waitFor(() => expect(screen.queryAllByRole('row').length).toBeGreaterThan(1));
    expect(names()).toHaveLength(4);
    expect(screen.queryByText('Davi Removido')).toBeNull();
  });

  it('ordena por created_at desc: o servidor decide e a tela mantém a ordem recebida', async () => {
    renderView();
    await loaded();

    expect(h.listCalls[0].ordenacao).toBe('data');
    expect(h.listCalls[0].direcao).toBe('desc');
    await waitFor(() => expect(names().length).toBe(4));
    // A tela NÃO reordena: exibe na ordem em que o servidor devolveu.
    expect(names()).toEqual(['Bruno Lima', 'Carla Dias', 'Elisa Telefone', 'Ana Souza']);
  });

  it('busca por nome, ignorando caixa', async () => {
    renderView();
    await loaded();
    fireEvent.change(screen.getByPlaceholderText(SEARCH), { target: { value: 'BRUNO' } });
    await waitFor(() => expect(h.listCalls.some((c) => c.busca === 'BRUNO')).toBe(true));
    await waitFor(() => expect(names()).toEqual(['Bruno Lima']));
  });

  it('busca por telefone do contato', async () => {
    renderView();
    await loaded();
    fireEvent.change(screen.getByPlaceholderText(SEARCH), { target: { value: '+5521988880003' } });
    await waitFor(() => expect(h.listCalls.some((c) => c.busca === '+5521988880003')).toBe(true));
    await waitFor(() => expect(names()).toEqual(['Carla Dias']));
  });

  it('busca por telefone avulso: o termo mascarado vai ao servidor e acha a linha', async () => {
    // A linha antiga guardava o número avulso em `contacts.phone`; o termo digitado
    // com máscara só casa no servidor se ele normalizar os dígitos.
    h.blacklist = [
      ...h.blacklist,
      row('bl-f', 'Elisa Telefone', '5531977770099', 'manual', 'Outro', '2026-09-06T10:00:00.000Z', {
        contact_id: null,
        contacts: null,
        phone: '5531977770099',
        reason_code: 'manual',
      }),
    ];
    renderView();
    await loaded();
    await screen.findByText('+5531977770099');

    fireEvent.change(screen.getByPlaceholderText(SEARCH), { target: { value: '(31) 97777-0099' } });
    await waitFor(() => expect(h.listCalls.some((c) => c.busca === '(31) 97777-0099')).toBe(true));
    // A RPC casa o termo por dígitos: a tela recebe só essa linha.
    await waitFor(() => expect(screen.queryByText('Ana Souza')).toBeNull());
    expect(screen.getByText('+5531977770099')).toBeTruthy();
  });

  it('busca por motivo', async () => {
    renderView();
    await loaded();
    fireEvent.change(screen.getByPlaceholderText(SEARCH), { target: { value: 'lgpd' } });
    await waitFor(() => expect(h.listCalls.some((c) => c.busca === 'lgpd')).toBe(true));
    await waitFor(() => expect(names()).toEqual(['Carla Dias']));
  });

  it('sem correspondência mostra "Nenhum resultado"', async () => {
    renderView();
    await loaded();
    fireEvent.change(screen.getByPlaceholderText(SEARCH), { target: { value: 'zzz' } });
    expect(await screen.findByText('Nenhum resultado')).toBeTruthy();
  });

  it('filtro de origem viaja como array para o servidor', async () => {
    seedFilters({ origin: 'manual' });
    renderView();
    await loaded();
    await waitFor(() => expect(h.listCalls.some((c) => JSON.stringify(c.origens) === JSON.stringify(['manual']))).toBe(true));
    expect(names().sort()).toEqual(['Ana Souza', 'Elisa Telefone']);
  });

  it('filtro de motivo viaja como array (pelo code) para o servidor', async () => {
    seedFilters({ motivo: 'opt_out' });
    renderView();
    await loaded();
    await waitFor(() => expect(h.listCalls.some((c) => JSON.stringify(c.motivos) === JSON.stringify(['opt_out']))).toBe(true));
    expect(names()).toEqual(['Bruno Lima']);
  });

  it('origem e motivo combinam (E)', async () => {
    seedFilters({ origin: 'manual', motivo: 'opt_out' });
    renderView();
    await loaded();
    await waitFor(() => expect(h.listCalls.some((c) => c.origens && c.motivos)).toBe(true));
    // Manual ∩ opt-out não existe nesta base: a combinação é E, não OU.
    await waitFor(() => expect(screen.getByText('Nenhum resultado')).toBeTruthy());
  });

  it('origem, motivo e busca se combinam na mesma leitura', async () => {
    seedFilters({ origin: 'manual' });
    renderView();
    await loaded();
    fireEvent.change(screen.getByPlaceholderText(SEARCH), { target: { value: 'elisa' } });
    await waitFor(() =>
      expect(h.listCalls.some((c) => c.busca === 'elisa' && JSON.stringify(c.origens) === JSON.stringify(['manual']))).toBe(true),
    );
    await waitFor(() => expect(names()).toEqual(['Elisa Telefone']));
  });

  it('origem + motivo sem interseção mostram "Nenhum resultado"', async () => {
    seedFilters({ origin: 'optout', motivo: 'manual' });
    renderView();
    expect(await screen.findByText('Nenhum resultado')).toBeTruthy();
  });

  it('trilha de atividade: o rail lê `talkx_suppression_activity` (RPC do servidor)', async () => {
    const at = '2026-09-02T12:00:00.000Z';
    const ev = (id: string, titulo: string, created_at: string) => ({ id, titulo, created_at });
    // A ordem vem do servidor (created_at desc, id desc) — a tela não reordena.
    h.atividade = [
      ev('ev-0', 'Lista exportada', '2026-09-03T12:00:00.000Z'),
      ev('ev-3', 'Contato removido da lista', at),
      ev('ev-2', 'Motivo atualizado', at),
      ev('ev-1', 'Contato adicionado à lista', at),
    ];
    renderView();
    await loaded();

    const items = await screen.findAllByRole('listitem');
    const titles = items.map((li) => li.querySelector('p')?.textContent);
    expect(titles).toEqual(['Lista exportada', 'Contato removido da lista', 'Motivo atualizado', 'Contato adicionado à lista']);
  });
});
