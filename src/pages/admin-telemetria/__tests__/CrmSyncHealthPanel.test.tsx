/**
 * A aba "Sincronização CRM" é a primeira tela a mostrar `get_crm_sync_health`. Esta prova
 * trava os três estados que importam: medindo, recusa (nunca "fila em dia") e a medida real
 * de produção — 474 esperando, 6 falhas, 1 em carta morta e o item mais antigo há ~70 dias.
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

const PRODUCAO = {
  pending: 474,
  processing: 0,
  failed: 6,
  deadLetter: 1,
  succeeded24h: 0,
  succeededWithoutLink: 0,
  oldestReadyAgeSeconds: 6101544,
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

  it('mostra a medida real e avisa que a fila exige atenção', () => {
    mocks.estado = { saude: PRODUCAO, loading: false, isError: false, erro: null, refetch: vi.fn(), isRefetching: false };
    render(<CrmSyncHealthPanel />);

    expect(screen.getByText('474')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    // 6.101.544s = 70d14h em formatSegundos.
    expect(screen.getByText(/Fila exige atenção/)).toHaveTextContent('70d14h');
    expect(screen.getByText('Esperando')).toBeInTheDocument();
    expect(screen.getByText('Carta morta')).toBeInTheDocument();
    expect(screen.getByText('Sem vínculo no CRM')).toBeInTheDocument();
  });

  it('fila limpa diz que está em dia e não inventa espera', () => {
    mocks.estado = {
      saude: { ...PRODUCAO, pending: 0, failed: 0, deadLetter: 0, oldestReadyAgeSeconds: 0, succeeded24h: 12 },
      loading: false,
      isError: false,
      erro: null,
      refetch: vi.fn(),
      isRefetching: false,
    };
    render(<CrmSyncHealthPanel />);

    expect(screen.getByText(/Fila em dia/)).toBeInTheDocument();
    expect(screen.getByText('Nenhum item pronto na fila')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });
});
