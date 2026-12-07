import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

/**
 * A edge `cleanup-rate-limit-logs` apaga registros com a service role e estava sem
 * nenhuma tela (`grep -rn "cleanup-rate-limit-logs" src/` não achava nada): só um
 * cron externo com `x-cron-secret` conseguia rodar.
 *
 * O que estes testes prendem, no componente REAL: não apaga nada sem confirmação,
 * a recusa 403 aparece como recusa (e não como "0 apagados"), e o resultado mostra
 * os três números que a edge devolve.
 */
const invoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));
vi.mock('@/lib/logger', () => ({ log: { warn: vi.fn(), error: vi.fn(), debug: vi.fn(), info: vi.fn() } }));

import { SecurityCleanupPanel } from '../SecurityCleanupPanel';

beforeEach(() => {
  invoke.mockReset();
});

describe('SecurityCleanupPanel', () => {
  it('abre sem ter chamado o servidor e avisa o que nunca é apagado', () => {
    render(<SecurityCleanupPanel />);

    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByText(/Bloqueio permanente de IP e alerta ainda aberto não são tocados/)).toBeTruthy();
  });

  it('o botão não apaga: pede confirmação primeiro', () => {
    render(<SecurityCleanupPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Limpar registros antigos/ }));

    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByText(/não tem desfazer/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confirmar limpeza' })).toBeTruthy();
  });

  it('cancelar não chama o servidor', () => {
    render(<SecurityCleanupPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Limpar registros antigos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Limpar registros antigos/ })).toBeTruthy();
  });

  it('confirmado, chama a edge e mostra os três números devolvidos', async () => {
    invoke.mockResolvedValue({
      data: { success: true, deleted_logs: 1420, unblocked_ips: 3, deleted_alerts: 12, timestamp: '2026-12-07T02:00:00Z' },
      error: null,
    });
    render(<SecurityCleanupPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Limpar registros antigos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar limpeza' }));

    await waitFor(() => expect(invoke).toHaveBeenCalledWith('cleanup-rate-limit-logs', { body: {} }));
    await waitFor(() => expect(screen.getByText('1.420')).toBeTruthy());
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
  });

  it('nada antigo para apagar é dito em palavras, não só com zeros', async () => {
    invoke.mockResolvedValue({ data: { success: true, deleted_logs: 0, unblocked_ips: 0, deleted_alerts: 0 }, error: null });
    render(<SecurityCleanupPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Limpar registros antigos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar limpeza' }));

    await waitFor(() => expect(screen.getByText('Não havia nada antigo para apagar.')).toBeTruthy());
  });

  it('recusa 403 aparece como recusa, sem número nenhum', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'Forbidden', context: { status: 403 } } });
    render(<SecurityCleanupPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Limpar registros antigos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar limpeza' }));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('administrador ou supervisor'));
    expect(screen.queryByText('Tentativas de acesso apagadas')).toBeNull();
  });

  it('corpo sem success não é tratado como sucesso', async () => {
    invoke.mockResolvedValue({ data: { deleted_logs: 10 }, error: null });
    render(<SecurityCleanupPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Limpar registros antigos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar limpeza' }));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('fora do formato esperado'));
    expect(screen.queryByText('10')).toBeNull();
  });
});
