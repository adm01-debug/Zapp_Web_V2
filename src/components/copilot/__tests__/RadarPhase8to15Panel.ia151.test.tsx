import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// Fronteira: só a chamada de rede da edge é dublada. Os hooks do painel e o
// card são os reais — o teste prova que o pedido do atendente chega à edge
// `ai-briefing-comercial` e que a resposta volta para a tela.
const edge = vi.hoisted(() => ({ invokeEdge: vi.fn() }));
// CV-087: o Radar lê o estado do contato (useContactCrmAttributes, React Query)
// para a estimativa de frete. Dublado para não exigir QueryClientProvider.
vi.mock('@/hooks/crm/useContactCrmAttributes', () => ({
  useContactCrmAttributes: () => ({ data: null, isLoading: false, isError: false, error: null }),
}));

vi.mock('@/lib/invokeEdge', () => ({ invokeEdge: edge.invokeEdge }));

import { RadarPhase8to15Panel } from '../RadarPhase8to15Panel';

describe('IA-151 integrado ao RADAR fases 8-15', () => {
  beforeEach(() => {
    edge.invokeEdge.mockReset();
  });

  it('sem mensagem do cliente o painel não aparece', () => {
    render(<RadarPhase8to15Panel lastClientMessage="" draftText="" onInsertText={() => {}} />);
    expect(screen.queryByTestId('ia151-briefing-comercial')).not.toBeInTheDocument();
  });

  it('com mensagem do cliente o card aparece e NÃO chama a IA sozinho', () => {
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Preciso de 200 canecas para o evento de fim de ano, orçamento de uns R$ 10 mil."
        draftText=""
        onInsertText={() => {}}
      />,
    );

    expect(screen.getByTestId('ia151-briefing-comercial')).toBeInTheDocument();
    expect(edge.invokeEdge).not.toHaveBeenCalled();
  });

  it('o clique chama a edge com a mensagem do cliente e o briefing aparece na tela', async () => {
    edge.invokeEdge.mockResolvedValue({
      data: {
        finalidade: 'evento de fim de ano',
        publico: 'colaboradores',
        quantidade: '200 unidades',
        orcamento: 'R$ 10.000,00',
      },
      error: null,
    });

    render(
      <RadarPhase8to15Panel
        lastClientMessage="Preciso de 200 canecas para o evento de fim de ano, orçamento de uns R$ 10 mil."
        draftText=""
        onInsertText={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Gerar briefing/i }));

    await waitFor(() => expect(edge.invokeEdge).toHaveBeenCalledTimes(1));
    const [nome, opcoes] = edge.invokeEdge.mock.calls[0];
    expect(nome).toBe('ai-briefing-comercial');
    expect(opcoes.body.messages).toEqual([
      { content: 'Preciso de 200 canecas para o evento de fim de ano, orçamento de uns R$ 10 mil.', sender: 'contact' },
    ]);

    expect(await screen.findByText('evento de fim de ano')).toBeInTheDocument();
    expect(screen.getByText('colaboradores')).toBeInTheDocument();
    expect(screen.getByText('200 unidades')).toBeInTheDocument();
    expect(screen.getByText('R$ 10.000,00')).toBeInTheDocument();
  });

  it('falha da edge vira alerta na tela, sem derrubar o painel', async () => {
    edge.invokeEdge.mockResolvedValue({ data: null, error: { message: 'limite diário de IA atingido' } });

    render(
      <RadarPhase8to15Panel
        lastClientMessage="Quero um briefing."
        draftText=""
        onInsertText={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Gerar briefing/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('limite diário de IA atingido');
    expect(screen.getByTestId('ia151-briefing-comercial')).toBeInTheDocument();
  });
});
