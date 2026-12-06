import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * X070 — "Gerenciar motivos" e o seletor do Adicionar leem o catálogo
 * `talkx_suppression_reasons` (antes: constante `REASONS` no componente e a nota
 * "depende da tabela de motivos do módulo (ainda não criada)").
 *
 * Cobre: lista do banco com a marca "Sistema" e o uso por `reason_code`
 * (com a linha antiga sem code caindo no rótulo), criar (code em slug que a
 * CHECK aceita), renomear, desativar, motivo do sistema sem ações, UPDATE
 * barrado pela RLS (0 linhas) virando aviso de permissão, perfil sem papel só
 * lendo, catálogo com erro caindo nos motivos do sistema, e o Adicionar
 * gravando `reason_code` do catálogo.
 */

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});

const h = vi.hoisted(() => ({
  reasons: [] as Array<Record<string, unknown>>,
  reasonsError: null as null | { message: string; code?: string },
  inserts: [] as Array<{ table: string; payload: Record<string, unknown> }>,
  insertError: null as null | { message: string; code?: string },
  updates: [] as Array<{ table: string; payload: Record<string, unknown>; code: string }>,
  updateRows: null as null | unknown[],
  role: { isAdmin: true, isSupervisor: true },
}));

/** Linha da RPC `talkx_suppression_list` — o contrato do servidor. */
type RawRow = Record<string, unknown> & {
  contacts?: { name?: string; phone?: string; company?: string | null; avatar_url?: string | null } | null;
};

const toRpcRow = (r: RawRow): Record<string, unknown> => ({
  ...r,
  contact_name: r.contacts?.name ?? null,
  contact_email: null,
  contact_avatar: r.contacts?.avatar_url ?? null,
  phone: r.phone ?? r.contacts?.phone ?? null,
  reason_label: null,
  reason_tone: null,
  campaign_name: null,
  status: 'suprimido',
});

const BL = [
  { id: 'bl-1', contact_id: 'c1', phone: null, reason: 'Opt-out solicitado', reason_code: 'opt_out', blocked_by: 'p', created_at: '2026-09-01T10:00:00.000Z', origin: 'optout', campaign_id: null, expires_at: null, removed_by: null, removed_at: null, contacts: { name: 'Ana Souza', phone: '+5511999990001', company: 'ACME', avatar_url: null } },
  // Linha antiga sem reason_code: o uso cai no motivo de mesmo rótulo.
  { id: 'bl-2', contact_id: null, phone: '11988887777', reason: 'Opt-out solicitado', blocked_by: 'p', created_at: '2026-09-02T10:00:00.000Z', origin: 'optout', campaign_id: null, expires_at: null, removed_by: null, removed_at: null, contacts: null },
  { id: 'bl-3', contact_id: 'c4', phone: null, reason: 'Cliente sem interesse', reason_code: 'cliente_sem_interesse', blocked_by: 'p', created_at: '2026-09-03T10:00:00.000Z', origin: 'manual', campaign_id: null, expires_at: null, removed_by: null, removed_at: null, contacts: { name: 'Diego Alves', phone: '+5511966660004', company: null, avatar_url: null } },
];

const CATALOGO = [
  { code: 'opt_out', label: 'Opt-out solicitado', tone: 'informativo', active: true, is_system: true, sort_order: 10 },
  { code: 'lgpd', label: 'LGPD', tone: 'crítico', active: true, is_system: true, sort_order: 40 },
  { code: 'cliente_sem_interesse', label: 'Cliente sem interesse', tone: 'alerta', active: true, is_system: false, sort_order: 110 },
  { code: 'concorrente', label: 'Concorrente', tone: 'alerta', active: false, is_system: false, sort_order: 120 },
];

vi.mock('@/integrations/supabase/client', () => {
  const chain = (data: unknown[]) => {
    const self: Record<string, unknown> = {};
    for (const m of ['select', 'not', 'is', 'or', 'order', 'range']) self[m] = () => self;
    self.limit = () => Promise.resolve({ data, error: null });
    self.then = (resolve: unknown, reject: unknown) =>
      Promise.resolve({ data, error: null }).then(resolve as (v: unknown) => unknown, reject as (e: unknown) => unknown);
    return self;
  };
  return {
    supabase: {
      auth: { getUser: () => Promise.resolve({ data: { user: null }, error: null }) },
      from: (table: string) => chain(table === 'talkx_blacklist' ? BL : []),
    },
  };
});

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: (table: string) => ({
    select: () => ({
      order: () => Promise.resolve(h.reasonsError ? { data: null, error: h.reasonsError } : { data: h.reasons, error: null }),
    }),
    insert: (payload: Record<string, unknown>) => {
      h.inserts.push({ table, payload });
      return Promise.resolve({ error: h.insertError });
    },
    update: (payload: Record<string, unknown>) => ({
      eq: (_col: string, code: string) => ({
        select: () => {
          h.updates.push({ table, payload, code });
          return Promise.resolve({ data: h.updateRows ?? [{ code }], error: null });
        },
      }),
    }),
  }),
}));

// X176 — a lista vem da RPC `talkx_suppression_list`.
vi.mock('@/hooks/integrations/useTalkXSuppression', async (importOriginal) => {
  const orig = await importOriginal<Record<string, unknown>>();
  return {
    ...orig,
    useTalkXSuppressionList: () => ({ rows: BL.map(toRpcRow), total: BL.length, isLoading: false, isError: false, error: null, refetch: vi.fn() }),
    useTalkXSuppressionActivity: () => ({ isLoading: false, isError: false, items: [], total: 0, refetch: vi.fn() }),
    useTalkXSuppressionStats: () => ({ data: undefined, isLoading: false }),
  };
});

vi.mock('@/hooks/system/useUserRole', () => ({ useUserRole: () => h.role }));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'auth-user-1' }, profile: { id: 'profile-1' }, session: {}, loading: false }),
}));

const toastSuccess = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError, info: vi.fn() } }));

import { TalkXSuppression } from '@/components/talkx/TalkXSuppression';
import { reasonCodeFromLabel } from '@/hooks/integrations/useTalkXSuppressionReasons';

function renderView() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <TalkXSuppression />
    </QueryClientProvider>,
  );
}

async function abrirMotivos() {
  renderView();
  await screen.findByText('Ana Souza');
  fireEvent.click(await screen.findByRole('button', { name: /Gerenciar motivos/ }));
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByText('Concorrente');
  return dialog;
}

function linhaDo(dialog: HTMLElement, label: string): HTMLElement {
  return within(dialog).getByText(label).closest('li') as HTMLElement;
}

beforeEach(() => {
  h.reasons = CATALOGO.map((r) => ({ ...r }));
  h.reasonsError = null;
  h.inserts = [];
  h.insertError = null;
  h.updates = [];
  h.updateRows = null;
  h.role = { isAdmin: true, isSupervisor: true };
  toastSuccess.mockReset();
  toastError.mockReset();
});

describe('X070 — catálogo de motivos de supressão', () => {
  it('lista os motivos do banco com "Sistema", inativo e o uso por reason_code', async () => {
    const dialog = await abrirMotivos();
    const optOut = linhaDo(dialog, 'Opt-out solicitado');
    expect(within(optOut).getByText('Sistema')).toBeTruthy();
    expect(within(optOut).getByText('2 registros')).toBeTruthy();
    expect(within(linhaDo(dialog, 'Cliente sem interesse')).getByText('1 registro')).toBeTruthy();
    expect(within(linhaDo(dialog, 'Concorrente')).getByText('Inativo')).toBeTruthy();
    expect(within(dialog).getAllByText('Sistema')).toHaveLength(2);
    expect(within(dialog).queryByText(/ainda não criada/)).toBeNull();
  });

  it('motivo do sistema não tem renomear nem desativar', async () => {
    const dialog = await abrirMotivos();
    expect(within(dialog).queryByRole('button', { name: /Renomear Opt-out|Desativar Opt-out/ })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /Renomear LGPD|Desativar LGPD/ })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Renomear Cliente sem interesse' })).toBeTruthy();
  });

  it('cria um motivo com code em slug aceito pela CHECK do banco', async () => {
    const dialog = await abrirMotivos();
    fireEvent.change(within(dialog).getByLabelText('Novo motivo'), { target: { value: '  Pedido 2ª vez — Ação!  ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar motivo' }));

    await waitFor(() => expect(h.inserts).toHaveLength(1));
    expect(h.inserts[0]).toEqual({
      table: 'talkx_suppression_reasons',
      payload: { code: 'pedido_vez_acao', label: 'Pedido 2ª vez — Ação!', tone: 'alerta', sort_order: 130 },
    });
    expect(h.inserts[0].payload.code).toMatch(/^[a-z_]+$/);
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Motivo criado'));
  });

  it('rótulo duplicado vira aviso claro', async () => {
    h.insertError = { message: 'duplicate key value violates unique constraint "talkx_suppression_reasons_label_lower_key"', code: '23505' };
    const dialog = await abrirMotivos();
    fireEvent.change(within(dialog).getByLabelText('Novo motivo'), { target: { value: 'cliente sem interesse' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar motivo' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Já existe um motivo com esse nome.'));
  });

  it('renomeia um motivo que não é do sistema', async () => {
    const dialog = await abrirMotivos();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Renomear Cliente sem interesse' }));
    fireEvent.change(within(dialog).getByLabelText('Novo nome de Cliente sem interesse'), { target: { value: ' Sem interesse ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar nome de Cliente sem interesse' }));

    await waitFor(() => expect(h.updates).toHaveLength(1));
    expect(h.updates[0]).toEqual({ table: 'talkx_suppression_reasons', payload: { label: 'Sem interesse' }, code: 'cliente_sem_interesse' });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Motivo renomeado'));
  });

  it('desativa e reativa motivos que não são do sistema', async () => {
    const dialog = await abrirMotivos();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Desativar Cliente sem interesse' }));
    await waitFor(() => expect(h.updates).toHaveLength(1));
    expect(h.updates[0]).toMatchObject({ payload: { active: false }, code: 'cliente_sem_interesse' });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Reativar Concorrente' }));
    await waitFor(() => expect(h.updates).toHaveLength(2));
    expect(h.updates[1]).toMatchObject({ payload: { active: true }, code: 'concorrente' });
  });

  it('UPDATE barrado pela RLS (0 linhas) avisa falta de permissão, não sucesso', async () => {
    h.updateRows = [];
    const dialog = await abrirMotivos();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Desativar Cliente sem interesse' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Sem permissão para alterar os motivos.'));
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('perfil sem admin/supervisor só lê', async () => {
    h.role = { isAdmin: false, isSupervisor: false };
    const dialog = await abrirMotivos();
    expect(within(dialog).queryByRole('button', { name: /Renomear|Desativar|Reativar|Criar motivo/ })).toBeNull();
    expect(within(dialog).getByText(/Só administradores e supervisores/)).toBeTruthy();
  });

  it('erro ao ler o catálogo mostra o aviso e os motivos do sistema, sem escrita', async () => {
    h.reasonsError = { message: 'falhou' };
    renderView();
    await screen.findByText('Ana Souza');
    fireEvent.click(await screen.findByRole('button', { name: /Gerenciar motivos/ }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/Não foi possível carregar o catálogo/)).toBeTruthy();
    expect(within(dialog).getByText('LGPD / revogação de consentimento')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /Renomear|Desativar|Criar motivo/ })).toBeNull();
  });

  it('o Adicionar lista só os motivos ativos e grava o reason_code do catálogo', async () => {
    renderView();
    await screen.findByText('Ana Souza');
    fireEvent.click(await screen.findByRole('button', { name: /Adicionar contato/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.mouseDown(within(dialog).getByRole('tab', { name: 'Telefone avulso' }));
    fireEvent.change(await within(dialog).findByLabelText('Telefone'), { target: { value: '11998877665' } });

    const motivo = within(dialog).getByRole('combobox', { name: 'Motivo' });
    await waitFor(() => expect(motivo.textContent).toContain('Opt-out solicitado'));
    fireEvent.pointerDown(motivo, { button: 0, ctrlKey: false, pointerType: 'mouse' });
    const opcoes = screen.getAllByRole('option').map((o) => (o.textContent ?? '').trim());
    expect(opcoes).toEqual(['Opt-out solicitado', 'LGPD', 'Cliente sem interesse', 'Outro']);
    fireEvent.click(screen.getByRole('option', { name: 'Cliente sem interesse' }));

    fireEvent.click(within(dialog).getByRole('button', { name: /^Bloquear$/ }));
    await waitFor(() => expect(h.inserts).toHaveLength(1));
    expect(h.inserts[0]).toMatchObject({
      table: 'talkx_blacklist',
      payload: { phone: '11998877665', reason: 'Cliente sem interesse', reason_code: 'cliente_sem_interesse', origin: 'manual' },
    });
  });

  it('reasonCodeFromLabel gera só [a-z_]', () => {
    expect(reasonCodeFromLabel('Número inválido')).toBe('numero_invalido');
    expect(reasonCodeFromLabel(' 123 ')).toBe('');
  });
});
