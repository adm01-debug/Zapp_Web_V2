import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

/**
 * X098 — nota da versão e proteção de alterações no editor de template.
 *
 * O backend já gravava a nota (`updateTemplate` -> RPC de snapshot com `p_note`) e
 * o histórico já a devolvia, mas nenhuma tela pedia nem mostrava: toda versão saía
 * sem explicação de por que foi publicada. E fechar/recarregar a aba com edição
 * pendente perdia tudo em silêncio — o editor só confirmava a TROCA de template.
 */

const mocks = vi.hoisted(() => ({
  updateMutateAsync: vi.fn(),
  fetchVersionHistory: vi.fn(),
  templates: [
    {
      id: 'tpl_1', name: 'Promoção do mês', description: 'Oferta de outubro', category: 'geral',
      content: 'Promoção do mês: 20% off', media_url: null, media_type: null, tags: [] as string[],
      status: 'approved' as const, use_count: 10, created_by: null, custom_variables: [] as string[],
      created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    },
  ],
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ profile: { id: 'profile-1' } }),
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));

vi.mock('@/hooks/integrations/useTalkX', () => ({
  useTalkX: () => ({ campaigns: [], isLoading: false, isError: false, error: null, refetchCampaigns: vi.fn() }),
}));

vi.mock('@/hooks/integrations/useTalkXTemplateStats', () => ({
  useTalkXTemplateLibraryStats: () => ({ stats: null }),
  useTalkXTemplateStats: () => ({ stats: null }),
  pointsDelta: () => null,
  TALKX_TEMPLATE_STATS_PERIODS: [7, 30, 90],
  TALKX_STATS_MIN_BASE: 10,
}));

vi.mock('@/hooks/integrations/useTalkXTemplates', () => ({
  useTalkXTemplates: () => ({
    templates: mocks.templates,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    createTemplate: { mutate: vi.fn(), mutateAsync: vi.fn() },
    updateTemplate: { mutate: vi.fn(), mutateAsync: mocks.updateMutateAsync },
    deleteTemplate: { mutate: vi.fn() },
    duplicateTemplate: { mutate: vi.fn(), mutateAsync: vi.fn() },
    testTemplate: vi.fn(),
    fetchVersionHistory: mocks.fetchVersionHistory,
    fetchVariants: vi.fn().mockResolvedValue([]),
    saveVariant: vi.fn(),
    deleteVariant: vi.fn(),
    countVariantRecipients: vi.fn(),
  }),
}));

vi.mock('@/hooks/connections/useConnectionOptions', () => ({
  useConnectionOptions: () => ({ data: [{ id: 'conn-1', name: 'WhatsApp 1', instance_id: 'i1' }], isLoading: false }),
}));
vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => ({ isAdmin: true, isSupervisor: false }),
}));

import { TalkXTemplateEditor } from '../TalkXTemplateEditor';

const renderEditor = () => render(
  <TalkXTemplateEditor
    templates={mocks.templates as never}
    isLoading={false}
    editing={mocks.templates[0] as never}
    onClose={vi.fn()}
  />,
);

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.fetchVersionHistory.mockResolvedValue([]);
  mocks.updateMutateAsync.mockResolvedValue(undefined);
  vi.stubGlobal('confirm', vi.fn(() => true));
});

describe('X098 — nota da versão', () => {
  it('a nota digitada é o que o save manda para a versão', async () => {
    renderEditor();

    fireEvent.change(screen.getByLabelText('Nota desta versão'), { target: { value: 'Ajuste de tom no CTA' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar template/ }));

    await waitFor(() => expect(mocks.updateMutateAsync).toHaveBeenCalledTimes(1));
    expect(mocks.updateMutateAsync.mock.calls[0][0]).toMatchObject({
      id: 'tpl_1',
      note: 'Ajuste de tom no CTA',
    });
  });

  it('sem nota, o caminho antigo é mantido (note nulo)', async () => {
    renderEditor();

    fireEvent.click(screen.getByRole('button', { name: /Salvar template/ }));

    await waitFor(() => expect(mocks.updateMutateAsync).toHaveBeenCalledTimes(1));
    expect(mocks.updateMutateAsync.mock.calls[0][0]).toMatchObject({ id: 'tpl_1', note: null });
  });

  it('o histórico mostra a nota de cada versão', async () => {
    mocks.fetchVersionHistory.mockResolvedValue([
      {
        id: 'v1', template_id: 'tpl_1', version_number: 3, name: 'Promoção do mês', description: null,
        content: 'Promoção do mês: 20% off', category: 'geral', status: 'approved', media_url: null,
        media_type: null, tags: [], custom_variables: [], created_at: '2026-12-01T10:00:00Z',
        note: 'Revisão do preço',
      },
    ]);
    renderEditor();

    fireEvent.click(screen.getByRole('button', { name: 'Ver versões' }));

    await waitFor(() => expect(screen.getByText('Revisão do preço')).toBeTruthy());
  });
});

describe('X098 — proteção de alterações ao sair', () => {
  it('com edição pendente, fechar a aba pede confirmação do navegador', () => {
    renderEditor();

    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Outra oferta' } });

    const ev = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
  });

  it('sem edição pendente, sair não é bloqueado', () => {
    renderEditor();

    const ev = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
  });
});
