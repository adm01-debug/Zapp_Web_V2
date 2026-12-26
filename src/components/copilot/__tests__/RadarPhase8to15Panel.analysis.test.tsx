import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

// CV-087: o painel agora também lê o estado do contato (useContactCrmAttributes,
// via React Query) para a estimativa de frete. Sem contactId nestes testes, dublamos
// para não exigir um QueryClientProvider real.
vi.mock('@/hooks/crm/useContactCrmAttributes', () => ({
  useContactCrmAttributes: () => ({ data: null, isLoading: false, isError: false, error: null }),
}));

import { RadarPhase8to15Panel } from '../RadarPhase8to15Panel';

describe('CV-102/117/121 — tom, viés e supervisor de insights no RADAR fases 8-15', () => {
  it('mensagem do cliente com sinais de raiva mostra o tom detectado', () => {
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Isso é um absurdo, que péssimo atendimento!"
        draftText=""
        onInsertText={() => {}}
      />,
    );

    expect(screen.getByText('Tom detectado: angry')).toBeInTheDocument();
  });

  it('rascunho com tática de pressão mostra o aviso de viés', () => {
    render(
      <RadarPhase8to15Panel
        lastClientMessage=""
        draftText="Última unidade, se não fechar agora perde a condição."
        onInsertText={() => {}}
      />,
    );

    expect(screen.getByText('Revise antes de enviar')).toBeInTheDocument();
  });

  it('2+ insights simultâneos (objeção + risco de perda) mostram o resumo do supervisor', () => {
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Já fechei com outro fornecedor, achei muito caro aqui."
        draftText=""
        onInsertText={() => {}}
      />,
    );

    expect(screen.getByText(/Prioridades agora/i)).toBeInTheDocument();
  });

  it('mensagem neutra sem rascunho não mostra tom nem viés', () => {
    render(
      <RadarPhase8to15Panel
        lastClientMessage="Qual o prazo de entrega?"
        draftText=""
        onInsertText={() => {}}
      />,
    );

    expect(screen.queryByText(/Tom detectado/)).not.toBeInTheDocument();
    expect(screen.queryByText('Revise antes de enviar')).not.toBeInTheDocument();
  });
});
