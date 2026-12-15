/**
 * PAR-077 — o diálogo "Editar fila" já gravava distribuição, sticky, limite por
 * atendente, transbordo e pausa, mas o card da fila não mostrava nenhum deles:
 * uma fila em "menos ocupado" parecia rodízio e uma fila pausada parecia no ar.
 *
 * Esta prova trava o que o card passa a exibir, incluindo o que ele NÃO mostra
 * quando a opção está desligada (default do banco = tudo desligado).
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueueCard } from '../QueueCard';
import type { QueueWithMembers } from '@/hooks/business/useQueues';

const FILA = {
  id: 'q1',
  name: 'Fila Comercial',
  color: '#3B82F6',
  is_active: true,
  max_wait_time_minutes: 30,
  priority: 1,
  description: null,
  created_at: '',
  updated_at: '',
  waiting_count: 0,
  members: [],
  distribution: 'least_busy',
  sticky_enabled: false,
  max_per_agent: null,
  overflow_queue_id: null,
  paused: false,
} as unknown as QueueWithMembers;

function renderCard(queue: QueueWithMembers, overflowQueueName?: string | null) {
  render(
    <MemoryRouter>
      <QueueCard
        queue={queue}
        alertCount={0}
        overflowQueueName={overflowQueueName ?? null}
        onAddMember={vi.fn()}
        onRemoveMember={vi.fn()}
        onSetGoals={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    </MemoryRouter>,
  );
}

describe('PAR-077 — card da fila mostra o roteamento configurado', () => {
  it('fila no padrão mostra "Menos ocupado" e nenhuma opção ligada', () => {
    renderCard(FILA);
    expect(screen.getByText('Menos ocupado (padrão)')).toBeInTheDocument();
    expect(screen.queryByText('Mantém o último atendente')).toBeNull();
    expect(screen.queryByText(/por atendente/)).toBeNull();
    expect(screen.queryByText(/Transborda para/)).toBeNull();
    expect(screen.queryByText('Pausada')).toBeNull();
  });

  it('rodízio com sticky, limite e transbordo aparecem com o nome da fila de destino', () => {
    renderCard(
      { ...FILA, distribution: 'round_robin', sticky_enabled: true, max_per_agent: 5, overflow_queue_id: 'q2' } as QueueWithMembers,
      'Fila Suporte',
    );
    expect(screen.getByText('Rodízio (round-robin)')).toBeInTheDocument();
    expect(screen.getByText('Mantém o último atendente')).toBeInTheDocument();
    expect(screen.getByText('Até 5 conversas por atendente')).toBeInTheDocument();
    expect(screen.getByText(/Transborda para Fila Suporte/)).toBeInTheDocument();
  });

  it('fila pausada avisa no cabeçalho e no rodapé, e "por habilidade" explica a regra', () => {
    renderCard({ ...FILA, distribution: 'skill', paused: true } as QueueWithMembers);
    expect(screen.getByText('Pausada')).toBeInTheDocument();
    expect(screen.getByText('Não recebe novas conversas')).toBeInTheDocument();
    expect(screen.getByText(/todas as habilidades exigidas pela fila/)).toBeInTheDocument();
  });
});
