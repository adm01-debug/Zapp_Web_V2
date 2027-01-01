import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactElement } from 'react';

const toast = vi.hoisted(() => ({ info: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

interface Row {
  id: string; user_id: string; entity_type: string; name: string;
  filters: Record<string, unknown>; is_default: boolean; is_shared: boolean; created_at: string;
}

/** `saved_filters` em memória: as mesmas consultas que os hooks fazem em produção. */
const db = vi.hoisted(() => ({
  rows: [] as Row[],
  failRead: false,
  failWrite: false,
}));

vi.mock('@/integrations/supabase/client', () => {
  const from = () => {
    const eqs: [string, unknown][] = [];
    let run: () => { data: unknown; error: unknown } = () => ({ data: null, error: null });
    const matches = (r: Row) => eqs.every(([c, v]) => (r as unknown as Record<string, unknown>)[c] === v);
    const write = (fn: () => unknown) => () =>
      db.failWrite ? { data: null, error: new Error('sem rede') } : { data: fn(), error: null };
    const add = (value: Partial<Row>) => {
      const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...value } as Row;
      if (!db.rows.some(r => r.id === row.id)) db.rows.push(row);
      return row;
    };
    const q: Record<string, unknown> = {
      eq: (c: string, v: unknown) => { eqs.push([c, v]); return q; },
      or: () => q,
      order: () => q,
      limit: () => q,
      single: () => q,
      select: () => {
        if (eqs.length === 0 && !q.writing) {
          run = () => db.failRead
            ? { data: null, error: new Error('fora do ar') }
            : { data: db.rows.filter(matches).map(r => ({ ...r })), error: null };
        }
        return q;
      },
      insert: (v: Partial<Row>) => { q.writing = true; run = write(() => add(v)); return q; },
      upsert: (v: Partial<Row>[]) => { q.writing = true; run = write(() => v.map(add)); return q; },
      update: (v: Partial<Row>) => { q.writing = true; run = write(() => db.rows.filter(matches).forEach(r => Object.assign(r, v))); return q; },
      delete: () => { q.writing = true; run = write(() => { db.rows = db.rows.filter(r => !matches(r)); }); return q; },
      then: (ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => Promise.resolve().then(() => run()).then(ok, fail),
    };
    return q;
  };
  return {
    supabase: {
      from,
      auth: {
        getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }),
        getSession: () => Promise.resolve({ data: { session: { user: { id: 'u1' } } }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      },
    },
  };
});

import { FilterPresets, type FilterPreset } from '../FilterPresets';

const LOCAL_KEY = 'contact-filter-presets';
const ID_A = 'aaaaaaaa-0000-4000-8000-000000000001';
const ID_B = 'bbbbbbbb-0000-4000-8000-000000000002';

function saved(id: string, name: string, filters: Record<string, unknown>, is_default = false): Row {
  return { id, user_id: 'u1', entity_type: 'contact_filters', name, filters, is_default, is_shared: false, created_at: '2026-12-31T10:00:00Z' };
}

function show(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const trigger = () => screen.getByRole('button', { name: 'Filtros Salvos' });

async function openWith(count: number) {
  await waitFor(() => expect(trigger()).toHaveTextContent(String(count)));
  fireEvent.click(trigger());
}

function openActions(name: string) {
  const button = screen.getByRole('button', { name: `Ações do filtro ${name}` });
  fireEvent.pointerDown(button);
  fireEvent.pointerUp(button);
  fireEvent.click(button);
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  db.rows = [];
  db.failRead = false;
  db.failWrite = false;
});

describe('FilterPresets — guardados na conta (CT-018)', () => {
  it('lista os filtros da conta e aplica ao clicar', async () => {
    db.rows = [saved(ID_A, 'Clientes', { type: 'cliente' })];
    const onApplyPreset = vi.fn();
    show(<FilterPresets onApplyPreset={onApplyPreset} currentFilters={{}} />);
    await openWith(1);
    fireEvent.click(screen.getByRole('button', { name: /^Clientes/ }));
    expect(onApplyPreset).toHaveBeenCalledWith(expect.objectContaining({ id: ID_A, filters: { type: 'cliente' } }));
  });

  it('não mostra filtro com tipo de contato extinto nem malformado, e não o apaga', async () => {
    db.rows = [saved(ID_A, 'Bom', { tag: 'vip' }), saved(ID_B, 'Extinto', { type: 'sicoob_gifts' })];
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    await openWith(1);
    expect(screen.queryByText('Extinto')).not.toBeInTheDocument();
    expect(db.rows).toHaveLength(2);
  });

  it('salva o filtro atual na conta', async () => {
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{ company: 'ACME' }} />);
    fireEvent.click(trigger());
    fireEvent.click(await screen.findByRole('button', { name: /Salvar Filtro Atual/ }));
    fireEvent.change(screen.getByLabelText('Nome do filtro'), { target: { value: '  ACME  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar filtro' }));
    await waitFor(() => expect(db.rows).toHaveLength(1));
    expect(db.rows[0]).toMatchObject({ user_id: 'u1', entity_type: 'contact_filters', name: 'ACME', filters: { company: 'ACME' }, is_shared: false });
    await waitFor(() => expect(trigger()).toHaveTextContent('1'));
  });

  it('se gravar falhar, avisa e mantém o nome digitado', async () => {
    db.failWrite = true;
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{ company: 'ACME' }} />);
    fireEvent.click(trigger());
    fireEvent.click(await screen.findByRole('button', { name: /Salvar Filtro Atual/ }));
    fireEvent.change(screen.getByLabelText('Nome do filtro'), { target: { value: 'ACME' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar filtro' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByLabelText('Nome do filtro')).toHaveValue('ACME');
  });

  it('mostra o erro quando a conta não responde, em vez de "nenhum filtro"', async () => {
    db.failRead = true;
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    fireEvent.click(trigger());
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar seus filtros');
    expect(screen.queryByText('Nenhum filtro salvo')).not.toBeInTheDocument();
  });

  it('exclui da conta', async () => {
    db.rows = [saved(ID_A, 'Clientes', { type: 'cliente' })];
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    await openWith(1);
    openActions('Clientes');
    fireEvent.click(screen.getByRole('menuitem', { name: /Excluir/ }));
    await waitFor(() => expect(db.rows).toHaveLength(0));
  });
});

describe('FilterPresets — renomear, atualizar e padrão (CT-018)', () => {
  it('renomeia sem mexer nos filtros', async () => {
    db.rows = [saved(ID_A, 'Vip', { tag: 'vip' })];
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    await openWith(1);
    openActions('Vip');
    fireEvent.click(screen.getByRole('menuitem', { name: /Renomear/ }));
    fireEvent.change(screen.getByLabelText('Novo nome do filtro Vip'), { target: { value: '  VIP quente  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar novo nome' }));
    await waitFor(() => expect(db.rows[0]).toMatchObject({ name: 'VIP quente', filters: { tag: 'vip' } }));
  });

  it('renomear para vazio não apaga o nome antigo', async () => {
    db.rows = [saved(ID_A, 'Vip', { tag: 'vip' })];
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    await openWith(1);
    openActions('Vip');
    fireEvent.click(screen.getByRole('menuitem', { name: /Renomear/ }));
    fireEvent.change(screen.getByLabelText('Novo nome do filtro Vip'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar novo nome' }));
    expect(db.rows[0].name).toBe('Vip');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('atualiza os filtros do preset com os que estão aplicados agora', async () => {
    db.rows = [saved(ID_A, 'Vip', { tag: 'vip' })];
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{ company: 'ACME', tag: 'novo' }} />);
    await openWith(1);
    openActions('Vip');
    fireEvent.click(screen.getByRole('menuitem', { name: /Atualizar com filtros atuais/ }));
    await waitFor(() => expect(db.rows[0]).toMatchObject({ name: 'Vip', filters: { company: 'ACME', tag: 'novo' } }));
  });

  it('sem filtro ativo a opção de atualizar fica desabilitada', async () => {
    db.rows = [saved(ID_A, 'Vip', { tag: 'vip' })];
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{ type: 'all' }} />);
    await openWith(1);
    openActions('Vip');
    expect(screen.getByRole('menuitem', { name: /Atualizar com filtros atuais/ })).toHaveAttribute('data-disabled');
  });

  it('troca o padrão, remove o padrão e não aplica nada por conta própria no meio do uso', async () => {
    db.rows = [saved(ID_A, 'A', { tag: 'vip' }), saved(ID_B, 'B', { company: 'ACME' })];
    const onApplyPreset = vi.fn();
    show(<FilterPresets onApplyPreset={onApplyPreset} currentFilters={{}} />);
    await openWith(2);
    openActions('A');
    fireEvent.click(screen.getByRole('menuitem', { name: /Definir como padrão/ }));
    await waitFor(() => expect(db.rows.map(r => r.is_default)).toEqual([true, false]));
    openActions('B');
    fireEvent.click(screen.getByRole('menuitem', { name: /Definir como padrão/ }));
    await waitFor(() => expect(db.rows.map(r => r.is_default)).toEqual([false, true]));
    await screen.findByRole('button', { name: /^Bpadrão|^B padrão/ });
    openActions('B');
    fireEvent.click(screen.getByRole('menuitem', { name: /Remover padrão/ }));
    await waitFor(() => expect(db.rows.map(r => r.is_default)).toEqual([false, false]));
    expect(onApplyPreset).not.toHaveBeenCalled();
  });

  it('o padrão é aplicado sozinho ao abrir, menos quando já há filtro escolhido', async () => {
    db.rows = [saved(ID_A, 'A', { tag: 'vip' }, true)];
    const onApplyPreset = vi.fn();
    show(<FilterPresets onApplyPreset={onApplyPreset} currentFilters={{ type: 'all' }} />);
    await waitFor(() => expect(onApplyPreset).toHaveBeenCalledTimes(1));

    const chosen = vi.fn();
    const { container } = show(<FilterPresets onApplyPreset={chosen} currentFilters={{ company: 'ACME' }} />);
    await waitFor(() => expect(container).toHaveTextContent('1'));
    expect(chosen).not.toHaveBeenCalled();
  });
});

describe('FilterPresets — filtros que ainda estavam no navegador', () => {
  const local = (list: unknown) => localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  const preset = (id: string, filters: FilterPreset['filters'], isDefault = false) => ({ id, name: `Preset ${id.slice(0, 1)}`, filters, isDefault });

  it('sobem para a conta com o mesmo id, saem do navegador, e o padrão vale já na primeira abertura', async () => {
    local([preset(ID_A, { tag: 'vip' }, true), preset('id-antigo', { company: 'ACME' })]);
    const onApplyPreset = vi.fn();
    show(<FilterPresets onApplyPreset={onApplyPreset} currentFilters={{}} />);
    await waitFor(() => expect(trigger()).toHaveTextContent('2'));
    expect(db.rows.map(r => r.name)).toEqual(['Preset a', 'Preset i']);
    expect(db.rows[0]).toMatchObject({ id: ID_A, user_id: 'u1', is_default: true });
    expect(localStorage.getItem(LOCAL_KEY)).toBeNull();
    await waitFor(() => expect(onApplyPreset).toHaveBeenCalledWith(expect.objectContaining({ id: ID_A })));
  });

  it('não tiram o padrão que a conta já tem', async () => {
    db.rows = [saved(ID_B, 'Da conta', { company: 'ACME' }, true)];
    local([preset(ID_A, { tag: 'vip' }, true)]);
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    await waitFor(() => expect(db.rows).toHaveLength(2));
    expect(db.rows.map(r => r.is_default)).toEqual([true, false]);
  });

  it('se o envio falhar, continuam no navegador', async () => {
    db.failWrite = true;
    local([preset(ID_A, { tag: 'vip' })]);
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]')).toHaveLength(1);
  });

  it('se a conta não responder, nada sai do navegador', async () => {
    db.failRead = true;
    local([preset(ID_A, { tag: 'vip' })]);
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    fireEvent.click(trigger());
    await screen.findByRole('alert');
    expect(localStorage.getItem(LOCAL_KEY)).not.toBeNull();
    expect(db.rows).toHaveLength(0);
  });

  it('descarta e avisa só o que é inválido; JSON corrompido não quebra a barra', async () => {
    local([preset(ID_A, { type: 'cliente' }), preset(ID_B, { type: 'sicoob_gifts' }), { id: 'sem-filtros', name: 'x' }]);
    const { unmount } = show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('2 filtros salvos inválidos foram removidos'));
    expect(db.rows.map(r => r.id)).toEqual([ID_A]);
    unmount();
    localStorage.setItem(LOCAL_KEY, '{nao-e-json');
    show(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    expect(trigger()).toBeInTheDocument();
  });
});
