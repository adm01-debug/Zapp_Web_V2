/**
 * L-39 — entrar com codigo de backup quando o autenticador se perdeu.
 *
 * A tela de verificacao do login precisa oferecer a saida de emergencia: sem
 * ela, quem perde o celular fica trancado. Prova-se aqui:
 *  - o botao abre o campo de codigo de backup;
 *  - codigo aceito pelo servidor chama onSuccess;
 *  - codigo recusado mostra a mensagem de recusa e limpa o campo (nao deixa o
 *    codigo queimado na tela para ser reenviado);
 *  - falha de rede nao e confundida com codigo invalido.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MFAVerify } from '@/components/mfa/MFAVerify';

const rpc = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/auth/useMFA', () => ({
  useMFA: () => ({
    verifyTOTP: vi.fn(),
    fetchFactors: vi.fn().mockResolvedValue([]),
    factors: [{ id: 'f-1', factor_type: 'totp', status: 'verified' }],
    loading: false,
  }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc },
}));

function abrirBackup() {
  render(<MFAVerify onSuccess={onSuccess} />);
  fireEvent.click(screen.getByTestId('mfa-usar-codigo-backup'));
  return screen.getByLabelText('Código de Backup') as HTMLInputElement;
}

const onSuccess = vi.fn();

describe('L-39 — verificação por código de backup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('o botão "perdi o celular" abre o campo de código de backup', () => {
    const input = abrirBackup();
    expect(input).toBeTruthy();
    expect(screen.queryByLabelText('Código de Verificação')).toBeNull();
  });

  it('código aceito entra na conta', async () => {
    rpc.mockResolvedValue({ data: [{ ok: true, restantes: 9 }], error: null });
    const input = abrirBackup();

    fireEvent.change(input, { target: { value: 'abcd-1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Usar código' }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(rpc).toHaveBeenCalledWith('mfa_consumir_codigo_backup', { p_codigo: 'ABCD-1234' });
  });

  it('código recusado avisa e limpa o campo', async () => {
    rpc.mockResolvedValue({ data: [{ ok: false, restantes: 3 }], error: null });
    const input = abrirBackup();

    fireEvent.change(input, { target: { value: 'ZZZZ-ZZZZ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Usar código' }));

    expect(
      await screen.findByText('Código de backup inválido ou já utilizado. Confira e tente outro.'),
    ).toBeTruthy();
    expect(input.value).toBe('');
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('falha de rede não vira "código inválido"', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'network' } });
    const input = abrirBackup();

    fireEvent.change(input, { target: { value: 'ABCD-1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Usar código' }));

    expect(
      await screen.findByText('Não foi possível validar o código de backup agora. Tente novamente.'),
    ).toBeTruthy();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
