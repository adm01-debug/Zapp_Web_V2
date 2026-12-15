import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Card do histórico de metas: o que a tela entrega em cada estado.
 *
 * A lista mostra a versão vigente, os alvos de cada versão, o período e quem
 * mudou. Quando a RLS de `profiles` esconde o autor, a tela diz que não foi
 * identificado — não inventa nome nem omite a linha.
 */
const h = vi.hoisted(() => ({
  state: { data: undefined as unknown, isLoading: false, error: null as unknown },
  chamadas: [] as Array<{ profileId: string | undefined; enabled: boolean | undefined }>,
}));

vi.mock('@/hooks/analytics/useGoalsHistory', () => ({
  useGoalsHistory: (profileId: string | undefined, enabled?: boolean) => {
    h.chamadas.push({ profileId, enabled });
    return h.state;
  },
}));

import { GoalsHistoryCard } from '../GoalsHistoryCard';

const VIGENTE = {
  id: 'h-1',
  goal_type: 'messages_sent',
  daily_target: 60,
  weekly_target: 300,
  monthly_target: 1200,
  is_active: true,
  valid_from: '2026-12-01T13:00:00.000Z',
  valid_to: null,
  author_name: 'Ana',
};

const ANTERIOR = {
  id: 'h-2',
  goal_type: 'resolution_rate',
  daily_target: 80,
  weekly_target: 80,
  monthly_target: 85,
  is_active: false,
  valid_from: '2026-11-01T13:00:00.000Z',
  valid_to: '2026-12-01T13:00:00.000Z',
  author_name: null,
};

describe('GoalsHistoryCard', () => {
  beforeEach(() => {
    h.state = { data: undefined, isLoading: false, error: null };
    h.chamadas = [];
  });

  it('lista cada versão com alvos, vigência e autor', () => {
    h.state = { data: [VIGENTE, ANTERIOR], isLoading: false, error: null };
    render(<GoalsHistoryCard profileId="p-1" />);

    expect(screen.getByText('Mensagens Enviadas')).toBeInTheDocument();
    expect(screen.getByText('vigente')).toBeInTheDocument();
    expect(screen.getByText('Diária 60 · Semanal 300 · Mensal 1200')).toBeInTheDocument();
    expect(screen.getByText(/por Ana/)).toBeInTheDocument();

    expect(screen.getByText('Taxa de Resolução')).toBeInTheDocument();
    expect(screen.getByText('desativada')).toBeInTheDocument();
    expect(screen.getByText(/autor não identificado/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Histórico de alterações das metas' })).toBeInTheDocument();
  });

  it('erro aparece como alerta, sem lista vazia disfarçada de "nada mudou"', () => {
    h.state = { data: undefined, isLoading: false, error: new Error('permission denied') };
    render(<GoalsHistoryCard profileId="p-1" />);

    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar o histórico das metas.');
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('histórico vazio explica que começa na primeira meta salva', () => {
    h.state = { data: [], isLoading: false, error: null };
    render(<GoalsHistoryCard profileId="p-1" />);

    expect(screen.getByText(/Nenhuma alteração registrada/)).toBeInTheDocument();
  });

  it('carregando não mostra lista nem erro', () => {
    h.state = { data: undefined, isLoading: true, error: null };
    render(<GoalsHistoryCard profileId="p-1" />);

    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('repassa perfil e o enabled do diálogo para o hook', () => {
    h.state = { data: [], isLoading: false, error: null };
    render(<GoalsHistoryCard profileId="p-9" enabled={false} />);

    expect(h.chamadas[0]).toEqual({ profileId: 'p-9', enabled: false });
  });

  it('tipo de meta desconhecido aparece como veio do banco, sem sumir da lista', () => {
    h.state = {
      data: [{ ...VIGENTE, goal_type: 'nova_meta_do_banco' }],
      isLoading: false,
      error: null,
    };
    render(<GoalsHistoryCard profileId="p-1" />);

    expect(screen.getByText('nova_meta_do_banco')).toBeInTheDocument();
  });
});
