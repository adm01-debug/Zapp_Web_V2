/**
 * F78 — o rascunho JÁ SALVO tem autosave.
 *
 * Vermelho antes: depois de salvar, o único caminho de gravação era o botão
 * "Atualizar rascunho"; fechar a aba no meio da edição perdia o texto. Aqui a
 * tela tem de gravar sozinha, avisar no rodapé e NÃO gravar texto vazio.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('@/hooks/integrations/useMultiplixPressao', () => ({
  useMultiplixPressao: () => ({ data: [], isError: false }),
  acionadasNaJanela: (rows: unknown[]) => rows,
  descreverPressao: () => '',
}));
vi.mock('@/components/multiplix/MultiplixConnectionPicker', () => ({ MultiplixConnectionPicker: () => null }));
vi.mock('@/hooks/integrations/useMultiplixSendConnections', () => ({
  useMultiplixSendConnections: () => ({ data: [], isLoading: false, isError: false }),
}));
vi.mock('@/components/multiplix/MultiplixSavedAudiences', () => ({ MultiplixSavedAudiences: () => null }));
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number; estimateSize: (i: number) => number }) => {
    const size = options.estimateSize(0);
    const visible = Math.min(options.count, 25);
    return {
      getTotalSize: () => options.count * size,
      getVirtualItems: () =>
        Array.from({ length: visible }, (_, index) => ({
          index, size, start: index * size, end: (index + 1) * size, key: index, lane: 0,
        })),
      measure: () => {},
      measureElement: () => {},
    };
  },
}));

const h = vi.hoisted(() => ({
  rows: [
    {
      company_id: 'c1', company_name: 'Empresa A', ramo_atividade: 'Comércio', uf: 'SP',
      destino_e164: '+5511999999999', destino_origem: 'contato_pessoa', motivo_inclusao: 'cliente',
    },
  ],
  createDispatch: vi.fn(),
  refetch: vi.fn(),
  summary: vi.fn(),
  validate: vi.fn(),
  preview: vi.fn(),
  updateDraft: vi.fn(),
  upsertBlock: vi.fn(),
}));

vi.mock('@/hooks/integrations/useMultiplixDispatches', () => ({
  useMultiplixDispatchesList: () => ({ data: [], refetch: h.refetch }),
  useCreateMultiplixDispatch: () => ({ mutateAsync: h.createDispatch, isPending: false }),
  confirmCreatedDraft: vi.fn(),
}));

vi.mock('@/hooks/integrations/useMultiplixAudience', () => ({
  useMultiplixRamos: () => ({ data: [], isLoading: false }),
  useMultiplixUfs: () => ({ data: [], isLoading: false }),
  useMultiplixSearch: () => ({
    mutate: (_vars: unknown, opts?: { onSuccess?: (rows: unknown) => void }) => opts?.onSuccess?.(h.rows),
    isPending: false, isError: false, error: null,
  }),
  useMultiplixCount: () => ({ mutate: vi.fn(), isPending: false, data: undefined }),
  MultiplixOverLimitError: class MultiplixOverLimitError extends Error {
    count = 0;
    limit: number | null = null;
  },
}));

vi.mock('@/hooks/integrations/useMultiplixReview', () => ({
  fetchMultiplixEligibilitySummary: h.summary,
  fetchMultiplixValidate: h.validate,
  fetchMultiplixPreview: h.preview,
  updateMultiplixDraft: h.updateDraft,
  upsertMultiplixTextBlock: h.upsertBlock,
}));

vi.mock('@/components/multiplix/MultiplixMonitor', () => ({
  MultiplixMonitor: ({ dispatchId }: { dispatchId: string }) => <div data-testid="monitor">monitor:{dispatchId}</div>,
}));

import MultiplixView from '@/components/multiplix/MultiplixView';

const SUMMARY = {
  total: 1, eligible: 1, noDestination: 0, suppressed: 0, outOfScope: 0, companyWithoutPerson: 0,
  queryPhrase: 'segmento: clientes', transient: { mediaPending: 0, connectionUnavailable: 0, requiresTemplate: 0 },
  rows: [{
    recipientId: 'r1', companyId: 'c1', companyName: 'Empresa A', destinoE164: '+5511999999999',
    bucket: 'eligible', classification: 'eligible', eligibilityReason: null, inclusionReason: 'cliente',
  }],
};

const VALIDATE_OK = {
  ok: true, dispatchId: 'd9', sampleRecipientId: 'r1', errors: [], warnings: [],
  summary: { substituicao_aprovada: 1, exclusao: 0, unknown_placeholder: 0, same_audio_placeholder: 0, missing_field: 0 },
};

const PREVIEW = {
  dispatchId: 'd9', recipientId: 'r1',
  recipient: { id: 'r1', companyName: 'Empresa A', destinoE164: '+5511999999999' },
  timezone: 'America/Sao_Paulo', text: 'Olá Empresa A!',
  blocks: [{ block_id: 'b1', block_order: 1, block_type: 'text', personalization_mode: null, content_version: 1, text: 'Olá Empresa A!', asset: null }],
};

async function salvarRascunho(mensagem = 'Olá {{empresa}}!') {
  fireEvent.change(screen.getByLabelText('Buscar por nome'), { target: { value: 'a' } });
  fireEvent.click(screen.getByRole('button', { name: /buscar/i }));
  fireEvent.click(await screen.findByLabelText('Selecionar Empresa A'));
  fireEvent.change(screen.getByLabelText('Nome do disparo'), { target: { value: 'Convite feira' } });
  fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: mensagem } });
  fireEvent.click(screen.getByRole('button', { name: /^salvar rascunho$/i }));
  await screen.findByRole('button', { name: /atualizar rascunho/i });
}

describe('MultiplixView — autosave do rascunho salvo (F78)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.createDispatch.mockResolvedValue({ id: 'd9', recipientCount: 1 });
    h.updateDraft.mockResolvedValue(undefined);
    h.upsertBlock.mockResolvedValue('b2');
    h.summary.mockResolvedValue(SUMMARY);
    h.validate.mockResolvedValue(VALIDATE_OK);
    h.preview.mockResolvedValue(PREVIEW);
  });

  afterEach(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });

  it('digitar depois de salvar grava sozinho, sem tocar no botão, e avisa no rodapé', async () => {
    render(<MultiplixView />);
    await salvarRascunho();
    expect(h.updateDraft).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá de novo {{empresa}}!' } });

    await waitFor(
      () => expect(h.updateDraft).toHaveBeenCalledWith('d9', expect.objectContaining({ messageTemplate: 'Olá de novo {{empresa}}!' })),
      { timeout: 4000 },
    );
    expect(h.upsertBlock).toHaveBeenCalledWith({ dispatchId: 'd9', text: 'Olá de novo {{empresa}}!', blockId: null });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Salvo automaticamente'));
    // Um disparo só: o autosave atualiza o MESMO rascunho.
    expect(h.createDispatch).toHaveBeenCalledTimes(1);
  });

  it('não grava texto vazio — isso apagaria o rascunho bom no servidor', async () => {
    render(<MultiplixView />);
    await salvarRascunho();

    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: '' } });

    await new Promise((resolve) => setTimeout(resolve, 1600));
    expect(h.updateDraft).not.toHaveBeenCalled();
    expect(h.upsertBlock).not.toHaveBeenCalled();
  });

  it('esconder a aba grava na hora, sem esperar a cadência', async () => {
    render(<MultiplixView />);
    await salvarRascunho();
    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Saiu da aba {{empresa}}!' } });

    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));

    await waitFor(() => expect(h.upsertBlock).toHaveBeenCalledWith({
      dispatchId: 'd9', text: 'Saiu da aba {{empresa}}!', blockId: null,
    }), { timeout: 800 });
  });
});