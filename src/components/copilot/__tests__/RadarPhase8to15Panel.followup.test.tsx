import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// CV-087: o painel agora também lê o estado do contato (useContactCrmAttributes,
// via React Query) para a estimativa de frete. Sem contactId nestes testes, dublamos
// para não exigir um QueryClientProvider real.
vi.mock('@/hooks/crm/useContactCrmAttributes', () => ({
  useContactCrmAttributes: () => ({ data: null, isLoading: false, isError: false, error: null }),
}));

import { RadarPhase8to15Panel } from '../RadarPhase8to15Panel';

describe('CV-094/095/096 — follow-up e script de primeira resposta no RADAR fases 8-15', () => {
  it('primeira mensagem do cliente mostra o script de primeira resposta', () => {
    const onInsertText = vi.fn();
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Oi, quero um orçamento."
        draftText=""
        clientName="Ana"
        isFirstMessage
        onInsertText={onInsertText}
      />,
    );

    expect(screen.getByText('Primeira resposta sugerida')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Usar mensagem/i }));
    expect(onInsertText).toHaveBeenCalledWith(expect.stringContaining('Ana'));
  });

  it('cliente sem resposta há dias mostra sugestão de follow-up, não o script de primeira mensagem', () => {
    const onInsertText = vi.fn();
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Vou pensar e te retorno."
        draftText=""
        clientName="Bruno"
        daysSinceLastContact={3}
        messages={[{ content: 'Preciso de canetas para um evento.', sender: 'contact' }]}
        onInsertText={onInsertText}
      />,
    );

    expect(screen.queryByText('Primeira resposta sugerida')).not.toBeInTheDocument();
    const followUpButton = screen.getByRole('button', { name: /Usar follow-up/i });
    fireEvent.click(followUpButton);
    expect(onInsertText).toHaveBeenCalledWith(expect.stringContaining('Bruno'));
  });

  it('mensagem recém-chegada (0 dias) não dispara follow-up nem script de 1ª mensagem', () => {
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Ok, obrigado!"
        draftText=""
        daysSinceLastContact={0}
        onInsertText={() => {}}
      />,
    );

    expect(screen.queryByText('Primeira resposta sugerida')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Usar follow-up/i })).not.toBeInTheDocument();
  });
});
