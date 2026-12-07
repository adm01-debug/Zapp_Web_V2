/**
 * L-39 — codigos de backup dentro da tela de seguranca (MFASettings).
 *
 * Antes o componente existia e nenhuma tela o importava: o usuario nao tinha
 * como gerar nem ver seus codigos. Aqui prova-se que a tela:
 *  - so oferece quando existe 2FA verificado ativo;
 *  - gera pelo servidor (RPC mfa_gerar_codigos_backup) e mostra os codigos;
 *  - mostra o saldo real (mfa_backup_restantes);
 *  - erro do servidor vira aviso, nunca codigos inventados no navegador.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MFASettings } from '@/components/mfa/MFASettings';

const h = vi.hoisted(() => ({
  isMFAEnabled: true,
  factors: [{ id: 'f-1', factor_type: 'totp' as const, status: 'verified' as const }],
  fetchFactors: vi.fn(),
  unenroll: vi.fn(),
  cancelEnroll: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/hooks/auth/useMFA', () => ({
  useMFA: () => ({
    loading: false,
    isMFAEnabled: h.isMFAEnabled,
    factors: h.factors,
    fetchFactors: h.fetchFactors,
    unenroll: h.unenroll,
    cancelEnroll: h.cancelEnroll,
  }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: h.rpc },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const FORMATO = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

function responderRpc() {
  h.rpc.mockImplementation((nome: string) => {
    if (nome === 'mfa_backup_restantes') return Promise.resolve({ data: 7, error: null });
    if (nome === 'mfa_gerar_codigos_backup') {
      return Promise.resolve({ data: [{ gerados: 10, restantes: 10 }], error: null });
    }
    return Promise.resolve({ data: null, error: null });
  });
}

describe('L-39 — códigos de backup na tela de segurança', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.isMFAEnabled = true;
    h.fetchFactors.mockResolvedValue(h.factors);
    responderRpc();
  });

  it('sem 2FA ativo não oferece códigos de backup', async () => {
    h.isMFAEnabled = false;
    h.factors = [];
    render(<MFASettings />);
    expect(screen.queryByTestId('mfa-backup-codes-tile')).toBeNull();
  });

  it('mostra o saldo real de códigos ativos', async () => {
    render(<MFASettings />);
    expect(await screen.findByText('7 códigos ativos')).toBeTruthy();
  });

  it('gerar chama o servidor e exibe os 10 códigos que ele confirmou', async () => {
    render(<MFASettings />);
    await screen.findByTestId('mfa-backup-codes-tile');

    fireEvent.click(screen.getByRole('button', { name: 'Trocar' }));

    await waitFor(() => expect(screen.getByTestId('mfa-backup-codes-grid')).toBeTruthy());
    expect(h.rpc).toHaveBeenCalledWith(
      'mfa_gerar_codigos_backup',
      expect.objectContaining({ p_codigos: expect.any(Array) }),
    );
    const enviados = h.rpc.mock.calls.find(([n]) => n === 'mfa_gerar_codigos_backup')?.[1]
      .p_codigos as string[];
    expect(enviados).toHaveLength(10);
    for (const codigo of enviados) expect(codigo).toMatch(FORMATO);

    const naTela = screen.getAllByText(FORMATO).map((e) => e.textContent);
    expect(naTela).toEqual(enviados);
  });

  it('erro do servidor aparece como aviso e não gera códigos locais', async () => {
    h.rpc.mockImplementation((nome: string) => {
      if (nome === 'mfa_backup_restantes') return Promise.resolve({ data: 0, error: null });
      return Promise.resolve({ data: null, error: { message: 'boom' } });
    });
    render(<MFASettings />);
    await screen.findByText(/Nenhum código ativo/);

    fireEvent.click(screen.getByRole('button', { name: 'Gerar' }));

    expect(
      await screen.findByText('Não foi possível gerar os códigos de backup agora. Tente novamente.'),
    ).toBeTruthy();
    expect(screen.queryByTestId('mfa-backup-codes-grid')).toBeNull();
  });
});
