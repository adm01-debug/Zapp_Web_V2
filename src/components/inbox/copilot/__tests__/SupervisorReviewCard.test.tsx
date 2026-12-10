/**
 * CV-124 / CV-125 — avaliação do supervisor na aba IA: o supervisor grava nota e marca
 * momentos; o vendedor só lê; sem nada para mostrar o vendedor não vê o card.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const estado = vi.hoisted(() => ({
  isSupervisor: true,
  nota: { registro: null as null | { score: number; scored_by: string; updated_at: string }, isLoading: false, isError: false, isSaving: false },
  momentos: { momentos: [] as Array<{ id: string; message_id: string; tag: string; notes: string | null; tagged_by: string; created_at: string }>, isLoading: false, isError: false, isSaving: false },
  salvarNota: vi.fn(),
  marcar: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('@/hooks/system/useUserRole', () => ({ useUserRole: () => ({ isSupervisor: estado.isSupervisor }) }));
vi.mock('@/hooks/copilot/useConversationScoreRecord', () => ({
  useConversationScoreRecord: () => ({ ...estado.nota, salvarNota: estado.salvarNota, refetch: estado.refetch }),
}));
vi.mock('@/hooks/copilot/useLearningMoments', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/hooks/copilot/useLearningMoments')>();
  return {
    ...original,
    useLearningMoments: () => ({ ...estado.momentos, marcar: estado.marcar, refetch: estado.refetch }),
  };
});

import { SupervisorReviewCard } from '../SupervisorReviewCard';
import type { Message } from '@/types/chat';

const mensagens = [
  { id: 'm1', content: 'Oi, preciso de 200 canecas', sender: 'contact', timestamp: new Date(), type: 'text' },
  { id: 'm2', content: 'Claro, qual a data do evento?', sender: 'agent', timestamp: new Date(), type: 'text' },
] as unknown as Message[];

afterEach(() => {
  cleanup();
  estado.isSupervisor = true;
  estado.nota = { registro: null, isLoading: false, isError: false, isSaving: false };
  estado.momentos = { momentos: [], isLoading: false, isError: false, isSaving: false };
  vi.clearAllMocks();
});

describe('SupervisorReviewCard', () => {
  it('vendedor sem nota e sem marcação não vê o card', () => {
    estado.isSupervisor = false;
    const { container } = render(<SupervisorReviewCard contactId="c1" messages={mensagens} />);
    expect(container.innerHTML).toBe('');
  });

  it('vendedor com nota vê a nota e a marcação, sem botão de salvar nem formulário', () => {
    estado.isSupervisor = false;
    estado.nota.registro = { score: 4, scored_by: 'sup', updated_at: '2026-12-01T10:00:00Z' };
    estado.momentos.momentos = [
      { id: 'x', message_id: 'm2', tag: 'exemplar', notes: 'Boa pergunta de qualificação', tagged_by: 'sup', created_at: '2026-12-01T11:00:00Z' },
    ];
    render(<SupervisorReviewCard contactId="c1" messages={mensagens} />);

    expect(screen.getByText('Exemplar')).toBeInTheDocument();
    expect(screen.getByText('Boa pergunta de qualificação')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Nota 4' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Salvar nota' })).toBeNull();
    expect(screen.queryByTestId('learning-moment-form')).toBeNull();
  });

  it('supervisor sem nota vê o estado vazio e salva a nota escolhida', () => {
    render(<SupervisorReviewCard contactId="c1" messages={mensagens} />);

    expect(screen.getByText('Ainda sem nota.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum momento marcado.')).toBeInTheDocument();
    const salvar = screen.getByRole('button', { name: 'Salvar nota' });
    expect(salvar).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: 'Nota 5' }));
    expect(salvar).toBeEnabled();
    fireEvent.click(salvar);
    expect(estado.salvarNota).toHaveBeenCalledWith(5);
  });

  it('supervisor não consegue marcar sem escolher mensagem e etiqueta', () => {
    render(<SupervisorReviewCard contactId="c1" messages={mensagens} />);
    expect(screen.getByRole('button', { name: 'Marcar momento' })).toBeDisabled();
  });

  it('mostra erro de leitura com opção de tentar de novo', () => {
    estado.nota.isError = true;
    render(<SupervisorReviewCard contactId="c1" messages={mensagens} />);
    expect(screen.getByTestId('supervisor-review-error')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(estado.refetch).toHaveBeenCalled();
  });
});
