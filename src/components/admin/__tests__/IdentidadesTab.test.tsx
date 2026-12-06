/**
 * Aba Identidades — `public.get_identity_matrix()`.
 *
 * O defeito: a RPC existia no banco oficial e NENHUMA tela a chamava. Antes da
 * correção (vermelho): `IdentidadesTab` não existia, e nada no app mostrava papel
 * real, permissões efetivas, banimento nem último acesso no mesmo lugar.
 *
 * Mock só no limite (cliente Supabase): a tela e o hook reais rodam. As linhas usam
 * a forma exata da TABLE que a função devolve.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockRpc } = vi.hoisted(() => ({ mockRpc: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mockRpc } }));

import { IdentidadesTab } from '../IdentidadesTab';
import { TestQueryWrapper } from '@/test/mocks/queryClient';

/** Forma exata da TABLE de `get_identity_matrix()`. */
const LINHAS = [
  {
    auth_user_id: '11111111-1111-4111-8111-111111111111',
    email: 'chefe@promobrindes.com.br',
    last_sign_in_at: '2026-12-03T15:48:00+00:00',
    is_banned: false,
    profile_id: 'aaaaaaa1-1111-4111-8111-111111111111',
    display_name: 'Chefe',
    is_active: true,
    profile_role_cached: 'admin',
    access_level: 'full',
    user_roles_list: 'admin',
    effective_permissions: 'multiplix.dispatch.create,talkx.campaign.send',
    created_at: '2026-05-18T19:48:11+00:00',
  },
  {
    auth_user_id: '22222222-2222-4222-8222-222222222222',
    email: 'semcargo@promobrindes.com.br',
    last_sign_in_at: null,
    is_banned: false,
    profile_id: 'aaaaaaa2-2222-4222-8222-222222222222',
    display_name: 'Sem Cargo',
    is_active: true,
    profile_role_cached: null,
    access_level: 'basic',
    user_roles_list: null,
    effective_permissions: null,
    created_at: '2026-11-01T10:00:00+00:00',
  },
  {
    auth_user_id: '33333333-3333-4333-8333-333333333333',
    email: 'divergente@promobrindes.com.br',
    last_sign_in_at: '2026-11-21T00:52:00+00:00',
    is_banned: true,
    profile_id: 'aaaaaaa3-3333-4333-8333-333333333333',
    display_name: 'Divergente',
    is_active: true,
    profile_role_cached: 'supervisor',
    access_level: 'basic',
    user_roles_list: 'agent',
    effective_permissions: 'inbox.read',
    created_at: '2026-10-01T10:00:00+00:00',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mockRpc.mockResolvedValue({ data: LINHAS, error: null });
});

describe('IdentidadesTab — quem tem acesso a quê', () => {
  it('chama get_identity_matrix e resume banidos, sem papel e nunca entraram', async () => {
    render(<IdentidadesTab />, { wrapper: TestQueryWrapper });

    await waitFor(() => expect(screen.getByText('Chefe')).toBeTruthy());

    expect(mockRpc).toHaveBeenCalledWith('get_identity_matrix');
    // 3 pessoas, 1 banida, 1 sem papel, 1 com papel divergente, 1 nunca entrou.
    expect(screen.getByTestId('resumo-total').textContent).toBe('3');
    expect(screen.getByTestId('resumo-banidos').textContent).toBe('1');
    expect(screen.getByTestId('resumo-sem-papel').textContent).toBe('1');
    expect(screen.getByTestId('resumo-papel-divergente').textContent).toBe('1');
    expect(screen.getByTestId('resumo-nunca-entraram').textContent).toBe('1');
  });

  it('mostra papel real, contagem de permissões, banimento e quem nunca entrou', async () => {
    render(<IdentidadesTab />, { wrapper: TestQueryWrapper });
    await waitFor(() => expect(screen.getByText('Chefe')).toBeTruthy());

    expect(screen.getByText('Administrador')).toBeTruthy();
    expect(screen.getByText('Atendente')).toBeTruthy();
    expect(screen.getByText('Nunca entrou')).toBeTruthy();
    expect(screen.getByText('Banido no login')).toBeTruthy();
    // Permissões efetivas contadas a partir da lista da RPC (2 e 1); quem não tem papel, 0.
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy();
  });

  it('avisa quando o papel das telas antigas não é o que as policies aplicam', async () => {
    render(<IdentidadesTab />, { wrapper: TestQueryWrapper });
    await waitFor(() => expect(screen.getByText('Divergente')).toBeTruthy());

    expect(screen.getByText('Telas antigas mostram "Supervisor"')).toBeTruthy();
  });

  it('o filtro de pendências esconde quem está em ordem', async () => {
    render(<IdentidadesTab />, { wrapper: TestQueryWrapper });
    await waitFor(() => expect(screen.getByText('Chefe')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Só quem precisa de atenção' }));

    await waitFor(() => expect(screen.queryByText('Chefe')).toBeNull());
    expect(screen.getByText('Sem Cargo')).toBeTruthy();
    expect(screen.getByText('Divergente')).toBeTruthy();
  });

  it('a busca filtra por e-mail e mostra estado vazio em vez de tabela em branco', async () => {
    render(<IdentidadesTab />, { wrapper: TestQueryWrapper });
    await waitFor(() => expect(screen.getByText('Chefe')).toBeTruthy());

    fireEvent.change(screen.getByLabelText('Buscar identidades'), { target: { value: 'semcargo@' } });

    await waitFor(() => expect(screen.queryByText('Chefe')).toBeNull());
    expect(screen.getByText('Sem Cargo')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Buscar identidades'), { target: { value: 'ninguem' } });
    await waitFor(() =>
      expect(screen.getByText('Nenhuma pessoa encontrada com esse filtro.')).toBeTruthy(),
    );
  });

  it('acesso negado pela RPC não vaza a mensagem do banco', async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { message: 'Access denied: admin or supervisor role required', code: '42501' },
    });

    render(<IdentidadesTab />, { wrapper: TestQueryWrapper });

    await waitFor(() => expect(screen.getByTestId('identidades-erro')).toBeTruthy());
    expect(screen.queryByText(/admin or supervisor role required/)).toBeNull();
    expect(screen.getByText('Acesso negado. Você não tem permissão para executar esta ação.')).toBeTruthy();
  });

  it('ambiente sem ninguém mostra estado vazio próprio', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });

    render(<IdentidadesTab />, { wrapper: TestQueryWrapper });

    await waitFor(() =>
      expect(screen.getByText('Nenhuma pessoa com login neste ambiente.')).toBeTruthy(),
    );
  });
});
