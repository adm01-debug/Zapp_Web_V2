import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RadarLearningPanel } from '../RadarLearningPanel';

describe('RadarLearningPanel', () => {
  beforeEach(() => { vi.stubEnv('VITE_RADAR_MOCK', 'true'); });

  it.each(['', 'false'])('sem demonstração ligada (%j) não mostra número simulado', (valor) => {
    vi.stubEnv('VITE_RADAR_MOCK', valor);
    render(<RadarLearningPanel />);
    expect(screen.getByText(/ainda não estão disponíveis/i)).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('avisa que os dados são simulados na demonstração', () => {
    render(<RadarLearningPanel />);
    expect(screen.getByText(/dados abaixo são simulados/i)).toBeInTheDocument();
  });

  it('abre na aba Treino com o modo treino desligado', () => {
    render(<RadarLearningPanel />);
    expect(screen.getByRole('tab', { name: /treino/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/Ligue o modo treino/i)).toBeInTheDocument();
  });

  it('liga o modo treino e mostra a explicacao da sugestao', () => {
    render(<RadarLearningPanel />);
    fireEvent.click(screen.getByLabelText(/Ativar modo treino/i));
    expect(screen.getByText(/Esta sugestão foi gerada/i)).toBeInTheDocument();
    expect(screen.getByText(/Confiança \d+%/)).toBeInTheDocument();
  });

  it('lista as cinco personas na aba role-play', () => {
    render(<RadarLearningPanel />);
    fireEvent.click(screen.getByRole('tab', { name: /role-play/i }));
    expect(screen.getAllByRole('button', { name: /apertado|prazo|cetico|sem tempo|caca-preco/i })).toHaveLength(5);
    expect(screen.getByText('CEO sem tempo')).toBeInTheDocument();
    expect(screen.getByText('Compras cetico')).toBeInTheDocument();
  });

  it('abre a sessao de role-play ao escolher a persona', async () => {
    render(<RadarLearningPanel />);
    fireEvent.click(screen.getByRole('tab', { name: /role-play/i }));
    fireEvent.click(screen.getByText('CEO sem tempo'));
    await waitFor(() => expect(screen.getByLabelText(/Resposta do vendedor/i)).toBeInTheDocument());
  });

  it('mostra o funil com a conversão total e o gargalo', async () => {
    render(<RadarLearningPanel />);
    fireEvent.click(screen.getByRole('tab', { name: /funil/i }));
    await waitFor(() => expect(screen.getByText(/conversão total/i)).toBeInTheDocument());
    expect(screen.getByText('Proposta')).toBeInTheDocument();
  });

  it('mostra os gaps de melhoria e permite marcar como tratado', async () => {
    render(<RadarLearningPanel />);
    fireEvent.click(screen.getByRole('tab', { name: /melhoria/i }));
    await waitFor(() => expect(screen.getByText('Prazo de producao')).toBeInTheDocument());
    const botoes = screen.getAllByText('Marcar como tratado');
    fireEvent.click(botoes[0]);
    await waitFor(() =>
      expect(screen.queryByText('Prazo de producao')).not.toBeInTheDocument(),
    );
  });
});
