import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { RadarPhase8to15Panel } from '../RadarPhase8to15Panel';

// CV-087: o Radar lê o estado do contato (useContactCrmAttributes, React Query)
// para a estimativa de frete. Dublado para não exigir QueryClientProvider.
vi.mock('@/hooks/crm/useContactCrmAttributes', () => ({
  useContactCrmAttributes: () => ({ data: null, isLoading: false, isError: false, error: null }),
}));

describe('CV-084/116 — guarda de negociação e urgência honesta no RADAR fases 8-15', () => {
  it('2+ concessões do vendedor sem reciprocidade do cliente mostra a guarda de negociação', () => {
    const onInsertText = vi.fn();
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Vou pensar."
        draftText=""
        messages={[
          { content: 'Posso dar um desconto de 10%.', sender: 'agent' },
          { content: 'Incluo o frete grátis também.', sender: 'agent' },
          { content: 'Vou pensar.', sender: 'contact' },
        ]}
        onInsertText={onInsertText}
      />,
    );

    expect(screen.getByText('Concessões sem reciprocidade')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Usar script de reancoragem/i }));
    expect(onInsertText).toHaveBeenCalledWith(expect.stringContaining('confirmar'));
  });

  it('evento a 2 dias com prazo de produção maior mostra urgência honesta', () => {
    const onInsertText = vi.fn();
    const hoje = new Date();
    const evento = new Date(hoje.getTime() + 2 * 86_400_000);
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Preciso para sexta."
        draftText=""
        eventDate={evento}
        productType="caneca"
        onInsertText={onInsertText}
      />,
    );

    const botao = screen.getByRole('button', { name: /Usar chamada para ação/i });
    fireEvent.click(botao);
    expect(onInsertText).toHaveBeenCalledWith(expect.stringContaining('Confirme o pedido hoje'));
  });

  it('sem concessão do vendedor e sem urgência real, nenhum dos dois cards aparece', () => {
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Qual o prazo de entrega?"
        draftText=""
        messages={[{ content: 'Qual o prazo de entrega?', sender: 'contact' }]}
        onInsertText={() => {}}
      />,
    );

    expect(screen.queryByText('Concessões sem reciprocidade')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Usar chamada para ação/i })).not.toBeInTheDocument();
  });
});
