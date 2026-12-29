/**
 * F78 — autosave do rascunho já salvo.
 *
 * Vermelho antes: depois de "Salvar rascunho", editar o texto e fechar a aba
 * perdia tudo — o único caminho de gravação era o botão "Atualizar rascunho".
 * A contagem N×M já existia; o autosave, não.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';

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
  searchMutate: vi.fn(),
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
    mutate: (_vars: unknown, opts?: { onSuccess?: (rows: unknown) => void }) => {
      h.searchMutate(_vars);
      opts?.onSuccess?.(h.rows);
    },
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
// O painel de vozes consulta a edge `multiplix-voices` (React Query): aqui ele
// nao e o objeto do teste e sem provider quebraria a arvore.
vi.mock('@/components/multiplix/MultiplixVoicesPanel', () => ({
  MultiplixVoicesPanel: () => null,
}));


const SUMMARY = {
  total: 1, eligible: 1, noDestination: 0, suppressed: 0, outOfScope: 0, companyWithoutPerson: 0,
  queryPhrase: 'segmento: clientes de São Paulo',
  transient: { mediaPending: 0, connectionUnavailable: 0, requiresTemplate: 0 },
  rows: [],
};

const AUTOSAVE_MS = 1200;

async function salvarRascunhoInicial(texto = 'Olá {{empresa}}!') {
  fireEvent.change(screen.getByLabelText('Buscar por nome'), { target: { value: 'a' } });
  fireEvent.click(screen.getByRole('button', { name: /buscar/i }));
  fireEvent.click(await screen.findByLabelText('Selecionar Empresa A'));
  fireEvent.change(screen.getByLabelText('Nome do disparo'), { target: { value: 'Convite feira' } });
  fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: texto } });
  fireEvent.click(screen.getByRole('button', { name: /^salvar rascunho$/i }));
  await waitFor(() => expect(h.summary).toHaveBeenCalledWith('d9'));
}

const esperaPausa = () => new Promise((resolve) => setTimeout(resolve, AUTOSAVE_MS + 400));

describe('MultiplixView — autosave do rascunho salvo (F78)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.createDispatch.mockResolvedValue({ id: 'd9', recipientCount: 1 });
    h.summary.mockResolvedValue(SUMMARY);
    h.validate.mockResolvedValue({
      ok: true, dispatchId: 'd9', sampleRecipientId: 'r1', errors: [], warnings: [],
      summary: { substituicao_aprovada: 1, exclusao: 0, unknown_placeholder: 0, same_audio_placeholder: 0, missing_field: 0 },
    });
    h.preview.mockResolvedValue({
      dispatchId: 'd9', recipientId: 'r1',
      recipient: { id: 'r1', companyName: 'Empresa A', destinoE164: '+5511999999999' },
      timezone: 'America/Sao_Paulo', text: 'Olá Empresa A!',
      blocks: [{ block_id: 'b1', block_order: 1, block_type: 'text', personalization_mode: null, content_version: 1, text: 'Olá Empresa A!', asset: null }],
    });
    h.updateDraft.mockResolvedValue(undefined);
    h.upsertBlock.mockResolvedValue('b2');
  });

  it('editar o texto do rascunho salvo grava sozinho e o rodapé mostra "salvo"', async () => {
    render(<MultiplixView />);
    await salvarRascunhoInicial();
    // Salvar o rascunho não é autosave: nada foi atualizado ainda.
    expect(h.updateDraft).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá de novo {{empresa}}!' } });
    await waitFor(
      () => expect(h.updateDraft).toHaveBeenCalledWith('d9', expect.objectContaining({ messageTemplate: 'Olá de novo {{empresa}}!' })),
      { timeout: 3000 },
    );
    // O texto vai para o BLOCO (fonte do envio): rascunho recém-criado não tem bloco.
    expect(h.upsertBlock).toHaveBeenCalledWith({ dispatchId: 'd9', text: 'Olá de novo {{empresa}}!', blockId: null });
    // Nunca um segundo disparo.
    expect(h.createDispatch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId('multiplix-autosave')).toHaveTextContent(/salvo automaticamente/i));
    await waitFor(() => expect(screen.getByTestId('multiplix-autosave')).toHaveTextContent(/rascunho salvo/i));
    expect(screen.getByTestId('multiplix-autosave')).not.toHaveTextContent(/salvando/i);
  });

  it('renomear o disparo também grava, mas não força recálculo de prévia e revisão', async () => {
    render(<MultiplixView />);
    await salvarRascunhoInicial();
    const leiturasAntes = h.summary.mock.calls.length + h.validate.mock.calls.length + h.preview.mock.calls.length;

    fireEvent.change(screen.getByLabelText('Nome do disparo'), { target: { value: 'Convite feira 2027' } });
    await waitFor(
      () => expect(h.updateDraft).toHaveBeenCalledWith('d9', expect.objectContaining({ name: 'Convite feira 2027' })),
      { timeout: 3000 },
    );
    await esperaPausa();
    // Nome não muda o que a pessoa recebe: nada de nova rodada de prévia.
    expect(h.summary.mock.calls.length + h.validate.mock.calls.length + h.preview.mock.calls.length).toBe(leiturasAntes);
  });

  it('texto vazio não é autosalvo — apagaria o rascunho bom no servidor', async () => {
    render(<MultiplixView />);
    await salvarRascunhoInicial();

    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: '' } });
    await esperaPausa();
    expect(h.updateDraft).not.toHaveBeenCalled();
    expect(h.upsertBlock).not.toHaveBeenCalled();
  });

  it('falha no autosave avisa no rodapé e mantém o rascunho na tela', async () => {
    h.updateDraft.mockRejectedValue(new Error('rede caiu'));
    render(<MultiplixView />);
    await salvarRascunhoInicial();

    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá de novo {{empresa}}!' } });
    await waitFor(
      () => expect(screen.getByTestId('multiplix-autosave')).toHaveTextContent(/não foi possível salvar automaticamente/i),
      { timeout: 3000 },
    );
    // O caminho manual continua disponível e nada foi desmontado.
    expect(screen.getByRole('button', { name: /atualizar rascunho/i })).toBeInTheDocument();
    expect(screen.queryByTestId('monitor')).not.toBeInTheDocument();
  });

  it('status do autosave é anunciado em região viva e o erro sai em cor de alerta', async () => {
    h.updateDraft.mockRejectedValue(new Error('rede caiu'));
    render(<MultiplixView />);
    await salvarRascunhoInicial();

    const status = screen.getByTestId('multiplix-autosave');
    expect(status).toHaveAttribute('role', 'status');
    expect(status).toHaveAttribute('aria-live', 'polite');

    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá de novo {{empresa}}!' } });
    await waitFor(
      () => expect(screen.getByTestId('multiplix-autosave')).toHaveTextContent(/não foi possível salvar automaticamente/i),
      { timeout: 3000 },
    );
    expect(screen.getByTestId('multiplix-autosave').className).toContain('text-destructive');
  });

  it('grava na hora quando a aba é escondida, sem esperar a pausa', async () => {
    render(<MultiplixView />);
    await salvarRascunhoInicial();

    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá antes de fechar {{empresa}}!' } });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(
      () => expect(h.updateDraft).toHaveBeenCalledWith('d9', expect.objectContaining({ messageTemplate: 'Olá antes de fechar {{empresa}}!' })),
      { timeout: 500 },
    );
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });
});
