/**
 * A aba "Sincronização CRM" é a primeira tela a mostrar `get_crm_sync_health`. Esta prova
 * trava os estados que importam: medindo, recusa (nunca "fila em dia"), a medida real de
 * produção — 474 esperando, 6 falhas, 1 em carta morta e o item mais antigo há ~70 dias — e,
 * desde a migration 20261204170000, a CAUSA: a manchete tem de dizer que falta credencial no
 * cofre, não repetir que a fila está parada. Também trava o bloco "Motor do envio" e o fato
 * de nenhum valor de segredo chegar à tela (só sim/não).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  estado: {
    saude: null as unknown,
    loading: true,
    isError: false,
    erro: null as string | null,
    refetch: vi.fn(),
    isRefetching: false,
  },
}));

vi.mock('@/hooks/admin/useCrmSyncHealth', async () => {
  const real = await vi.importActual<typeof import('@/hooks/admin/useCrmSyncHealth')>(
    '@/hooks/admin/useCrmSyncHealth',
  );
  return {
    ...real,
    useCrmSyncHealth: () => mocks.estado,
  };
});

import { CrmSyncHealthPanel } from '../CrmSyncHealthPanel';

/** Motor com os dois segredos no cofre e a tarefa ativa. */
const MOTOR_OK = {
  canDrain: true,
  flagEnabled: true,
  hasUrlSecret: true,
  hasCronSecret: true,
  cronJobActive: true,
  cronLastRunAt: '2026-12-06T14:25:00.111534+00:00',
  cronLastStatus: 'succeeded',
};

/** Estado medido em produção em 06/12/2026: ligada, sem nenhum dos dois segredos. */
const PRODUCAO = {
  pending: 474,
  processing: 0,
  failed: 6,
  deadLetter: 1,
  succeeded24h: 0,
  succeededWithoutLink: 0,
  oldestReadyAgeSeconds: 6101544,
  neverAttempted: 474,
  motor: {
    canDrain: false,
    flagEnabled: true,
    hasUrlSecret: false,
    hasCronSecret: false,
    cronJobActive: true,
    cronLastRunAt: '2026-12-06T14:25:00.111534+00:00',
    cronLastStatus: 'succeeded',
  },
  generatedAt: '2026-12-06T07:55:55.854343+00:00',
};

beforeEach(() => {
  mocks.estado = { saude: null, loading: true, isError: false, erro: null, refetch: vi.fn(), isRefetching: false };
});

describe('CrmSyncHealthPanel', () => {
  it('enquanto mede, não afirma que a fila está em dia', () => {
    const { container } = render(<CrmSyncHealthPanel />);
    expect(container.querySelector('[data-crm-sync="carregando"]')).not.toBeNull();
    expect(screen.getByText(/Medindo a fila/)).toBeInTheDocument();
    expect(screen.queryByText(/Fila em dia/)).not.toBeInTheDocument();
  });

  it('recusa aparece como recusa, não como fila vazia', () => {
    mocks.estado = {
      saude: null,
      loading: false,
      isError: true,
      erro: 'Acesso negado. Você não tem permissão para executar esta ação.',
      refetch: vi.fn(),
      isRefetching: false,
    };
    const { container } = render(<CrmSyncHealthPanel />);
    expect(container.querySelector('[data-crm-sync="falha"]')).not.toBeNull();
    expect(screen.getByText(/Acesso negado/)).toBeInTheDocument();
    expect(screen.queryByText(/Fila em dia/)).not.toBeInTheDocument();
    expect(screen.queryByText('474')).not.toBeInTheDocument();
  });

  it('mostra a medida real e a manchete diz a CAUSA, não o sintoma', () => {
    mocks.estado = { saude: PRODUCAO, loading: false, isError: false, erro: null, refetch: vi.fn(), isRefetching: false };
    const { container } = render(<CrmSyncHealthPanel />);

    expect(screen.getAllByText('474').length).toBeGreaterThan(0);
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(container.querySelector('[data-crm-sync-gravidade="parado"]')).not.toBeNull();
    expect(screen.getByText(/falta o endereço do CRM e a senha do envio automático no cofre/)).toBeInTheDocument();
    expect(screen.getByText(/Cadastre os dois segredos no cofre do Supabase/)).toBeInTheDocument();
    expect(screen.getByText('Esperando')).toBeInTheDocument();
    expect(screen.getByText('Nunca tentados')).toBeInTheDocument();
    expect(screen.getByText('Carta morta')).toBeInTheDocument();
    expect(screen.getByText('Sem vínculo no CRM')).toBeInTheDocument();
    // Antes desta mudança a manchete era a espera; agora ela não pode roubar o lugar da causa.
    expect(screen.queryByText(/Fila exige atenção/)).not.toBeInTheDocument();
  });

  it('o bloco Motor do envio diz item por item o que falta, sem vazar valor de segredo', () => {
    mocks.estado = { saude: PRODUCAO, loading: false, isError: false, erro: null, refetch: vi.fn(), isRefetching: false };
    const { container } = render(<CrmSyncHealthPanel />);

    const motor = container.querySelector('[data-crm-sync-motor="bloqueado"]');
    expect(motor).not.toBeNull();
    expect(motor?.textContent).toContain('Integração ligada');
    expect(motor?.textContent).toContain('Endereço do CRM no cofre');
    expect(motor?.textContent).toContain('Senha do envio automático no cofre');
    expect(motor?.textContent).toContain('Tarefa automática ativa');
    expect(motor?.textContent).toContain('Última tentativa do envio automático');
    // Só sim/não: nada que pareça um valor de credencial.
    expect(motor?.textContent).not.toMatch(/https?:\/\//);
    expect(motor?.textContent).not.toContain('crm_sync_outbox_url');
    expect(motor?.textContent).not.toContain('crm_sync_outbox_cron_secret');
  });

  it('integração desligada aparece como estado, não como falha', () => {
    mocks.estado = {
      saude: {
        ...PRODUCAO,
        motor: { ...MOTOR_OK, canDrain: false, flagEnabled: false, hasUrlSecret: false, hasCronSecret: false },
      },
      loading: false,
      isError: false,
      erro: null,
      refetch: vi.fn(),
      isRefetching: false,
    };
    const { container } = render(<CrmSyncHealthPanel />);

    expect(container.querySelector('[data-crm-sync-gravidade="desligado"]')).not.toBeNull();
    expect(screen.getByText(/A integração com o CRM está desligada/)).toBeInTheDocument();
  });

  it('motor pronto e fila com item preso: volta a ser atenção, com a espera', () => {
    mocks.estado = {
      saude: { ...PRODUCAO, neverAttempted: 0, motor: MOTOR_OK },
      loading: false,
      isError: false,
      erro: null,
      refetch: vi.fn(),
      isRefetching: false,
    };
    const { container } = render(<CrmSyncHealthPanel />);

    expect(container.querySelector('[data-crm-sync-gravidade="atencao"]')).not.toBeNull();
    expect(screen.getByText(/há item preso na fila/)).toBeInTheDocument();
    // 6.101.544s = 70d14h em formatSegundos.
    expect(screen.getByText(/O item pronto mais antigo espera há/)).toHaveTextContent('70d14h');
  });

  it('fila limpa com motor pronto diz que está em dia e não inventa espera', () => {
    mocks.estado = {
      saude: {
        ...PRODUCAO,
        pending: 0,
        failed: 0,
        deadLetter: 0,
        neverAttempted: 0,
        oldestReadyAgeSeconds: 0,
        succeeded24h: 12,
        motor: MOTOR_OK,
      },
      loading: false,
      isError: false,
      erro: null,
      refetch: vi.fn(),
      isRefetching: false,
    };
    const { container } = render(<CrmSyncHealthPanel />);

    expect(container.querySelector('[data-crm-sync-gravidade="ok"]')).not.toBeNull();
    expect(screen.getByText(/Fila em dia/)).toBeInTheDocument();
    expect(screen.getByText('Nenhum item pronto na fila')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });
});
