/**
 * Aba "Acessos" — `public.login_attempts` + RPC `public.admin_unlock_login`.
 *
 * O defeito: as duas coisas existiam no banco oficial (17 linhas em `login_attempts` em
 * 06/12/2026; a RPC apaga o contador, exige admin e grava `login_unlock` em `audit_logs`) e
 * NENHUMA tela as usava — liberar um atendente travado dependia de SQL. Antes da correção
 * (vermelho): `AcessosTab` não existia.
 *
 * Mock só no limite (cliente Supabase): a tela e o hook reais rodam; o teste controla o
 * `from(...).select(...)` e o `rpc`. As linhas usam os nomes e tipos exatos das colunas.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockRpc, mockLimit } = vi.hoisted(() => ({ mockRpc: vi.fn(), mockLimit: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: mockRpc,
    from: () => ({
      select: () => ({
        order: () => ({ limit: mockLimit }),
      }),
    }),
  },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { AcessosTab } from '../AcessosTab';
import { TestQueryWrapper } from '@/test/mocks/queryClient';
import { toast } from 'sonner';

/** Linha de `public.login_attempts` travada (locked_until no futuro). */
const BLOQUEADO = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'atendente@exemplo.com.br',
  ip_address: '200.200.200.1',
  attempt_count: 5,
  last_attempt_at: '2026-12-06T02:00:00.000Z',
  locked_until: '2099-01-01T00:00:00.000Z',
};

/** Linha com tentativas falhas, mas já fora do bloqueio. */
const LIVRE = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'supervisor@exemplo.com.br',
  ip_address: null,
  attempt_count: 2,
  last_attempt_at: '2026-11-12T22:54:50.000Z',
  locked_until: null,
};

function renderTab(isAdmin = true) {
  return render(<AcessosTab isAdmin={isAdmin} />, { wrapper: TestQueryWrapper });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockLimit.mockResolvedValue({ data: [BLOQUEADO, LIVRE], error: null });
  mockRpc.mockResolvedValue({ data: null, error: null });
});

describe('AcessosTab — tentativas de login e desbloqueio', () => {
  it('mostra quem está bloqueado agora, com e-mail, tentativas e origem', async () => {
    renderTab();

    await waitFor(() => expect(screen.getByText('atendente@exemplo.com.br')).toBeTruthy());
    expect(screen.getByText('1 acesso(s) bloqueado(s) agora.')).toBeTruthy();
    expect(screen.getByText(/Bloqueado até/)).toBeTruthy();
    expect(screen.getByText('Livre')).toBeTruthy();
    expect(screen.getByText('200.200.200.1')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
  });

  it('desbloquear chama admin_unlock_login com o e-mail da linha, depois de confirmar', async () => {
    renderTab();

    await waitFor(() => expect(screen.getByText('atendente@exemplo.com.br')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Desbloquear acesso de atendente@exemplo.com.br'));

    // A confirmação diz que o contador de tentativas vai ser apagado (a RPC faz DELETE).
    expect(screen.getByText(/contador de tentativas de atendente@exemplo.com.br será apagado/)).toBeTruthy();
    expect(mockRpc).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear' }));

    await waitFor(() =>
      expect(mockRpc).toHaveBeenCalledWith('admin_unlock_login', { p_email: 'atendente@exemplo.com.br' }),
    );
    expect(toast.success).toHaveBeenCalled();
  });

  it('erro da RPC não vira sucesso silencioso', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'admin_required', code: '42501' } });
    renderTab();

    await waitFor(() => expect(screen.getByText('atendente@exemplo.com.br')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Desbloquear acesso de atendente@exemplo.com.br'));
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('supervisor (não admin) vê a lista e NÃO vê o botão — a RPC recusaria', async () => {
    renderTab(false);

    await waitFor(() => expect(screen.getByText('atendente@exemplo.com.br')).toBeTruthy());
    expect(screen.queryByLabelText('Desbloquear acesso de atendente@exemplo.com.br')).toBeNull();
  });

  it('erro de leitura fica na tela em vez de lista vazia', async () => {
    mockLimit.mockResolvedValue({ data: null, error: { message: 'permission denied for table login_attempts', code: '42501' } });
    renderTab();

    await waitFor(() => expect(screen.getByTestId('acessos-erro')).toBeTruthy());
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('nenhuma tentativa registrada é estado próprio', async () => {
    mockLimit.mockResolvedValue({ data: [], error: null });
    renderTab();

    await waitFor(() => expect(screen.getByText('Nenhuma tentativa de login registrada.')).toBeTruthy());
    expect(screen.getByText('Nenhum acesso bloqueado agora.')).toBeTruthy();
  });
});
