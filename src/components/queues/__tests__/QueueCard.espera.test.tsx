/**
 * O cartão de fila mostrava só `queues.max_wait_time_minutes` — o LIMITE configurado —
 * e nenhuma medição real de espera: a métrica `avg_wait_minutes` de
 * `rpc_queue_goal_metrics` vem de `queue_positions`, tabela vazia em produção, e a RPC
 * `inbox_wait_summary` (que mede sem depender dela) não era chamada por tela nenhuma.
 *
 * Esta prova trava os quatro estados da nova linha "Espera agora (medida)":
 * medindo, erro (nunca "ninguém em espera"), fila sem conversa aberta e medida real.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueueCard } from '../QueueCard';
import type { QueueWithMembers } from '@/hooks/business/useQueues';
import type { QueueWaitSummary } from '@/hooks/queues/useInboxWaitSummary';

const queue = {
  id: 'q1',
  name: 'Fila Geral',
  color: '#3B82F6',
  is_active: true,
  max_wait_time_minutes: 30,
  priority: 1,
  description: null,
  created_at: '',
  updated_at: '',
  waiting_count: 3,
  members: [],
} as unknown as QueueWithMembers;

function renderCard(props: { espera?: QueueWaitSummary; esperaCarregando?: boolean; esperaErro?: string | null }) {
  render(
    <MemoryRouter>
      <QueueCard
        queue={queue}
        alertCount={0}
        espera={props.espera}
        esperaCarregando={props.esperaCarregando}
        esperaErro={props.esperaErro ?? null}
        onAddMember={vi.fn()}
        onRemoveMember={vi.fn()}
        onSetGoals={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    </MemoryRouter>
  );
  return screen.getByTestId('queue-espera-q1');
}

describe('QueueCard — espera medida pelo servidor', () => {
  it('enquanto mede, não afirma nada sobre a fila', () => {
    const bloco = renderCard({ esperaCarregando: true });
    expect(bloco).toHaveTextContent('Medindo');
    expect(bloco).not.toHaveTextContent(/ningu[ée]m em espera/i);
  });

  it('erro de leitura aparece como erro, nunca como "ninguém em espera"', () => {
    const bloco = renderCard({ esperaErro: 'Acesso negado. Você não tem permissão para executar esta ação.' });
    expect(bloco).toHaveTextContent('Acesso negado');
    expect(bloco).not.toHaveTextContent(/ningu[ée]m em espera/i);
    expect(bloco).not.toHaveTextContent('Medindo');
  });

  it('fila sem conversa aberta diz isso, em vez de mostrar zero medido', () => {
    const bloco = renderCard({});
    expect(bloco).toHaveTextContent('Sem conversa aberta nesta fila');
  });

  it('com espera real mostra quantos e há quanto tempo a mais antiga', () => {
    const bloco = renderCard({
      espera: { queueId: 'q1', waitingCount: 2, maxWaitSeconds: 906487, avgOpenSeconds: 5400 },
    });
    // 906487s = 10d 11h (formatSegundos) — o valor real de produção em 06/12/2026.
    expect(bloco).toHaveTextContent('2 em espera');
    expect(bloco).toHaveTextContent('10d11h');
    expect(bloco).toHaveTextContent('Idade média das conversas abertas: 1h30');
  });

  it('medido com ninguém em espera não inventa tempo', () => {
    const bloco = renderCard({
      espera: { queueId: 'q1', waitingCount: 0, maxWaitSeconds: null, avgOpenSeconds: 120 },
    });
    expect(bloco).toHaveTextContent('Ninguém em espera agora');
    expect(bloco).toHaveTextContent('Idade média das conversas abertas: 2min');
  });

  it('o limite configurado da fila continua visível e separado da medição', () => {
    renderCard({ espera: { queueId: 'q1', waitingCount: 0, maxWaitSeconds: null, avgOpenSeconds: null } });
    expect(screen.getByText('Tempo máximo de espera')).toBeInTheDocument();
    expect(screen.getByText('30 min')).toBeInTheDocument();
  });
});
