/**
 * TL-040 / F73 — Painel 01 (Público) da tela Multiplix.
 *
 * Cada caso monta a TELA REAL (`MultiplixView`) e dirige os controles como o
 * operador: abre o Popover, marca o checkbox, digita no combobox, clica Buscar.
 * Só os hooks de dados (React Query) são dublados — nenhum caminho da tela é
 * dublado. Antes desta entrega:
 *
 *   • "Público" era um <Select> de valor único (papéis não são exclusivos);
 *   • "Ramo" era um <Select> sem busca sobre 566 valores;
 *   • trocar qualquer filtro apagava a seleção (`setSelected(new Set())`);
 *   • digitar no nome só valia depois de clicar Buscar, sem debounce.
 *
 * O `count` (RPC própria de contagem) é observado junto com o `search`: a
 * contagem tem de ser pedida com OS MESMOS filtros que a busca (F73: "3 trocas
 * de filtro, contagem intacta").
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { axe } from 'vitest-axe';

// cmdk rola o item ativo para a vista e o Radix mede os alvos com
// ResizeObserver — APIs ausentes no jsdom (o setup global só cobre
// IntersectionObserver). Mesmos polyfills dos testes de catálogo/tarefas.
if (typeof window.ResizeObserver === 'undefined') {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}
if (typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => {};
}

const estado = vi.hoisted(() => ({
  searchMutate: vi.fn(),
  countMutate: vi.fn(),
  ramos: [] as Array<{ ramo_atividade: string; total: number }>,
  ufs: [] as Array<{ uf: string; total: number }>,
  rows: [] as Array<Record<string, unknown>>,
  pressao: [] as Array<Record<string, unknown>>,
}));

// F60/F75: os blocos com dados proprios (conexao de envio e publicos salvos) tem
// teste proprio; aqui ficam de fora para nao exigir rede/QueryClient.
vi.mock('@/hooks/integrations/useMultiplixSendConnections', () => ({
  useMultiplixSendConnections: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/components/multiplix/MultiplixConnectionPicker', () => ({ MultiplixConnectionPicker: () => null }));
vi.mock('@/components/multiplix/MultiplixSavedAudiences', () => ({ MultiplixSavedAudiences: () => null }));

vi.mock('@/hooks/integrations/useMultiplixDispatches', () => ({
  useMultiplixDispatchesList: () => ({ data: [], refetch: vi.fn() }),
  useCreateMultiplixDispatch: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

// F74 (rebase contra dia/2026-10-09): a tabela do Painel 01 passou a ser
// renderizada por `@tanstack/react-virtual`, que depende de medições de
// layout que o jsdom não fornece (clientHeight fica 0 sem layout real) — sem
// este dublê nenhuma linha vai para o DOM e os testes de seleção (que clicam
// no checkbox de uma linha) não acham o elemento. Mesmo padrão já aceito em
// `MultiplixView.lista-virtualizada.test.tsx`/`VirtualizedRealtimeList.test.tsx`:
// o hook é substituído por um dublê que devolve TODAS as linhas da janela
// pedida (poucas linhas nestes testes, então não precisa de recorte).
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number; estimateSize: (i: number) => number }) => {
    const size = options.estimateSize(0);
    return {
      getTotalSize: () => options.count * size,
      getVirtualItems: () =>
        Array.from({ length: options.count }, (_, index) => ({
          index, size, start: index * size, end: (index + 1) * size, key: index, lane: 0,
        })),
      measure: () => {},
      measureElement: () => {},
    };
  },
}));

// EVO-2: o alerta de pressão vem do servidor; aqui só se controla a resposta.
vi.mock('@/hooks/integrations/useMultiplixPressao', async () => {
  const real = await vi.importActual<typeof import('@/hooks/integrations/useMultiplixPressao')>(
    '@/hooks/integrations/useMultiplixPressao',
  );
  return {
    ...real,
    useMultiplixPressao: () => ({ data: estado.pressao, isError: false }),
  };
});

vi.mock('@/hooks/integrations/useMultiplixAudience', () => ({
  useMultiplixRamos: () => ({ data: estado.ramos, isLoading: false }),
  useMultiplixUfs: () => ({ data: estado.ufs, isLoading: false }),
  useMultiplixSearch: () => ({
    mutate: (
      vars: Record<string, unknown>,
      opts?: { onSuccess?: (rows: Array<Record<string, unknown>>) => void },
    ) => {
      estado.searchMutate(vars, opts);
      opts?.onSuccess?.(estado.rows);
    },
    isPending: false,
    isError: false,
    error: null,
  }),
  useMultiplixCount: () => ({
    mutate: (vars: Record<string, unknown>) => { estado.countMutate(vars); },
    isPending: false,
    data: undefined,
  }),
  MultiplixOverLimitError: class MultiplixOverLimitError extends Error {},
}));


import MultiplixView from '@/components/multiplix/MultiplixView';
// O painel de vozes consulta a edge `multiplix-voices` (React Query): aqui ele
// nao e o objeto do teste e sem provider quebraria a arvore.
vi.mock('@/components/multiplix/MultiplixVoicesPanel', () => ({
  MultiplixVoicesPanel: () => null,
}));


/** Linha de audiência no formato que a edge devolve. */
function linha(companyId: string, companyName: string) {
  return {
    company_id: companyId,
    company_name: companyName,
    ramo_atividade: 'Comércio',
    uf: 'SP',
    is_customer: true,
    is_supplier: false,
    is_carrier: false,
    destino_e164: '+5511999999999',
    destino_origem: 'contato_pessoa',
    motivo_inclusao: 'papel',
  };
}

function pressaoDe(companyId: string, empresa: string, acionamentos: number) {
  return {
    company_id: companyId,
    empresa,
    acionamentos,
    ultimo_acionamento: '2026-12-01T10:00:00Z',
    origens: ['multiplix'],
    canal_marketing: 0,
    canal_operacional: acionamentos,
    em_conversa: false,
  };
}

/** Empresas na lista, com a primeira já selecionada, e abre o diálogo de início. */
function abrirConfirmacao() {
  fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Olá {{empresa}}' } });
  const checkbox = screen.getAllByRole('checkbox')[0];
  fireEvent.click(checkbox);
  fireEvent.click(screen.getByRole('button', { name: /salvar e iniciar agora/i }));
}

beforeEach(() => {
  estado.searchMutate.mockReset();
  estado.countMutate.mockReset();
  estado.ramos = [];
  estado.ufs = [];
  estado.rows = [linha('c1', 'ACME'), linha('c2', 'BETA')];
  estado.pressao = [];
});

describe('MultiplixView · EVO-2 (pressão de contato)', () => {
  it('avisa no diálogo de início quais empresas já foram acionadas', () => {
    estado.pressao = [pressaoDe('c1', 'ACME', 2), pressaoDe('c2', 'BETA', 0)];
    render(<MultiplixView />);
    fireEvent.click(screen.getByRole('button', { name: /buscar/i }));
    abrirConfirmacao();

    const aviso = screen.getByTestId('multiplix-pressao-aviso');
    expect(aviso).toHaveTextContent('1 empresa(s) já foram acionadas recentemente');
    expect(aviso).toHaveTextContent('ACME');
    expect(aviso).toHaveTextContent('2 vezes');
    // a empresa sem acionamento não aparece no alerta
    expect(aviso).not.toHaveTextContent('BETA');
  });

  it('sem acionamento recente, não inventa alerta', () => {
    estado.pressao = [pressaoDe('c1', 'ACME', 0)];
    render(<MultiplixView />);
    fireEvent.click(screen.getByRole('button', { name: /buscar/i }));
    abrirConfirmacao();

    expect(screen.queryByTestId('multiplix-pressao-aviso')).toBeNull();
  });
});
