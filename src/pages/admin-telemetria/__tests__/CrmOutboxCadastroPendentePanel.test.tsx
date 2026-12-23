/**
 * A view `v_crm_outbox_cadastro_pendente` existe desde a migration 20261218090000 com
 * `GRANT SELECT ... TO authenticated` — feita para humano olhar — e nenhuma tela a chamava.
 * Medido em produção em 20/12/2026: 588 interações retidas, invisíveis.
 *
 * Esta prova trava os quatro estados que importam na triagem: lendo, recusa de acesso (nunca
 * "nenhuma interação esperando"), vazio de verdade e a lista com espera longa em destaque.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  estado: {
    itens: [] as unknown[],
    loading: true,
    isError: false,
    erro: null as string | null,
    refetch: vi.fn(),
    isRefetching: false,
  },
}));

vi.mock('@/hooks/admin/useCrmOutboxCadastroPendente', async () => {
  const real = await vi.importActual<typeof import('@/hooks/admin/useCrmOutboxCadastroPendente')>(
    '@/hooks/admin/useCrmOutboxCadastroPendente',
  );
  return {
    ...real,
    useCrmOutboxCadastroPendente: () => mocks.estado,
  };
});

import { CrmOutboxCadastroPendentePanel } from '../CrmOutboxCadastroPendentePanel';
import {
  mapCrmCadastroPendenteLista,
  formatarTelefone,
} from '@/hooks/admin/useCrmOutboxCadastroPendente';

/** Duas linhas como o PostgREST devolve: espera longa primeiro (a view é ordenada por esperas). */
const LINHAS_CRUAS = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    status: 'failed',
    normalized_phone: '5511988776655',
    cadastro_waits: '6',
    attempt_count: '0',
    last_error_code: 'CRM_CONTACT_PENDING',
    available_at: '2026-12-27T10:00:00+00:00',
    created_at: '2026-10-11T09:00:00+00:00',
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    status: 'pending',
    normalized_phone: '551133224455',
    cadastro_waits: 1,
    attempt_count: 0,
    last_error_code: 'CRM_CONTACT_NOT_FOUND',
    available_at: '2026-12-20T14:00:00+00:00',
    created_at: '2026-12-19T08:00:00+00:00',
  },
];

function montar(estado: Partial<typeof mocks.estado>) {
  mocks.estado.itens = [];
  mocks.estado.loading = false;
  mocks.estado.isError = false;
  mocks.estado.erro = null;
  mocks.estado.isRefetching = false;
  Object.assign(mocks.estado, estado);
  return render(<CrmOutboxCadastroPendentePanel />);
}

describe('CrmOutboxCadastroPendentePanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mostra que está lendo antes de qualquer veredito', () => {
    const { container } = montar({ loading: true });
    expect(container.querySelector('[data-crm-cadastro-pendente="carregando"]')).not.toBeNull();
    expect(screen.getByText(/Lendo a fila de triagem/i)).toBeInTheDocument();
  });

  it('recusa de acesso aparece como recusa, nunca como fila vazia', () => {
    const { container } = montar({
      isError: true,
      erro: 'Acesso negado pelas regras de segurança do banco.',
    });
    expect(container.querySelector('[data-crm-cadastro-pendente="falha"]')).not.toBeNull();
    expect(screen.getByText('Acesso negado pelas regras de segurança do banco.')).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma interação esperando cadastro/i)).toBeNull();
  });

  it('fila vazia de verdade diz que todo telefone já tem contato no CRM', () => {
    const { container } = montar({ itens: [] });
    expect(container.querySelector('[data-crm-cadastro-pendente="vazio"]')).not.toBeNull();
    expect(screen.getByText(/Nenhuma interação esperando cadastro/i)).toBeInTheDocument();
  });

  it('lista os itens, conta as esperas longas e formata o telefone para busca no CRM', () => {
    const { container } = montar({ itens: mapCrmCadastroPendenteLista(LINHAS_CRUAS) });
    expect(container.querySelector('[data-crm-cadastro-pendente="dados"]')).not.toBeNull();

    // 2 itens no total, 1 em espera longa (cadastro_waits >= 4).
    expect(screen.getByText(/interação\(ões\) esperando cadastro/i).textContent).toContain('2');
    expect(screen.getByText(/já em espera longa/i)).toBeInTheDocument();

    expect(screen.getByText('+55 (11) 98877-6655')).toBeInTheDocument();
    expect(screen.getByText('+55 (11) 3322-4455')).toBeInTheDocument();

    expect(screen.getByText('em triagem')).toBeInTheDocument();
    expect(screen.getByText('vai tentar de novo')).toBeInTheDocument();

    const longas = container.querySelectorAll('[data-espera-longa="sim"]');
    expect(longas.length).toBe(1);
  });
});

describe('mapCrmCadastroPendenteLista', () => {
  it('aceita número como texto e descarta linha sem id', () => {
    const itens = mapCrmCadastroPendenteLista([...LINHAS_CRUAS, { status: 'failed' }]);
    expect(itens.length).toBe(2);
    expect(itens[0].esperas).toBe(6);
    expect(itens[1].esperas).toBe(1);
  });

  it('devolve lista vazia para o que não é lista', () => {
    expect(mapCrmCadastroPendenteLista(null)).toEqual([]);
    expect(mapCrmCadastroPendenteLista({ id: 'x' })).toEqual([]);
  });
});

describe('formatarTelefone', () => {
  it('não inventa dígito: o que não é E.164 brasileiro sai como veio', () => {
    expect(formatarTelefone('5511988776655')).toBe('+55 (11) 98877-6655');
    expect(formatarTelefone('551133224455')).toBe('+55 (11) 3322-4455');
    expect(formatarTelefone('447911123456')).toBe('447911123456');
    expect(formatarTelefone(null)).toBe('sem telefone');
  });
});
