import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

/**
 * X096 — botões/enquete anexados ao TEMPLATE. *
 *
 * O que estava pela metade: `TalkXMediaDropzone` + `useTalkXMediaUpload` foram
 * escritos (validação de 16 MB, tipos do CAP-059, upload para o bucket privado
 * `talkx-media`) e montados no wizard (X129, `TalkXCampaignWizard.tsx:726`), mas o
 * EDITOR DE TEMPLATE seguia com um `<Input>` de URL. E o `save` só aceitava
 * `https://`, então, mesmo montando o componente, todo arquivo enviado seria
 * recusado — a referência que o upload grava é a nua `talkx-media/<caminho>`, que o
 * envio assina em `talkx-send/process-recipient.ts:90-110` (X062).
 *
 * Pré-condições conferidas no banco oficial em 02/12/2026: bucket `talkx-media`
 * existe, privado, `file_size_limit = 16777216` (16 MB).
 */

const mocks = vi.hoisted(() => ({
  updateMutateAsync: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  templates: [
    {
      id: 'tpl_1', name: 'Promoção do mês', description: 'Oferta de outubro', category: 'geral',
      content: 'Promoção do mês: 20% off',
      // tipados: os casos trocam para URL antiga e o literal `null` prenderia o tipo.
      media_url: null as string | null, media_type: null as string | null, tags: [] as string[],
      status: 'approved' as const, use_count: 10, created_by: null, custom_variables: [] as string[],
      created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    },
  ],
}));

vi.mock('sonner', () => ({ toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() } }));
vi.mock('@/hooks/integrations/useTalkX', () => ({
  useTalkX: () => ({ campaigns: [], isLoading: false, isError: false, error: null, refetchCampaigns: vi.fn() }),
}));
vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => ({ isAdmin: false, isSupervisor: false, isLoading: false }),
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
    isLoading: false, isError: false, error: null, refetch: vi.fn(),
    createTemplate: { mutate: vi.fn(), mutateAsync: vi.fn() },
    updateTemplate: { mutate: vi.fn(), mutateAsync: mocks.updateMutateAsync },
    deleteTemplate: { mutate: vi.fn() },
    duplicateTemplate: { mutate: vi.fn(), mutateAsync: vi.fn() },
    testTemplate: vi.fn(),
    fetchVersionHistory: vi.fn().mockResolvedValue([]),
    fetchVariants: vi.fn().mockResolvedValue([]),
    saveVariant: vi.fn(), deleteVariant: vi.fn(), countVariantRecipients: vi.fn(),
  }),
}));
vi.mock('@/hooks/connections/useConnectionOptions', () => ({
  useConnectionOptions: () => ({ data: [{ id: 'conn-1', name: 'WhatsApp 1', instance_id: 'i1' }], isLoading: false }),
}));

// O upload de verdade fala com o Storage; aqui ele devolve a MESMA forma que o
// módulo real produz (`talkx-media/<profile>/<uuid>-<arquivo>`).
vi.mock('../useTalkXMediaUpload', async () => {
  const real = await vi.importActual<typeof import('../useTalkXMediaUpload')>('../useTalkXMediaUpload');
  return {
    ...real,
    useTalkXMediaUpload: () => ({ upload: mocks.upload, remove: mocks.remove }),
  };
});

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
  vi.stubGlobal('confirm', vi.fn(() => true));
  (mocks.templates[0] as Record<string, unknown>).interactive = null;
});

describe('X096 — botões/enquete no editor de template', () => {
  it('mostra o bloco de CTA e, sem CTA, não envia `p_interactive` com botão inventado', async () => {
    mocks.updateMutateAsync.mockResolvedValue(undefined);
    renderEditor();

    expect(screen.getByText('Botões e enquete')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Salvar template/ }));
    await waitFor(() => expect(mocks.updateMutateAsync).toHaveBeenCalledTimes(1));
    expect((mocks.updateMutateAsync.mock.calls[0][0] as Record<string, unknown>).interactive).toBeNull();
  });

  it('template que já tem botões abre com o CTA hidratado e o save o persiste', async () => {
    const interactive = { buttons: [{ type: 'reply', label: 'Quero agora' }] };
    (mocks.templates[0] as Record<string, unknown>).interactive = interactive;
    mocks.updateMutateAsync.mockResolvedValue(undefined);
    renderEditor();

    expect(screen.getByDisplayValue('Quero agora')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Salvar template/ }));
    await waitFor(() => expect(mocks.updateMutateAsync).toHaveBeenCalledTimes(1));
    expect((mocks.updateMutateAsync.mock.calls[0][0] as Record<string, unknown>).interactive).toEqual(interactive);
  });
});
