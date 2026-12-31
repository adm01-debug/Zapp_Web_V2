/**
 * F78 / TL-010 — a conta "N contatos × M blocos = N×M mensagens" fica SEMPRE
 * visível na região 02 (COMPOSIÇÃO) e o nome do disparo é opcional. Porta os
 * casos do TL-010 (que viviam no diálogo removido) para a tela, contra o
 * `MultiplixView` real.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// Dublê do virtualizador (mesmo de `tres-regioes`/`lista-virtualizada`).
// F60/F75: os blocos com dados proprios (conexao de envio e publicos salvos) tem
// teste proprio; aqui ficam de fora para nao exigir rede/QueryClient.
// EVO-2: a pressão de contato consulta o servidor (React Query). Estes casos
// montam a view sem provider; a empresa não está acionada, então a lista vazia
// é a resposta — e o alerta não aparece.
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
      company_id: 'c1',
      company_name: 'Empresa A',
      ramo_atividade: 'Comércio',
      uf: 'SP',
      destino_e164: '+5511999999999',
      destino_origem: 'contato_pessoa',
      motivo_inclusao: 'cliente',
    },
  ],
  searchMutate: vi.fn(),
  createDispatch: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('@/hooks/integrations/useMultiplixDispatches', () => ({
  useMultiplixDispatchesList: () => ({ data: [], refetch: h.refetch }),
  useCreateMultiplixDispatch: () => ({ mutateAsync: h.createDispatch, isPending: false }),
}));

vi.mock('@/hooks/integrations/useMultiplixAudience', () => ({
  useMultiplixRamos: () => ({ data: [], isLoading: false }),
  useMultiplixUfs: () => ({ data: [], isLoading: false }),
  useMultiplixSearch: () => ({
    mutate: (_vars: unknown, opts?: { onSuccess?: (rows: unknown) => void }) => {
      h.searchMutate(_vars);
      opts?.onSuccess?.(h.rows);
    },
    isPending: false,
    isError: false,
    error: null,
  }),
  useMultiplixCount: () => ({ mutate: vi.fn(), isPending: false, data: undefined }),
  MultiplixOverLimitError: class MultiplixOverLimitError extends Error {
    count = 0;
    limit: number | null = null;
  },
}));

vi.mock('@/components/multiplix/MultiplixMonitor', () => ({
  MultiplixMonitor: () => <div data-testid="monitor" />,
}));

import MultiplixView from '@/components/multiplix/MultiplixView';
// O painel de vozes consulta a edge `multiplix-voices` (React Query): aqui ele
// nao e o objeto do teste e sem provider quebraria a arvore.
vi.mock('@/components/multiplix/MultiplixVoicesPanel', () => ({
  MultiplixVoicesPanel: () => null,
}));


const MENSAGEM_PLACEHOLDER = 'Olá {{empresa}}, {{saudacao}}!';

async function selecionarEmpresaA() {
  fireEvent.change(screen.getByLabelText('Buscar por nome'), { target: { value: 'a' } });
  fireEvent.click(screen.getByRole('button', { name: /buscar/i }));
  fireEvent.click(await screen.findByLabelText('Selecionar Empresa A'));
}

function escreverMensagem(valor: string) {
  fireEvent.change(screen.getByPlaceholderText(MENSAGEM_PLACEHOLDER), { target: { value: valor } });
}

function contagem() {
  return screen.getByTestId('multiplix-contagem-mensagens');
}

beforeEach(() => {
  h.createDispatch.mockReset();
  h.searchMutate.mockReset();
  h.createDispatch.mockResolvedValue({ id: 'd1', recipientCount: 1 });
});

// EVO-2: o componente consulta a pressao de contato no servidor; aqui nao ha
// QueryClient nem RPC, entao o hook entra vazio (nenhuma empresa acionada).
vi.mock('@/hooks/integrations/useMultiplixPressao', () => ({
  useMultiplixPressao: () => ({ data: [], isError: false }),
  acionadasNaJanela: (rows: unknown[]) => rows,
  descreverPressao: () => '',
}));

describe('MultiplixView — conta N×M e título opcional na região 02 (F78/TL-010)', () => {
  it('mostra a conta sempre visível e acompanha seleção + composição', async () => {
    render(<MultiplixView />);

    // Sem seleção nem composição: 0 contatos × 0 blocos = 0 mensagens.
    expect(contagem()).toHaveTextContent('0 contatos × 0 blocos = 0 mensagens');

    await selecionarEmpresaA();
    expect(contagem()).toHaveTextContent('1 contato × 0 blocos = 0 mensagens');

    escreverMensagem('Convite feira 2026');
    expect(contagem()).toHaveTextContent('1 contato × 1 bloco = 1 mensagem');
  });

  it('envia SEM nomear: o disparo sai com o título sugerido (público + assunto)', async () => {
    render(<MultiplixView />);
    await selecionarEmpresaA();

    escreverMensagem('Convite feira 2026\nSegunda linha do corpo');
    fireEvent.click(screen.getByRole('button', { name: /^salvar rascunho$/i }));

    await waitFor(() => expect(h.createDispatch).toHaveBeenCalledTimes(1));
    expect(h.createDispatch.mock.calls[0][0]).toMatchObject({
      name: 'Multiplix · 1 contato · Convite feira 2026',
      messageTemplate: 'Convite feira 2026\nSegunda linha do corpo',
      companyIds: ['c1'],
      startNow: false,
    });
  });

  it('usa o título digitado quando existe (a sugestão é editável)', async () => {
    render(<MultiplixView />);
    await selecionarEmpresaA();

    fireEvent.change(screen.getByLabelText('Nome do disparo'), { target: { value: 'Feira 2027' } });
    escreverMensagem('Olá!');
    fireEvent.click(screen.getByRole('button', { name: /^salvar rascunho$/i }));

    await waitFor(() => expect(h.createDispatch).toHaveBeenCalledTimes(1));
    expect(h.createDispatch.mock.calls[0][0]).toMatchObject({
      name: 'Feira 2027',
      companyIds: ['c1'],
    });
  });

  it('mantém o envio bloqueado sem mensagem (o bloco de texto continua exigido)', async () => {
    render(<MultiplixView />);
    await selecionarEmpresaA();

    expect(screen.getByRole('button', { name: /^salvar rascunho$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^salvar e iniciar agora$/i })).toBeDisabled();
  });

  it('a confirmação de "iniciar agora" mostra o número de MENSAGENS, não o de empresas', async () => {
    // Antes dizia só "para N empresa(s)": com N empresas × M blocos o número
    // exibido era menor que o enviado, e quem confirmava aprovava às cegas.
    render(<MultiplixView />);
    await selecionarEmpresaA();
    escreverMensagem('Convite feira 2026');

    fireEvent.click(screen.getByRole('button', { name: /^salvar e iniciar agora$/i }));

    const dialogo = await screen.findByRole('alertdialog');
    expect(dialogo).toHaveTextContent('1 mensagem');
    expect(dialogo).toHaveTextContent('1 empresa');
  });
});
