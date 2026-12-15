import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * X090 — menu ⋮ único de template e aprovação com aprovador.
 *
 * Antes: cartão com 3 botões soltos (Editar, Duplicar, Excluir), sem Testar nem
 * Arquivar no mesmo lugar, e o status do editor era um select livre — qualquer
 * pessoa aprovava o próprio template. Agora as ações saem de um menu ⋮ (mesmas
 * no cartão, na linha e na biblioteca), "Testar" só aparece para admin/supervisor
 * (mesmo predicado do `talkx-send` action=test) e a troca de status passa pela
 * RPC `talkx_set_template_status`, que guarda quem aprovou.
 */

beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
});

const h = vi.hoisted(() => ({
  duplicated: [] as string[],
  archived: [] as Array<{ id: string; archived: boolean }>,
  deleted: [] as string[],
  status: [] as Array<{ id: string; status: string; reason: string | null }>,
  role: { isAdmin: true, isSupervisor: false },
  template: {
    id: 'tpl-1',
    name: 'Boas-vindas',
    description: 'Primeiro contato',
    category: 'geral',
    content: 'Olá {{nome}}',
    media_url: null,
    media_type: null,
    tags: [] as string[],
    status: 'review',
    use_count: 3,
    created_by: 'p-1',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    approved_by: null,
    approved_at: null,
    rejection_reason: null,
  },
}));

vi.mock('@/hooks/system/useDownloadPermission', () => ({
  useDownloadPermission: () => ({ canDownload: true, isLoading: false }),
}));
vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => h.role,
}));
vi.mock('@/hooks/integrations/useTalkXTemplates', () => ({
  useTalkXTemplates: () => ({
    templates: [h.template],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    createTemplate: { mutate: vi.fn() },
    updateTemplate: { mutate: vi.fn() },
    deleteTemplate: { mutate: (t: { id: string }) => h.deleted.push(t.id) },
    duplicateTemplate: { mutate: (t: { id: string }) => h.duplicated.push(t.id) },
    archiveTemplate: { mutate: (p: { id: string; archived: boolean }) => h.archived.push(p) },
    setTemplateStatus: { mutate: (p: { id: string; status: string; reason: string | null }) => h.status.push(p) },
    testTemplate: { mutate: vi.fn() },
    conversion: { data: null, isLoading: false, isError: false },
    fetchVersionHistory: vi.fn(),
  }),
}));
vi.mock('@/hooks/integrations/useTalkXTemplateStats', () => ({
  useTalkXTemplateLibraryStats: () => ({ data: null, stats: null, isLoading: false, isError: false }),
  useTalkXTemplateStats: () => ({ stats: null, isLoading: false }),
  pointsDelta: () => null,
  TALKX_TEMPLATE_STATS_PERIODS: [7, 30, 90],
}));

vi.mock('@/hooks/integrations/useTalkXTemplatesConversion', () => ({
  SUGGESTION_MIN_SENT: 5,
  useTalkXTemplatesConversion: () => ({ conversion: null, state: { status: 'idle' } }),
}));

// O editor importa `useTalkX`, que abre canal Realtime de campanhas. Sem este
// mock o teste abria WebSocket de verdade (undici) e derrubava o arquivo.
vi.mock('@/hooks/integrations/useTalkX', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/integrations/useTalkX')>()),
  useTalkX: () => ({ campaigns: [] }),
}));

import { TalkXTemplates } from '../TalkXTemplates';

function renderTela() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <TalkXTemplates onUseTemplate={vi.fn()} />
    </QueryClientProvider>,
  );
}

async function abrirMenu() {
  // O editor aberto cobre a biblioteca: fecha antes de voltar ao cartão.
  const fechar = screen.queryByRole('button', { name: /Fechar|Voltar/ });
  if (fechar) await act(async () => { fireEvent.click(fechar); });
  await act(async () => {
    fireEvent.pointerDown(await screen.findByRole('button', { name: /Ações de Boas-vindas/ }), {
      button: 0, ctrlKey: false, pointerType: 'mouse',
    });
  });
  return screen.findByRole('menu');
}

/** Abre o template no editor pelo menu ⋮ -> Editar (o cartão não tem mais botão solto). */
async function abrirEditor() {
  await abrirMenu();
  await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: /Editar/ })); });
}

beforeEach(() => {
  h.duplicated = [];
  h.archived = [];
  h.deleted = [];
  h.status = [];
  h.role = { isAdmin: true, isSupervisor: false };
});

describe('X090 · ações unificadas no menu ⋮', () => {
  it('não deixa mais botões soltos de ação no cartão', async () => {
    renderTela();
    await screen.findByText('Boas-vindas');
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Duplicar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Excluir' })).toBeNull();
  });

  it('menu traz Editar, Usar, Duplicar, Testar, Arquivar e Excluir', async () => {
    renderTela();
    const menu = await abrirMenu();
    const rotulos = Array.from(menu.querySelectorAll('[role="menuitem"]')).map((item) => item.textContent?.trim());
    expect(rotulos).toEqual(['Editar', 'Usar em campanha', 'Duplicar', 'Testar', 'Arquivar', 'Excluir']);
  });

  it('duplicar pelo menu chama a RPC do template', async () => {
    renderTela();
    const menu = await abrirMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Duplicar/ }));
    await waitFor(() => expect(h.duplicated).toEqual(['tpl-1']));
    expect(menu).toBeTruthy();
  });

  it('arquivar pelo menu chama a RPC de arquivamento', async () => {
    renderTela();
    await abrirMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Arquivar/ }));
    await waitFor(() => expect(h.archived).toEqual([{ id: 'tpl-1', archived: true }]));
  });
});

describe('X090 · aprovação com aprovador', () => {
  it('admin vê Aprovar e Devolver; aprovar troca o status pela RPC', async () => {
    renderTela();
    await screen.findByText('Boas-vindas');
    await abrirEditor();
    const aprovar = await screen.findByRole('button', { name: /Aprovar/ });
    expect(screen.getByRole('button', { name: /Devolver/ })).toBeTruthy();
    fireEvent.click(aprovar);
    await waitFor(() => expect(h.status).toEqual([{ id: 'tpl-1', status: 'approved', reason: null }]));
  });

  it('devolver exige motivo e manda o motivo para a RPC', async () => {
    renderTela();
    await screen.findByText('Boas-vindas');
    await abrirEditor();
    fireEvent.click(await screen.findByRole('button', { name: /Devolver/ }));
    const confirmar = screen.getByRole('button', { name: /Confirmar devolução/ }) as HTMLButtonElement;
    expect(confirmar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Motivo da devolução'), { target: { value: 'Tom muito informal' } });
    fireEvent.click(confirmar);
    await waitFor(() => expect(h.status).toEqual([
      { id: 'tpl-1', status: 'draft', reason: 'Tom muito informal' },
    ]));
  });

  it('agente não vê Testar nem Aprovar e só pode enviar para revisão', async () => {
    h.role = { isAdmin: false, isSupervisor: false };
    renderTela();
    const menu = await abrirMenu();
    const rotulos = Array.from(menu.querySelectorAll('[role="menuitem"]')).map((item) => item.textContent?.trim());
    expect(rotulos).not.toContain('Testar');
    // O menu fica aberto: fecha pelo mesmo gatilho antes de abrir o editor.
    await act(async () => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    });

    await abrirEditor();
    await screen.findByText('Boas-vindas');
    expect(screen.queryByRole('button', { name: /Aprovar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Devolver/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Enviar para revisão/ })).toBeNull();
  });
});
