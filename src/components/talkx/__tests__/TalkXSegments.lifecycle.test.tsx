import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * X101 — ciclo de vida do segmento na tela: rascunho, aviso de alteração não
 * publicada, descarte e arquivamento.
 *
 * O TalkXSegments REAL entra (importOriginal); só o ciclo de vida virou spy. O
 * defeito que estes casos travam: a biblioteca publicava direto por UPDATE, sem
 * rascunho, sem revisão e sem versão — quem editava via o público mudar na hora
 * e não havia como preparar a regra antes de publicar.
 */

const f = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  draft: vi.fn(),
  publish: vi.fn(),
  discard: vi.fn(),
  archive: vi.fn(),
  restore: vi.fn(),
}));

const state = vi.hoisted(() => ({ segments: [] as unknown[] }));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ profile: { id: 'user-1' } }) }));

vi.mock('@/lib/supabaseHelpers', () => ({
  fromTable: () => {
    const chain: Record<string, unknown> = {};
    chain.select = () => chain;
    chain.eq = () => chain;
    chain.order = () => chain;
    chain.single = () => Promise.resolve({ data: null, error: null });
    chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve);
    return chain;
  },
}));

vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.not = () => chain;
  chain.or = () => chain;
  chain.order = () => chain;
  chain.limit = () => chain;
  chain.eq = () => chain;
  chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve);
  return {
    supabase: {
      from: () => chain,
      rpc: (_name: string, args?: { p_mode?: string }) => Promise.resolve({
        data: args?.p_mode === 'page'
          ? { mode: 'page', rows: [], has_more: false, next_after: null }
          : { mode: 'count', matched: 42, eligible: 42, suppressed: 0, invalid_phone: 0, legacy_or_deleted: 0 },
        error: null,
      }),
    },
  };
});

vi.mock('@/hooks/integrations/useTalkXSegments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/integrations/useTalkXSegments')>();
  return {
    ...actual,
    useTalkXSegments: () => ({
      segments: state.segments,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
      createSegment: { mutateAsync: f.create },
      updateSegment: { mutateAsync: f.update },
      saveSegmentDraft: { mutateAsync: f.draft },
      publishSegment: { mutateAsync: f.publish },
      discardSegmentDraft: { mutate: f.discard },
      archiveSegment: { mutate: f.archive },
      restoreSegment: { mutate: f.restore },
      deleteSegment: { mutate: vi.fn() },
      refreshEstimates: { mutate: vi.fn() },
    }),
  };
});

import { TalkXSegments } from '@/components/talkx/TalkXSegments';
import type { TalkXSegment } from '@/hooks/integrations/useTalkXSegments';

const publicado: TalkXSegment = {
  id: 'seg-1',
  name: 'Clientes VIP',
  description: null,
  origin: 'custom',
  status: 'active',
  is_favorite: false,
  rules: { groups: [{ id: 'g1', match: 'and', rules: [{ id: 'r1', field: 'tags', op: 'contains', value: 'VIP' }] }] },
  estimated_count: 10,
  last_used_at: null,
  created_by: null,
  created_at: '2026-10-01T10:00:00.000Z',
  updated_at: '2026-10-01T10:00:00.000Z',
  revision: 2,
  published_at: '2026-10-01T10:00:00.000Z',
  draft_rules: null,
  draft_saved_at: null,
  archived_at: null,
};

function renderView() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <TalkXSegments onUseCampaign={() => {}} />
    </QueryClientProvider>,
  );
}

/** Abre o menu da linha: no desktop é o botão da tabela; no celular, o do card. */
async function abrirMenu(nomeDoSegmento = 'Clientes VIP') {
  renderView();
  await screen.findByText(nomeDoSegmento);
  // Radix abre o menu no pointerdown.
  const acoes = screen.getAllByRole('button', { name: 'Ações' });
  const alvo = acoes[acoes.length > 1 ? 1 : 0];
  fireEvent.pointerDown(alvo);
  fireEvent.click(alvo);
}

async function abrirEditor() {
  renderView();
  fireEvent.click(await screen.findByText('Clientes VIP'));
  fireEvent.click(await screen.findByRole('button', { name: 'Editar segmento' }));
  return (await screen.findByPlaceholderText('Nome do segmento…')) as HTMLInputElement;
}

describe('TalkXSegments · ciclo de vida do segmento (X101)', () => {
  beforeEach(() => {
    state.segments = [publicado];
    for (const spy of Object.values(f)) spy.mockReset();
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('Salvar rascunho grava a regra nova e NÃO publica', async () => {
    await abrirEditor();
    fireEvent.change(screen.getByPlaceholderText('Valor…'), { target: { value: 'OURO' } });
    f.draft.mockResolvedValue({ id: 'seg-1', revision: 2, status: 'active', draft_saved_at: '2026-12-06T12:00:00.000Z' });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));

    // A revisão enviada é a que o usuário viu: publicar por cima de quem salvou no
    // meio do caminho tem de ser recusado pelo servidor (stale_segment).
    await waitFor(() => expect(f.draft).toHaveBeenCalledWith(expect.objectContaining({
      id: 'seg-1',
      expectedRevision: 2,
      draft: expect.objectContaining({
        name: 'Clientes VIP',
        rules: expect.objectContaining({ groups: expect.any(Array) }),
      }),
    })));
    expect(f.publish).not.toHaveBeenCalled();
    expect(f.update).not.toHaveBeenCalled();
  });

  it('rascunho pendente aparece na biblioteca e pode ser descartado', async () => {
    state.segments = [{ ...publicado, draft_saved_at: '2026-12-06T12:00:00.000Z' }];
    await abrirMenu();

    expect(screen.getAllByText('Alterações não publicadas').length).toBeGreaterThan(0);
    fireEvent.click(await screen.findByRole('menuitem', { name: /Descartar rascunho/ }));

    expect(f.discard).toHaveBeenCalledWith('seg-1', expect.anything());
  });

  it('arquivar usa a RPC do ciclo de vida, não o status por UPDATE', async () => {
    await abrirMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Arquivar$/ }));

    expect(f.archive).toHaveBeenCalledWith('seg-1', expect.anything());
    expect(f.update).not.toHaveBeenCalled();
  });

  it('segmento arquivado mostra Restaurar em vez de Arquivar', async () => {
    state.segments = [{ ...publicado, status: 'inactive', archived_at: '2026-12-01T12:00:00.000Z' }];
    await abrirMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: /^Restaurar$/ }));

    expect(f.restore).toHaveBeenCalledWith('seg-1', expect.anything());
    expect(f.archive).not.toHaveBeenCalled();
  });
});
