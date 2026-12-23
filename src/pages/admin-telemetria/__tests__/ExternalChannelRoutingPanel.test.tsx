import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { montarRoteamento } from '@/hooks/admin/useExternalChannelRouting';

/**
 * `external_channel_routing` decide por qual conexão cada sistema externo envia e estava sem
 * tela (0 linhas em produção em 21/12/2026 — todo sistema caía no padrão do ambiente).
 * O que o teste protege: (1) rota nenhuma não vira "erro" nem some, vira o aviso de que vale
 * o padrão do ambiente; (2) recusa de RLS aparece como recusa; (3) desligar a rota manda
 * `enabled = false` para AQUELA linha, porque desligar devolve o projeto ao padrão.
 */

const estado = vi.hoisted(() => ({
  rotas: [] as unknown[],
  projetos: [] as unknown[],
  loading: false,
  isError: false,
  erro: null as string | null,
  salvarRota: vi.fn(),
  alternarRota: vi.fn(),
}));

vi.mock('@/hooks/admin/useExternalChannelRouting', async (importActual) => {
  const real = await importActual<typeof import('@/hooks/admin/useExternalChannelRouting')>();
  return {
    ...real,
    useExternalChannelRouting: () => ({
      ...estado,
      refetch: vi.fn(),
      isRefetching: false,
      salvando: false,
      alternando: false,
    }),
  };
});

vi.mock('@/hooks/connections/useConnectionOptions', () => ({
  useConnectionOptions: () => ({
    data: [{ id: 'c1', name: 'Promo Brindes WhatsApp', instance_id: 'PRINCIPAL' }],
    isError: false,
  }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { ExternalChannelRoutingPanel } = await import('../ExternalChannelRoutingPanel');

function painel() {
  return document.querySelector('[data-external-routing]');
}

beforeEach(() => {
  estado.rotas = [];
  estado.projetos = [];
  estado.loading = false;
  estado.isError = false;
  estado.erro = null;
  estado.salvarRota = vi.fn().mockResolvedValue(undefined);
  estado.alternarRota = vi.fn().mockResolvedValue(undefined);
});

describe('ExternalChannelRoutingPanel', () => {
  it('mostra o estado de carregamento', () => {
    estado.loading = true;
    render(<ExternalChannelRoutingPanel />);
    expect(painel()?.getAttribute('data-external-routing')).toBe('carregando');
  });

  it('mostra a recusa de leitura sem fingir que não há rota', () => {
    estado.isError = true;
    estado.erro = 'Acesso negado. Você não tem permissão para executar esta ação.';
    render(<ExternalChannelRoutingPanel />);
    expect(painel()?.getAttribute('data-external-routing')).toBe('falha');
    expect(screen.getByText(/Acesso negado/)).toBeInTheDocument();
  });

  it('sem rota, diz que vale a conexão padrão do ambiente', () => {
    render(<ExternalChannelRoutingPanel />);
    expect(painel()?.getAttribute('data-external-routing')).toBe('vazio');
    expect(screen.getByText(/Nenhuma rota cadastrada/)).toBeInTheDocument();
  });

  it('lista a rota com o nome da conexão e desliga a linha certa', async () => {
    estado.projetos = [{ slug: 'gifts', nome: 'Promo Gifts', ativo: true }];
    estado.rotas = [
      {
        id: 'r1',
        projeto: 'gifts',
        publico: 'collaborator',
        instancia: 'PRINCIPAL',
        ativo: true,
        atualizadoEm: '2026-12-21T01:00:00.000Z',
      },
    ];
    render(<ExternalChannelRoutingPanel />);

    expect(painel()?.getAttribute('data-external-routing')).toBe('dados');
    expect(screen.getByText('Promo Gifts')).toBeInTheDocument();
    expect(screen.getByText('Promo Brindes WhatsApp')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => {
      expect(estado.alternarRota).toHaveBeenCalledWith({ id: 'r1', ativo: false });
    });
  });

  it('marca a rota que aponta para conexão que não existe mais', () => {
    estado.projetos = [{ slug: 'gifts', nome: 'Promo Gifts', ativo: true }];
    estado.rotas = [
      { id: 'r1', projeto: 'gifts', publico: 'group', instancia: 'SUMIU', ativo: true, atualizadoEm: null },
    ];
    render(<ExternalChannelRoutingPanel />);
    expect(screen.getByText('conexão não cadastrada')).toBeInTheDocument();
  });
});

describe('montarRoteamento', () => {
  it('descarta linha sem público válido em vez de inventar rota', () => {
    const { rotas } = montarRoteamento(
      [
        { id: 'r1', project: 'gifts', audience: 'collaborator', instance_id: 'PRINCIPAL', enabled: true, updated_at: null },
        { id: 'r2', project: 'gifts', audience: 'ninguem', instance_id: 'PRINCIPAL', enabled: true, updated_at: null },
        { id: 'r3', project: 'gifts', audience: 'group', instance_id: null, enabled: true, updated_at: null },
      ],
      [],
    );
    expect(rotas.map((rota) => rota.id)).toEqual(['r1']);
  });

  it('usa o slug quando o projeto não tem nome', () => {
    const { projetos } = montarRoteamento([], [{ slug: 'supply', ativo: true }]);
    expect(projetos).toEqual([{ slug: 'supply', nome: 'supply', ativo: true }]);
  });

  it('trata enabled ausente como rota desligada', () => {
    const { rotas } = montarRoteamento(
      [{ id: 'r1', project: 'gifts', audience: 'group', instance_id: 'PRINCIPAL', updated_at: null }],
      [],
    );
    expect(rotas[0].ativo).toBe(false);
  });
});
