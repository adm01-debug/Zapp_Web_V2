import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: vi.fn().mockResolvedValue({ data: null, error: null }) },
}));

vi.mock('@/hooks/integrations/useTalkX', () => ({
  useTalkX: () => ({ campaigns: [], isLoading: false, isError: false, error: null, isLive: false, refetchCampaigns: vi.fn() }),
}));

const withQuery = (ui: React.ReactElement) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {ui}
  </QueryClientProvider>
);

/**
 * X085 — "Variantes em conjunto, arquivar, guarda, importacao".
 *
 * A RPC `save_talkx_template_variants` existe no banco desde 12/10/2026 e grava o
 * conjunto A/B/C numa transacao (2 ou 3 variantes, pesos somando 100, id preservado,
 * recusa remover variante com destinatario). O editor, porem, continuava fazendo N
 * updates + 1 insert: quando uma chamada falhava no meio, o conjunto ficava invalido
 * (A=40, B=40, ninguem somando 100) e o agente so descobria depois.
 *
 * Este teste fixa a ligacao: toda mudanca no conjunto sai numa chamada unica.
 */

const fetchVariants = vi.fn();
const fetchVersionHistory = vi.fn();
const saveVariant = vi.fn();
const deleteVariant = vi.fn();
const saveVariantsBatch = vi.fn();
const countVariantRecipients = vi.fn();

vi.mock('@/hooks/integrations/useTalkXTemplates', () => ({
  useTalkXTemplates: () => ({
    templates: [],
    isLoading: false,
    createTemplate: { mutate: vi.fn(), mutateAsync: vi.fn() },
    updateTemplate: { mutate: vi.fn(), mutateAsync: vi.fn() },
    duplicateTemplate: { mutate: vi.fn(), mutateAsync: vi.fn() },
    testTemplate: vi.fn(),
    fetchVersionHistory,
    fetchVariants,
    saveVariant,
    deleteVariant,
    saveVariantsBatch,
    countVariantRecipients,
  }),
}));
vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => ({ isAdmin: true, isSupervisor: false }),
}));

import { TalkXTemplateEditor } from '../TalkXTemplateEditor';

const tpl = {
  id: 'tpl-A', name: 'Template A', description: null, category: 'geral', content: 'corpo do template A',
  media_url: null, media_type: null, tags: [], status: 'approved' as const, use_count: 0, created_by: null,
  custom_variables: [], created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
};

const variante = (id: string, label: 'A' | 'B' | 'C', content: string, weight: number) => ({
  id, template_id: 'tpl-A', label, content, media_url: null, media_type: null, weight,
  created_at: '2026-01-01T00:00:00Z',
});

const flush = () => act(async () => { await Promise.resolve(); });

const renderEditor = () => render(withQuery(
  <TalkXTemplateEditor templates={[tpl as never]} isLoading={false} editing={tpl as never} onClose={vi.fn()} />,
));

/** Abre o painel de variacoes A/B (ha duas copias do painel: rail xl e gaveta). */
async function abrirPainelVariantes() {
  fireEvent.click(screen.getAllByRole('button', { name: 'Adicionar variante' })[0]);
  await flush();
}

const somarPesos = (lista: Array<{ weight: number }>) => lista.reduce((total, item) => total + item.weight, 0);

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  countVariantRecipients.mockResolvedValue(0);
  saveVariant.mockResolvedValue(undefined);
  deleteVariant.mockResolvedValue(undefined);
  saveVariantsBatch.mockResolvedValue({ saved_count: 3 });
  vi.stubGlobal('confirm', vi.fn(() => true));
});

describe('X085 — variantes gravadas em conjunto (uma transacao)', () => {
  it('adicionar a terceira variante envia o conjunto inteiro numa chamada, somando 100%', async () => {
    fetchVariants.mockResolvedValue([variante('v-a', 'A', 'texto A', 50), variante('v-b', 'B', 'texto B', 50)]);
    renderEditor();
    await abrirPainelVariantes();

    fireEvent.click(screen.getAllByRole('button', { name: /Adicionar variante C/ })[0]);
    await flush();

    expect(saveVariantsBatch).toHaveBeenCalledTimes(1);
    const [templateId, payload] = saveVariantsBatch.mock.calls[0];
    expect(templateId).toBe('tpl-A');
    expect(payload).toHaveLength(3);
    expect(payload.map((v: { label: string }) => v.label)).toEqual(['A', 'B', 'C']);
    expect(payload.filter((v: { id?: string }) => v.id).map((v: { id: string }) => v.id)).toEqual(['v-a', 'v-b']);
    expect(somarPesos(payload)).toBe(100);
    // Nenhuma gravacao solta: o conjunto nao passa mais por N updates.
    expect(saveVariant).not.toHaveBeenCalled();
  });

  it('remover de tres para duas tambem vai numa chamada, com os pesos rebalanceados', async () => {
    fetchVariants.mockResolvedValue([
      variante('v-a', 'A', 'texto A', 34), variante('v-b', 'B', 'texto B', 33), variante('v-c', 'C', 'texto C', 33),
    ]);
    renderEditor();
    await abrirPainelVariantes();

    const remover = screen.getAllByRole('button', { name: '×' });
    fireEvent.click(remover[remover.length - 1]);
    await flush();

    expect(deleteVariant).not.toHaveBeenCalled();
    expect(saveVariantsBatch).toHaveBeenCalledTimes(1);
    const [, payload] = saveVariantsBatch.mock.calls[0];
    expect(payload).toHaveLength(2);
    expect(somarPesos(payload)).toBe(100);
    expect(payload.map((v: { label: string }) => v.label)).toEqual(['A', 'B']);
  });

  // O banco cobra soma 100 no fim de cada transacao (talkx_template_variants_weight_sum):
  // gravar so a sobrevivente com 100, sem apagar a outra, soma 150 e e recusado.
  it.each([
    ['B', 1, 'v-a'],
    ['A', 0, 'v-b'],
  ])('remover %s de duas para uma vai ao lote, que apaga e reajusta juntos', async (_label, indice, idQueFica) => {
    fetchVariants.mockResolvedValue([variante('v-a', 'A', 'texto A', 50), variante('v-b', 'B', 'texto B', 50)]);
    renderEditor();
    await abrirPainelVariantes();

    fireEvent.click(screen.getAllByRole('button', { name: '×' })[indice]);
    await flush();

    expect(saveVariantsBatch).toHaveBeenCalledTimes(1);
    const [, payload] = saveVariantsBatch.mock.calls[0];
    expect(payload).toEqual([expect.objectContaining({ id: idQueFica, weight: 100 })]);
    expect(saveVariant).not.toHaveBeenCalled();
    expect(deleteVariant).not.toHaveBeenCalled();
  });

  it('a primeira variante do teste e gravada sozinha, fora do lote', async () => {
    fetchVariants.mockResolvedValue([]);
    renderEditor();
    await abrirPainelVariantes();

    fireEvent.click(screen.getAllByRole('button', { name: /Adicionar variante A/ })[0]);
    await flush();

    expect(saveVariantsBatch).not.toHaveBeenCalled();
    expect(saveVariant).toHaveBeenCalledTimes(1);
    expect(saveVariant.mock.calls[0][1]).toEqual(expect.objectContaining({ label: 'A', weight: 100 }));
  });

  it('erro de negocio do banco aparece traduzido, sem codigo cru na tela', async () => {
    const { toast } = await import('sonner');
    const erro = vi.spyOn(toast, 'error').mockImplementation(() => 'id' as never);
    fetchVariants.mockResolvedValue([variante('v-a', 'A', 'texto A', 50), variante('v-b', 'B', 'texto B', 50)]);
    saveVariantsBatch.mockRejectedValue(new Error('Uma variante que já recebeu envios não pode ser removida.'));
    renderEditor();
    await abrirPainelVariantes();

    fireEvent.click(screen.getAllByRole('button', { name: /Adicionar variante C/ })[0]);
    await flush();

    expect(erro).toHaveBeenCalledWith(expect.stringContaining('já recebeu envios'));
    erro.mockRestore();
  });
});
