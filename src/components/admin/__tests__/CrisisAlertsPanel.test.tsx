import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

/**
 * Painel "Alertas de crise" (`crisis_room_alerts`): loading, erro com "Tentar novamente",
 * vazio, lista (ativos + histórico) e reconhecimento. O hook de dados é controlado aqui; o
 * contrato de gravação tem teste próprio em `useCrisisRoomAlerts.test.tsx`.
 */

const { HOOK, SYNC, ROLE, toast } = vi.hoisted(() => ({
  HOOK: { atual: {} as Record<string, unknown> },
  SYNC: vi.fn(),
  ROLE: { isSupervisor: true },
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock('sonner', () => ({ toast }));
vi.mock('@/hooks/system/useUserRole', () => ({ useUserRole: () => ROLE }));
vi.mock('@/hooks/business/useCrisisRoomAlerts', () => ({
  useCrisisRoomAlerts: () => HOOK.atual,
  useCrisisAlertSync: (...args: unknown[]) => SYNC(...args),
}));

import { CrisisAlertsPanel } from '@/components/admin/CrisisAlertsPanel';

const linha = (over: Record<string, unknown> = {}) => ({
  id: 'a1',
  severity: 'critical',
  metric_name: 'sla_breached',
  metric_value: 12,
  threshold: 10,
  message: 'SLA estourados: 12 conversas (limite de crítico: 10)',
  is_active: true,
  acknowledged_by: null,
  acknowledged_at: null,
  created_at: new Date(Date.now() - 5 * 60_000).toISOString(),
  ...over,
});

const BASE = {
  active: [] as unknown[],
  history: [] as unknown[],
  names: {} as Record<string, string>,
  isLoading: false,
  isError: false,
  error: null,
  isReady: true,
  refetch: vi.fn(),
  acknowledge: vi.fn(async () => true),
  acknowledgingId: null as string | null,
};

beforeEach(() => {
  vi.clearAllMocks();
  ROLE.isSupervisor = true;
  HOOK.atual = { ...BASE, acknowledge: vi.fn(async () => true) };
});

describe('CrisisAlertsPanel', () => {
  it('carregando mostra esqueleto, nunca "vazio"', () => {
    HOOK.atual = { ...BASE, isLoading: true };
    render(<CrisisAlertsPanel />);
    expect(screen.queryByText('Nenhum alerta de crise registrado')).toBeNull();
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('erro mostra alerta e "Tentar novamente" refaz a leitura', () => {
    const refetch = vi.fn();
    HOOK.atual = { ...BASE, isError: true, refetch };
    render(<CrisisAlertsPanel />);
    expect(screen.getByRole('alert').textContent).toContain('Não foi possível carregar os alertas de crise');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('vazio mostra a mensagem de estado vazio', () => {
    render(<CrisisAlertsPanel />);
    expect(screen.getByText('Nenhum alerta de crise registrado')).toBeInTheDocument();
  });

  it('lista ativos com severidade, "há X" e histórico com quem reconheceu', () => {
    HOOK.atual = {
      ...BASE,
      active: [linha()],
      history: [
        linha({ id: 'h1', is_active: false, severity: 'warning', message: 'Carga por agente: 12', acknowledged_by: 'p1', acknowledged_at: new Date().toISOString() }),
        linha({ id: 'h2', is_active: false, message: 'Agentes ativos: 1' }),
      ],
      names: { p1: 'Ana Supervisora' },
    };
    render(<CrisisAlertsPanel />);
    expect(screen.getByText('SLA estourados: 12 conversas (limite de crítico: 10)')).toBeInTheDocument();
    expect(screen.getByText('Crítico')).toBeInTheDocument();
    expect(screen.getAllByText(/há 5 minutos/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Reconhecido por Ana Supervisora/)).toBeInTheDocument();
    expect(screen.getByText(/Normalizou/)).toBeInTheDocument();
  });

  it('"Reconhecer" chama acknowledge com o id e avisa o sucesso', async () => {
    const acknowledge = vi.fn(async () => true);
    HOOK.atual = { ...BASE, active: [linha()], acknowledge };
    render(<CrisisAlertsPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Reconhecer' }));
    expect(acknowledge).toHaveBeenCalledWith('a1');
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Alerta reconhecido'));
  });

  it('falha ao reconhecer mostra o erro', async () => {
    const acknowledge = vi.fn(async () => {
      throw new Error('Perfil do usuário não encontrado.');
    });
    HOOK.atual = { ...BASE, active: [linha()], acknowledge };
    render(<CrisisAlertsPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'Reconhecer' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Perfil do usuário não encontrado.'));
  });

  it('quem não é supervisor não vê o botão e o registro fica desligado', () => {
    ROLE.isSupervisor = false;
    HOOK.atual = { ...BASE, active: [linha()] };
    render(<CrisisAlertsPanel signals={[]} />);
    expect(screen.queryByRole('button', { name: 'Reconhecer' })).toBeNull();
    expect(SYNC).toHaveBeenCalledWith([], expect.anything(), { enabled: false, history: expect.anything() });
  });

  it('supervisor com a leitura pronta liga o registro com os sinais recebidos', () => {
    render(<CrisisAlertsPanel signals={[]} />);
    expect(SYNC).toHaveBeenCalledWith([], [], { enabled: true, history: [] });
  });
});
