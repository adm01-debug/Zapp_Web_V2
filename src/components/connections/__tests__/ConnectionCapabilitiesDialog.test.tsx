/**
 * F60 — editor admin das capacidades da conexão. Prova: (1) só grava as chaves
 * declaradas e preserva chave desconhecida do jsonb; (2) "Não declarado" REMOVE a
 * chave (nunca grava false por padrão); (3) 0 linhas no update (RLS) vira erro,
 * não "salvo".
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const h = vi.hoisted(() => ({
  current: {} as Record<string, unknown>,
  updates: [] as Array<Record<string, unknown>>,
  updateRows: [{ id: 'conn-1' }] as Array<{ id: string }>,
  toast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: () => Promise.resolve({ data: { capabilities: h.current }, error: null }) }),
      }),
      update: (patch: Record<string, unknown>) => {
        h.updates.push(patch);
        return { eq: () => ({ select: () => Promise.resolve({ data: h.updateRows, error: null }) }) };
      },
    }),
  },
}));

vi.mock('@/hooks/ui/use-toast', () => ({ toast: (...args: unknown[]) => h.toast(...args) }));

import { ConnectionCapabilitiesDialog } from '../ConnectionCapabilitiesDialog';
import { mergeCapabilities } from '@/hooks/connections/useConnectionCapabilities';

function renderDialog(onOpenChange = vi.fn()) {
  render(<ConnectionCapabilitiesDialog open onOpenChange={onOpenChange} connectionId="conn-1" connectionName="Comercial" />);
  return onOpenChange;
}

beforeEach(() => {
  h.current = {};
  h.updates = [];
  h.updateRows = [{ id: 'conn-1' }];
  h.toast.mockClear();
});

describe('mergeCapabilities', () => {
  it('não declarado remove a chave; preserva chave desconhecida', () => {
    expect(mergeCapabilities(
      { ptt: false, hourly_limit: 200, max_chars: 10 },
      { ptt: 'unset', image: 'yes', video: 'no', document: 'unset' },
      null,
    )).toEqual({ hourly_limit: 200, image: true, video: false });
  });
});

describe('ConnectionCapabilitiesDialog', () => {
  it('carrega o jsonb atual e grava só o que foi declarado, sem perder chave desconhecida', async () => {
    h.current = { document: true, hourly_limit: 200 };
    const onOpenChange = renderDialog();

    await waitFor(() => expect(screen.getByLabelText('Documento: suporta')).toHaveAttribute('data-state', 'on'));
    expect(screen.getByLabelText('Vídeo: não declarado')).toHaveAttribute('data-state', 'on');

    fireEvent.click(screen.getByLabelText('Vídeo: não suporta'));
    fireEvent.click(screen.getByLabelText('Documento: não declarado'));
    fireEvent.change(screen.getByLabelText('Máximo de caracteres por mensagem'), { target: { value: '4096' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(h.updates).toHaveLength(1));
    expect(h.updates[0]).toEqual({ capabilities: { hourly_limit: 200, video: false, max_chars: 4096 } });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it('padrão é "não declarado": salvar sem mexer não grava false em nada', async () => {
    renderDialog();
    await waitFor(() => expect(screen.getByLabelText('Imagem: não declarado')).toHaveAttribute('data-state', 'on'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(h.updates).toHaveLength(1));
    expect(h.updates[0]).toEqual({ capabilities: {} });
  });

  it('max_chars inválido bloqueia o salvar', async () => {
    renderDialog();
    await waitFor(() => expect(screen.getByLabelText('Máximo de caracteres por mensagem')).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Máximo de caracteres por mensagem'), { target: { value: '0' } });
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  it('0 linhas afetadas (RLS) vira erro e o diálogo não fecha', async () => {
    h.updateRows = [];
    const onOpenChange = renderDialog();
    await waitFor(() => expect(screen.getByLabelText('Imagem: suporta')).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Imagem: suporta'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })));
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
