import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

/**
 * `automation_executions` só libera SELECT para admin/supervisor (policy
 * "Authenticated can view automation executions"). Para um agente a RLS devolve
 * ZERO LINHAS, não erro — um histórico aberto para ele diria "nunca executou"
 * sobre uma automação que executou. Por isso o botão só existe para quem a
 * policy atende, e o diálogo só é montado quando há automação escolhida (senão
 * a consulta rodaria em toda a tela, sem nada para mostrar).
 */

const papel = vi.hoisted(() => ({ isSupervisor: true }));
const consulta = vi.hoisted(() => ({ chamadaCom: [] as (string | null)[] }));

vi.mock('@/hooks/system/useUserRole', () => ({
  useUserRole: () => ({ isSupervisor: papel.isSupervisor, isAdmin: papel.isSupervisor, roles: [], loading: false }),
}));

vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

vi.mock('@/hooks/automations/useAutomationExecutions', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/hooks/automations/useAutomationExecutions')>();
  return {
    ...real,
    useAutomationExecutions: (id: string | null) => {
      consulta.chamadaCom.push(id);
      return { data: [], isLoading: false, error: null };
    },
  };
});

vi.mock('../useAutomations', () => ({
  useAutomations: () => ({
    automations: [
      {
        id: 'auto-1', name: 'Boas-vindas', description: null, is_active: true,
        trigger_type: 'keyword', trigger_config: {}, actions: [], created_by: 'u1',
        last_triggered_at: null, trigger_count: 0,
        created_at: '2026-10-01T00:00:00.000Z', updated_at: '2026-10-01T00:00:00.000Z',
      },
    ],
    isLoading: false,
    createMutation: { mutate: vi.fn(), mutateAsync: vi.fn() },
    updateMutation: { mutate: vi.fn(), mutateAsync: vi.fn() },
    deleteMutation: { mutate: vi.fn() },
  }),
}));

import { AutomationsManager } from '../AutomationsManager';

beforeEach(() => {
  vi.clearAllMocks();
  papel.isSupervisor = true;
  consulta.chamadaCom = [];
});

describe('AutomationsManager — histórico de execuções', () => {
  it('supervisor vê o botão de histórico da automação', () => {
    render(<AutomationsManager />);

    expect(screen.getByLabelText('Histórico de Boas-vindas')).toBeTruthy();
  });

  it('agente comum NÃO vê o botão (a RLS devolveria lista vazia, não erro)', () => {
    papel.isSupervisor = false;
    render(<AutomationsManager />);

    expect(screen.queryByLabelText('Histórico de Boas-vindas')).toBeNull();
  });

  it('o diálogo só consulta depois do clique, com o id da automação escolhida', () => {
    render(<AutomationsManager />);

    expect(consulta.chamadaCom).toEqual([]);

    fireEvent.click(screen.getByLabelText('Histórico de Boas-vindas'));

    expect(screen.getByText('Histórico de execuções')).toBeTruthy();
    expect(consulta.chamadaCom).toContain('auto-1');
  });

  it('o histórico aberto nomeia a automação', () => {
    render(<AutomationsManager />);
    fireEvent.click(screen.getByLabelText('Histórico de Boas-vindas'));

    expect(screen.getByText(/Últimas 50 execuções de "Boas-vindas"/)).toBeTruthy();
  });
});
