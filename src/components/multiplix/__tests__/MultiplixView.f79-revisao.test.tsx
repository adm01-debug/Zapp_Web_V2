/**
 * F79 — região 03 mostra DADO REAL depois de salvar o rascunho.
 *
 * Vermelho antes: a região 03 só trocava `{{empresa}}` no navegador e chamava
 * isso de prévia; `eligibility.summary`, `validate` e `preview` existiam na edge
 * sem nenhum consumidor. Aqui as três respostas são servidas por fixtures e a
 * tela tem de exibir quem recebe, o problema de revisão e o texto que sai de
 * verdade — não o texto local.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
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
    {
      company_id: 'c2', company_name: 'Empresa B', ramo_atividade: 'Indústria', uf: 'MG',
      destino_e164: null, destino_origem: 'sem_destino', motivo_inclusao: 'fornecedor',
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

// F79: as três leituras da edge. Servidas por fixture para a tela não precisar
// de rede nem de QueryClientProvider.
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
  total: 2, eligible: 1, noDestination: 1, suppressed: 0, outOfScope: 0, companyWithoutPerson: 0,
  queryPhrase: 'segmento: clientes de São Paulo',
  transient: { mediaPending: 0, connectionUnavailable: 0, requiresTemplate: 0 },
  rows: [
    {
      recipientId: 'r1', companyId: 'c1', companyName: 'Empresa A', destinoE164: '+5511999999999',
      bucket: 'eligible', classification: 'eligible', eligibilityReason: null, inclusionReason: 'cliente',
    },
    {
      recipientId: 'r2', companyId: 'c2', companyName: 'Empresa B', destinoE164: null,
      bucket: 'no_destination', classification: 'no_destination', eligibilityReason: 'sem_destino', inclusionReason: 'fornecedor',
    },
  ],
};

const VALIDATE_OK = {
  ok: true, dispatchId: 'd9', sampleRecipientId: 'r1', errors: [], warnings: [],
  summary: { substituicao_aprovada: 1, exclusao: 0, unknown_placeholder: 0, same_audio_placeholder: 0, missing_field: 0 },
};

async function selecionarEmpresaA() {
  fireEvent.change(screen.getByLabelText('Buscar por nome'), { target: { value: 'a' } });
  fireEvent.click(screen.getByRole('button', { name: /buscar/i }));
  fireEvent.click(await screen.findByLabelText('Selecionar Empresa A'));
}

describe('MultiplixView — região 03 com prévia/revisão/aptidão reais (F79)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.summary.mockResolvedValue(SUMMARY);
    h.validate.mockResolvedValue(VALIDATE_OK);
    h.preview.mockResolvedValue({
      dispatchId: 'd9', recipientId: 'r1',
      recipient: { id: 'r1', companyName: 'Empresa A', destinoE164: '+5511999999999' },
      timezone: 'America/Sao_Paulo', text: 'Olá Empresa A!',
      blocks: [{ block_id: 'b1', block_order: 1, block_type: 'text', personalization_mode: null, content_version: 1, text: 'Olá Empresa A!', asset: null }],
    });
  });

  it('sem rascunho salvo, a região 03 pede para salvar e usa a prévia local rotulada', async () => {
    render(<MultiplixView />);
    await selecionarEmpresaA();
    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá {{empresa}}!' } });

    expect(screen.getByTestId('multiplix-aptidao')).toHaveTextContent('Salve o rascunho para conferir quem recebe');
    expect(screen.getByTestId('multiplix-previa')).toHaveTextContent('Olá Empresa A!');
    expect(screen.getByTestId('multiplix-previa')).toHaveTextContent('Prévia local');
    // Nada foi consultado no servidor: o disparo ainda não existe.
    expect(h.summary).not.toHaveBeenCalled();
  });

  it('salvar o rascunho permanece na tela e passa a conferir o público real', async () => {
    h.createDispatch.mockResolvedValue({ id: 'd9', recipientCount: 1 });
    render(<MultiplixView />);
    await selecionarEmpresaA();
    fireEvent.change(screen.getByLabelText('Nome do disparo'), { target: { value: 'Convite feira' } });
    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá {{empresa}}!' } });

    fireEvent.click(screen.getByRole('button', { name: /^salvar rascunho$/i }));

    // Antes ia direto ao monitor: a conferência real nunca acontecia.
    await waitFor(() => expect(h.summary).toHaveBeenCalledWith('d9'));
    expect(screen.queryByTestId('monitor')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('multiplix-aptidao')).toHaveTextContent('1 de 2 recebem'));
    expect(screen.getByTestId('multiplix-aptidao')).toHaveTextContent('segmento: clientes de São Paulo');
    expect(screen.getByTestId('multiplix-aptidao')).toHaveTextContent('1 Sem destino');
    // O rodapé passa a tratar o disparo existente como rascunho em edição.
    expect(screen.getByRole('button', { name: /atualizar rascunho/i })).toBeInTheDocument();
  });

  it('a prévia usa o texto resolvido pelo servidor, não o texto local', async () => {
    h.createDispatch.mockResolvedValue({ id: 'd9', recipientCount: 1 });
    h.preview.mockResolvedValue({
      dispatchId: 'd9', recipientId: 'r1',
      recipient: { id: 'r1', companyName: 'Empresa A', destinoE164: '+5511999999999' },
      timezone: 'America/Sao_Paulo', text: 'Olá Empresa A, tudo bem?',
      blocks: [{ block_id: 'b1', block_order: 1, block_type: 'text', personalization_mode: null, content_version: 1, text: 'Olá Empresa A, tudo bem?', asset: null }],
    });
    render(<MultiplixView />);
    await selecionarEmpresaA();
    fireEvent.change(screen.getByLabelText('Nome do disparo'), { target: { value: 'Convite feira' } });
    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá {{empresa}}!' } });
    fireEvent.click(screen.getByRole('button', { name: /^salvar rascunho$/i }));

    await waitFor(() => expect(h.preview).toHaveBeenCalledWith('d9', 'r1'));
    await waitFor(() => expect(screen.getByTestId('multiplix-previa-bloco-text')).toHaveTextContent('Olá Empresa A, tudo bem?'));
    expect(screen.getByTestId('multiplix-previa')).not.toHaveTextContent('Prévia local');
  });

  it('revisão mostra o problema real e avisa quando a variável é omitida por falta de dado', async () => {
    h.createDispatch.mockResolvedValue({ id: 'd9', recipientCount: 1 });
    h.validate.mockResolvedValue({
      ok: true, dispatchId: 'd9', sampleRecipientId: 'r1',
      errors: [],
      warnings: [{
        code: 'multiplix_missing_field', blockId: 'b1', placeholder: '{{contato}}',
        message: 'A pessoa não tem nome cadastrado: o trecho que usa {{contato}} será omitido.',
      }],
      summary: { substituicao_aprovada: 0, exclusao: 1, unknown_placeholder: 0, same_audio_placeholder: 0, missing_field: 1 },
    });
    render(<MultiplixView />);
    await selecionarEmpresaA();
    fireEvent.change(screen.getByLabelText('Nome do disparo'), { target: { value: 'Convite feira' } });
    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá {{contato}}!' } });
    fireEvent.click(screen.getByRole('button', { name: /^salvar rascunho$/i }));

    await waitFor(() => expect(screen.getByTestId('multiplix-revisao')).toHaveTextContent('será omitido'));
    expect(screen.getByTestId('multiplix-revisao')).toHaveTextContent('nunca preenchido com valor inventado');
  });

  it('atualizar o rascunho salva no MESMO disparo e recalcula a revisão', async () => {
    h.createDispatch.mockResolvedValue({ id: 'd9', recipientCount: 1 });
    h.updateDraft.mockResolvedValue(undefined);
    h.upsertBlock.mockResolvedValue('b2');
    render(<MultiplixView />);
    await selecionarEmpresaA();
    fireEvent.change(screen.getByLabelText('Nome do disparo'), { target: { value: 'Convite feira' } });
    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá {{empresa}}!' } });
    fireEvent.click(screen.getByRole('button', { name: /^salvar rascunho$/i }));
    await waitFor(() => expect(h.summary).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá de novo {{empresa}}!' } });
    fireEvent.click(screen.getByRole('button', { name: /atualizar rascunho/i }));

    await waitFor(() => expect(h.updateDraft).toHaveBeenCalledWith('d9', expect.objectContaining({ messageTemplate: 'Olá de novo {{empresa}}!' })));
    // O texto vai para o BLOCO, que é a fonte do envio.
    expect(h.upsertBlock).toHaveBeenCalledWith({ dispatchId: 'd9', text: 'Olá de novo {{empresa}}!', blockId: null });
    // `createDispatch` não foi chamado de novo: nunca um segundo disparo.
    expect(h.createDispatch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(h.summary).toHaveBeenCalledTimes(2));
  });
});
