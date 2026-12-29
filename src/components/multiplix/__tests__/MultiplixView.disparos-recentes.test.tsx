/**
 * #398 — "Monitor Multiplix depende dos cinquenta disparos mais recentes e UI
 * so abre oito".
 *
 * A lista "Disparos recentes" da tela Multiplix busca ate 50 disparos na edge e
 * renderizava apenas os 8 primeiros (`slice(0, 8)`): os demais vinham do
 * servidor e ficavam sem nenhum caminho de clique. Este teste monta a tela REAL
 * (`MultiplixView`) com 12 disparos e prova que o 12o (fora dos 8 antigos) esta
 * na lista E abre o monitor com o id dele.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const { dispatches } = vi.hoisted(() => ({
  dispatches: Array.from({ length: 12 }, (_, i) => ({
    id: `d${i + 1}`,
    name: `Disparo ${i + 1}`,
    message_template: 'oi',
    status: 'completed',
    total_recipients: 10,
    sent_count: 10,
    failed_count: 0,
    delivered_count: 0,
    outcome_unknown_count: 0,
    started_at: null,
    paused_at: null,
    pause_reason: null,
    completed_at: null,
    created_at: `2026-10-01T10:00:${String(i).padStart(2, '0')}Z`,
  })),
}));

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

vi.mock('@/hooks/integrations/useMultiplixDispatches', () => ({
  // Contrato atual: a lista entrega `{ rows, total }` (o total do servidor é o
  // que rotula o caso parcial). Aqui o total acompanha as linhas, então a lista
  // NÃO está parcial e não há página seguinte a pedir.
  useMultiplixDispatchesList: () => ({ data: { rows: dispatches, total: dispatches.length }, refetch: vi.fn() }),
  fetchMultiplixDispatchesPage: vi.fn(),
  useCreateMultiplixDispatch: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/integrations/useMultiplixAudience', () => ({
  useMultiplixRamos: () => ({ data: [], isLoading: false }),
  useMultiplixUfs: () => ({ data: [], isLoading: false }),
  useMultiplixSearch: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
  useMultiplixCount: () => ({ mutate: vi.fn(), isPending: false, data: undefined }),
  MultiplixOverLimitError: class MultiplixOverLimitError extends Error {},
}));

// O alvo do teste e a lista de recentes -> qual id a tela manda para o monitor.
vi.mock('@/components/multiplix/MultiplixMonitor', () => ({
  MultiplixMonitor: ({ dispatchId }: { dispatchId: string }) => (
    <div data-testid="monitor">monitor:{dispatchId}</div>
  ),
}));

// TL-006/F72: o mock do `MultiplixComposerDialog` deixou de existir (a
// composição passou para a região 02 da própria tela).

import MultiplixView from '@/components/multiplix/MultiplixView';
// O painel de vozes consulta a edge `multiplix-voices` (React Query): aqui ele
// nao e o objeto do teste e sem provider quebraria a arvore.
vi.mock('@/components/multiplix/MultiplixVoicesPanel', () => ({
  MultiplixVoicesPanel: () => null,
}));


// EVO-2: o componente consulta a pressao de contato no servidor; aqui nao ha
// QueryClient nem RPC, entao o hook entra vazio (nenhuma empresa acionada).
vi.mock('@/hooks/integrations/useMultiplixPressao', () => ({
  useMultiplixPressao: () => ({ data: [], isError: false }),
  acionadasNaJanela: (rows: unknown[]) => rows,
  descreverPressao: () => '',
}));

describe('MultiplixView — lista "Disparos recentes" (#398)', () => {
  it('mostra TODOS os disparos recebidos da edge, nao so os oito primeiros', () => {
    render(<MultiplixView />);

    expect(screen.getByText('Disparos recentes')).toBeInTheDocument();
    for (const d of dispatches) {
      expect(screen.getByText(d.name)).toBeInTheDocument();
    }
  });

  it('abre o monitor do 12o disparo (fora dos oito) com o id dele', () => {
    render(<MultiplixView />);

    fireEvent.click(screen.getByText('Disparo 12'));

    expect(screen.getByTestId('monitor')).toHaveTextContent('monitor:d12');
  });
});
