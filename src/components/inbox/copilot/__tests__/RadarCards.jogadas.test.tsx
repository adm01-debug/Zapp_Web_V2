/**
 * CV-007/CV-042 — jogadas vencedoras no cartão "Próximo passo" do RADAR.
 * A biblioteca `winning-plays` existia sem nenhum consumidor de produção;
 * este teste prova a ligação: etapa da venda → jogadas → texto no campo.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NextStepCard } from '../RadarCards';
import type { BrindeLetter } from '@/data/copilot/brinde-questions';

const VAZIO: Record<BrindeLetter, string | null> = { B: null, R: null, I: null, N: null, D: null, E: null };
const CHEIO: Record<BrindeLetter, string | null> = {
  B: 'R$ 20/peça', R: 'Compras', I: 'SIPAT', N: '300', D: '20/03', E: 'Rua X, 10',
};

describe('NextStepCard — jogadas da etapa', () => {
  it('etapa de descoberta mostra as jogadas e o clique joga a abertura no campo', () => {
    const onUsePlay = vi.fn();
    render(
      <NextStepCard
        nextStep={null}
        collapsed={false}
        onToggle={() => {}}
        stage="qualificando"
        brindeState={VAZIO}
        onUsePlay={onUsePlay}
      />
    );

    expect(screen.getByTestId('radar-jogadas')).toBeInTheDocument();
    const jogada = screen.getByRole('button', { name: 'Usar jogada Descoberta de ocasião' });
    fireEvent.click(jogada);
    expect(onUsePlay).toHaveBeenCalledWith('Esses brindes são para qual ação? Assim acerto o produto.');
  });

  it('não sugere jogada de descoberta sobre letra B·R·I·N·D·E já capturada', () => {
    render(
      <NextStepCard
        nextStep={null}
        collapsed={false}
        onToggle={() => {}}
        stage="qualificando"
        brindeState={CHEIO}
        onUsePlay={() => {}}
      />
    );

    expect(screen.queryByRole('button', { name: 'Usar jogada Descoberta de ocasião' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Usar jogada Memória de compra anterior' })).toBeInTheDocument();
  });

  it('venda perdida não tem jogada — cartão volta ao estado de espera', () => {
    render(
      <NextStepCard
        nextStep={null}
        collapsed={false}
        onToggle={() => {}}
        stage="perdido"
        brindeState={VAZIO}
        onUsePlay={() => {}}
      />
    );

    expect(screen.queryByTestId('radar-jogadas')).not.toBeInTheDocument();
    expect(screen.getByText('Aguardando análise...')).toBeInTheDocument();
  });

  it('sem etapa conhecida não inventa jogada', () => {
    render(<NextStepCard nextStep={null} collapsed={false} onToggle={() => {}} stage={null} onUsePlay={() => {}} />);
    expect(screen.queryByTestId('radar-jogadas')).not.toBeInTheDocument();
  });

  it('com próximo passo analisado, o texto do passo continua visível junto das jogadas', () => {
    render(
      <NextStepCard
        nextStep="Enviar o mockup com o logo do cliente."
        collapsed={false}
        onToggle={() => {}}
        stage="fechando"
        brindeState={CHEIO}
        onUsePlay={() => {}}
      />
    );
    expect(screen.getByText('Enviar o mockup com o logo do cliente.')).toBeInTheDocument();
    expect(screen.getByTestId('radar-jogadas')).toBeInTheDocument();
  });
});
