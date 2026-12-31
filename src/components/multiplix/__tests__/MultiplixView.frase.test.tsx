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


/**
 * EVO-1 — seleção por linguagem natural, com conferência.
 *
 * A especificação (§12) exige três coisas que estes casos travam na TELA real:
 *   1. a frase vira filtro ESTRUTURADO (o mesmo `roles`/`ramo`/`uf`/`search`);
 *   2. o que foi entendido fica VISÍVEL antes de qualquer consulta;
 *   3. interpretar NUNCA consulta nem dispara nada — só o botão Buscar faz isso.
 */
beforeEach(() => {
  estado.searchMutate.mockReset();
  estado.countMutate.mockReset();
  estado.ramos = [
    { ramo_atividade: 'Embalagens', total: 10 },
    { ramo_atividade: 'Brindes', total: 4 },
  ];
  estado.ufs = [
    { uf: 'SP', total: 30 },
    { uf: 'MG', total: 7 },
  ];
  estado.rows = [];
});

function descrever(frase: string) {
  const campo = screen.getByLabelText('Descrever o público em uma frase');
  fireEvent.change(campo, { target: { value: frase } });
  fireEvent.click(screen.getByRole('button', { name: 'Interpretar a frase em filtros' }));
}

// EVO-2: a pressão de contato consulta o servidor (React Query). Estes casos
// montam a view sem provider; a empresa não está acionada, então a lista vazia
// é a resposta — e o alerta não aparece.
vi.mock('@/hooks/integrations/useMultiplixPressao', () => ({
  useMultiplixPressao: () => ({ data: [], isError: false }),
  acionadasNaJanela: (rows: unknown[]) => rows,
  descreverPressao: () => '',
}));

describe('MultiplixView · EVO-1 (frase -> filtros, com conferência)', () => {
  it('interpretar não consulta nem dispara nada', () => {
    render(<MultiplixView />);
    descrever('fornecedores de embalagens de São Paulo');

    expect(estado.searchMutate).not.toHaveBeenCalled();
    expect(estado.countMutate).not.toHaveBeenCalled();
  });

  it('mostra o que entendeu e preenche os controles com os filtros', () => {
    render(<MultiplixView />);
    descrever('fornecedores de embalagens de São Paulo');

    const entendido = screen.getByTestId('multiplix-frase-entendido');
    expect(entendido).toHaveTextContent('Público: Fornecedor');
    expect(entendido).toHaveTextContent('Ramo: Embalagens');
    expect(entendido).toHaveTextContent('UF: SP');

    // os próprios controles refletem a interpretação — o operador vê e pode corrigir
    expect(screen.getByRole('button', { name: 'Público' })).toHaveTextContent('Fornecedor');
    expect(screen.getByRole('combobox', { name: 'Ramo' })).toHaveTextContent('Embalagens');
    expect(screen.getByLabelText('UF')).toHaveTextContent('SP');
  });

  it('depois de interpretar, o Buscar usa os filtros da frase', () => {
    render(<MultiplixView />);
    descrever('fornecedores de embalagens de São Paulo');
    fireEvent.click(screen.getByRole('button', { name: /buscar/i }));

    expect(estado.searchMutate).toHaveBeenCalledWith(
      expect.objectContaining({ roles: ['fornecedor'], ramo: 'Embalagens', uf: 'SP' }),
      expect.anything(),
    );
  });

  it('o que não virou filtro aparece como Busca — a frase não some', () => {
    render(<MultiplixView />);
    descrever('clientes de brindes em Campinas');

    const entendido = screen.getByTestId('multiplix-frase-entendido');
    expect(entendido).toHaveTextContent('Público: Cliente');
    expect(entendido).toHaveTextContent('Ramo: Brindes');
    expect(entendido).toHaveTextContent('Busca: campinas');
    expect(screen.getByLabelText('Buscar por nome')).toHaveValue('campinas');
  });

  it('limpar devolve o controle de filtro por filtro ao operador', () => {
    render(<MultiplixView />);
    descrever('clientes de brindes');
    fireEvent.click(screen.getByRole('button', { name: 'limpar' }));

    expect(screen.queryByTestId('multiplix-frase-entendido')).toBeNull();
    // limpar tira a frase interpretada, NÃO apaga os filtros já aplicados
    expect(screen.getByRole('button', { name: 'Público' })).toHaveTextContent('Cliente');
  });
});
