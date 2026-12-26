/**
 * Aba "Acessos" — `public.login_attempts` + RPC `public.admin_unlock_login`.
 *
 * O defeito: as duas coisas existiam no banco oficial (17 linhas em `login_attempts` em
 * 06/12/2026; a RPC apaga o contador, exige admin e grava `login_unlock` em `audit_logs`) e
 * NENHUMA tela as usava — liberar um atendente travado dependia de SQL. Antes da correção
 * (vermelho): `AcessosTab` não existia.
 *
 * Mock só no limite (cliente Supabase): a tela e o hook reais rodam; o teste controla o
 * `rpc`. As linhas usam o formato EXATO que a RPC devolve: e-mail mascarado e sem IP.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const { mockRpc, mockFrom } = vi.hoisted(() => ({ mockRpc: vi.fn(), mockFrom: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: mockRpc, from: mockFrom },
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { AcessosTab } from '../AcessosTab';
import { TestQueryWrapper } from '@/test/mocks/queryClient';
import { toast } from 'sonner';

/** Linha de `admin_login_attempts` travada (locked_until no futuro). */
const BLOQUEADO = {
  id: '11111111-1111-4111-8111-111111111111',
  email_masked: 'a***@exemplo.com.br',
  attempt_count: 5,
  last_attempt_at: '2026-12-06T02:00:00.000Z',
  locked_until: '2099-01-01T00:00:00.000Z',
};

/** Linha com tentativas falhas, mas já fora do bloqueio. */
const LIVRE = {
  id: '22222222-2222-4222-8222-222222222222',
  email_masked: 's***@exemplo.com.br',
  attempt_count: 2,
  last_attempt_at: '2026-11-12T22:54:50.000Z',
  locked_until: null,
};

function renderTab(isAdmin = true) {
  return render(<AcessosTab isAdmin={isAdmin} />, { wrapper: TestQueryWrapper });
}

beforeEach(() => {
  vi.clearAllMocks();
  // RPC de leitura responde; desbloqueio responde vazio.
  mockRpc.mockImplementation((fn: string) =>
    fn === 'admin_login_attempts'
      ? Promise.resolve({ data: [BLOQUEADO, LIVRE], error: null })
      : Promise.resolve({ data: null, error: null }),
  );
  mockFrom.mockImplementation(() => {
    throw new Error('a tela nao pode ler login_attempts direto (E030)');
  });
});

describe('AcessosTab — tentativas de login e desbloqueio', () => {
  it('mostra quem está bloqueado agora, com e-mail, tentativas e origem', async () => {
    renderTab();

    await waitFor(() => expect(screen.getByText('a***@exemplo.com.br')).toBeTruthy());
    expect(screen.getByText('1 acesso(s) bloqueado(s) agora.')).toBeTruthy();
    expect(screen.getByText(/Bloqueado até/)).toBeTruthy();
    expect(screen.getByText('Livre')).toBeTruthy();
    // E030: o IP do dispositivo nao aparece na tela.
    expect(screen.queryByText('200.200.200.1')).toBeNull();
    expect(screen.getByText('5')).toBeTruthy();
  });

  it('desbloquear chama admin_unlock_login com o mascarado da linha, depois de confirmar', async () => {
    renderTab();

    await waitFor(() => expect(screen.getByText('a***@exemplo.com.br')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Desbloquear acesso de a***@exemplo.com.br'));

    // A confirmacao diz que o contador de tentativas vai ser apagado (a RPC faz DELETE).
    expect(screen.getByText(/contador de tentativas de a\*\*\*@exemplo\.com\.br ser. apagado/)).toBeTruthy();
    // Ate aqui so a LEITURA chamou o cliente; o desbloqueio ainda nao.
    expect(mockRpc).not.toHaveBeenCalledWith('admin_unlock_login', expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear' }));

    await waitFor(() =>
      expect(mockRpc).toHaveBeenCalledWith('admin_unlock_login', { p_email: 'a***@exemplo.com.br' }),
    );
    expect(toast.success).toHaveBeenCalled();
  });

  it('erro da RPC não vira sucesso silencioso', async () => {
    mockRpc.mockImplementation((fn: string) =>
      fn === 'admin_login_attempts'
        ? Promise.resolve({ data: [BLOQUEADO, LIVRE], error: null })
        : Promise.resolve({ data: null, error: { message: 'admin_required', code: '42501' } }),
    );
    renderTab();

    await waitFor(() => expect(screen.getByText('a***@exemplo.com.br')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Desbloquear acesso de a***@exemplo.com.br'));
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('supervisor (não admin) vê a lista e NÃO vê o botão — a RPC recusaria', async () => {
    renderTab(false);

    await waitFor(() => expect(screen.getByText('a***@exemplo.com.br')).toBeTruthy());
    expect(screen.queryByLabelText('Desbloquear acesso de a***@exemplo.com.br')).toBeNull();
  });

  it('erro de leitura fica na tela em vez de lista vazia', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'admin_or_supervisor_required', code: '42501' } });
    renderTab();

    await waitFor(() => expect(screen.getByTestId('acessos-erro')).toBeTruthy());
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('nenhuma tentativa registrada é estado próprio', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    renderTab();

    await waitFor(() => expect(screen.getByText('Nenhuma tentativa de login registrada.')).toBeTruthy());
    expect(screen.getByText('Nenhum acesso bloqueado agora.')).toBeTruthy();
  });
});
