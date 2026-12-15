import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

/**
 * A edge `recover-corrupted-audios` exige JWT de admin/supervisor e estava sem
 * nenhuma tela: `grep -rn "recover-corrupted-audios" src/` não achava nada, então
 * ninguém conseguia acionar o reparo (4.654 áudios recebidos no universo da
 * ferramenta em produção, 06/12/2026).
 *
 * O que estes testes prendem, no componente REAL: conferir não repara, reparar
 * não sai sem confirmação, a recusa 403 aparece como recusa, e o resultado
 * mostra recuperado/intacto/falha com o motivo de cada falha.
 */
const invoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => invoke(...args) } },
}));
vi.mock('@/lib/logger', () => ({ log: { warn: vi.fn(), error: vi.fn(), debug: vi.fn(), info: vi.fn() } }));

import { AudioRepairPanel } from '../AudioRepairPanel';

beforeEach(() => {
  invoke.mockReset();
});

describe('AudioRepairPanel', () => {
  it('abre sem ter feito nada e sem ter chamado o servidor', () => {
    render(<AudioRepairPanel />);

    expect(screen.getByText(/Nenhuma conferência feita ainda/)).toBeTruthy();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('"Conferir lote" chama com dry_run e diz que nada foi alterado', async () => {
    invoke.mockResolvedValue({
      data: { dry_run: true, batch_size: 20, offset: 0, instance: 'PRINCIPAL', sample_ids: ['A', 'B'] },
      error: null,
    });
    render(<AudioRepairPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Conferir lote/ }));

    await waitFor(() => expect(invoke).toHaveBeenCalledWith('recover-corrupted-audios', {
      body: { batch_size: 20, offset: 0, dry_run: true },
    }));
    expect(screen.getByRole('status').textContent).toContain('Nada foi alterado');
    expect(screen.getByRole('status').textContent).toContain('PRINCIPAL');
  });

  it('"Reparar lote" não sai sem confirmação', async () => {
    render(<AudioRepairPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Reparar lote/ }));

    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Confirmar reparo' })).toBeTruthy();
    expect(screen.getByText(/não tem desfazer/)).toBeTruthy();
  });

  it('cancelar a confirmação não chama o servidor', () => {
    render(<AudioRepairPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Reparar lote/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Reparar lote/ })).toBeTruthy();
  });

  it('confirmado, repara de verdade e mostra recuperado, intacto e falha com motivo', async () => {
    invoke.mockResolvedValue({
      data: {
        recovered: 2, skipped: 17, failed: 1,
        errors: ['ABC: no base64 from API'],
        batch_size: 20, offset: 0, next_offset: 20,
      },
      error: null,
    });
    render(<AudioRepairPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Reparar lote/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar reparo' }));

    await waitFor(() => expect(invoke).toHaveBeenCalledWith('recover-corrupted-audios', {
      body: { batch_size: 20, offset: 0, dry_run: false },
    }));
    await waitFor(() => expect(screen.getByText('Recuperados')).toBeTruthy());
    expect(screen.getByText('Já estavam bons')).toBeTruthy();
    expect(screen.getByText('ABC: no base64 from API')).toBeTruthy();
    expect(screen.getByRole('button', { name: /próximo lote \(a partir de 20\)/ })).toBeTruthy();
  });

  it('recusa 403 aparece como recusa, sem número nenhum na tela', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'forbidden', context: { status: 403 } } });
    render(<AudioRepairPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Conferir lote/ }));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('administrador ou supervisor'));
    expect(screen.queryByText('Recuperados')).toBeNull();
  });

  it('fim da fila é dito com o ponto onde parou', async () => {
    invoke.mockResolvedValue({ data: { done: true, message: 'No more audios to process', offset: 4660 }, error: null });
    render(<AudioRepairPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Conferir lote/ }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('4660'));
    expect(screen.getByRole('status').textContent).toContain('a fila terminou aqui');
  });

  it('o próximo lote avança o ponto de partida enviado ao servidor', async () => {
    invoke.mockResolvedValueOnce({
      data: { recovered: 0, skipped: 20, failed: 0, batch_size: 20, offset: 0, next_offset: 20 },
      error: null,
    });
    render(<AudioRepairPanel />);
    fireEvent.click(screen.getByRole('button', { name: /Reparar lote/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar reparo' }));
    await waitFor(() => screen.getByRole('button', { name: /próximo lote \(a partir de 20\)/ }));

    fireEvent.click(screen.getByRole('button', { name: /próximo lote \(a partir de 20\)/ }));
    invoke.mockResolvedValueOnce({ data: { dry_run: true, batch_size: 20, offset: 20 }, error: null });
    fireEvent.click(screen.getByRole('button', { name: /Conferir lote/ }));

    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith('recover-corrupted-audios', {
      body: { batch_size: 20, offset: 20, dry_run: true },
    }));
  });
});
