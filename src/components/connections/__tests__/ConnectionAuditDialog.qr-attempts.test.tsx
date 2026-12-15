/**
 * Aba "Tentativas de QR" do diálogo de auditoria (public.qr_attempts).
 *
 * O componente REAL é renderizado com o client Supabase falso e prova-se:
 *  - a aba só consulta quando é aberta (a trilha de auditoria segue sendo a padrão);
 *  - a consulta filtra por connection_id, pede só as colunas explícitas e
 *    pagina de 20 em 20;
 *  - lista o status em pt-BR, a mensagem de erro e a data, com o resumo
 *    "X de Y tentativas falharam";
 *  - vazio e erro são honestos (nada de lista vazia mentindo).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

type Call = Record<string, unknown>;

const h = vi.hoisted(() => ({
  qr: { rows: [] as Call[], count: 0, failed: 0, error: null as unknown },
  calls: [] as Call[],
}));

vi.mock('@/integrations/supabase/client', () => {
  const from = (table: string) => {
    const state: Call = { table };
    h.calls.push(state);
    const builder: Call = {};
    builder.select = (cols: string, opts?: unknown) => {
      state.select = cols;
      state.opts = opts;
      return builder;
    };
    builder.eq = (col: string, val: unknown) => {
      state.eq = [col, val];
      return builder;
    };
    builder.contains = () => builder;
    builder.order = (col: string, opts?: unknown) => {
      state.order = [col, opts];
      return builder;
    };
    builder.range = (from_: number, to: number) => {
      state.range = [from_, to];
      return Promise.resolve(
        table === 'qr_attempts'
          ? { data: h.qr.rows, count: h.qr.count, error: h.qr.error }
          : { data: [], count: 0, error: null },
      );
    };
    builder.in = (col: string, vals: unknown) => {
      state.in = [col, vals];
      return Promise.resolve({ data: [], count: h.qr.failed, error: h.qr.error });
    };
    return builder;
  };
  return { supabase: { from } };
});

import { ConnectionAuditDialog } from '../ConnectionAuditDialog';

const qrCalls = () => h.calls.filter((c) => c.table === 'qr_attempts');

function renderDialog(open = true) {
  return render(
    <ConnectionAuditDialog
      open={open}
      onOpenChange={() => {}}
      connectionName="Principal"
      instanceId="inst-1"
      connectionId="conn-1"
    />,
  );
}

function abrirAbaQr() {
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Tentativas de QR' }), { button: 0, ctrlKey: false });
}

beforeEach(() => {
  h.qr = { rows: [], count: 0, failed: 0, error: null };
  h.calls = [];
});

describe('ConnectionAuditDialog — aba Tentativas de QR', () => {
  it('não consulta qr_attempts enquanto a aba de auditoria está ativa', async () => {
    renderDialog();
    await screen.findByText(/Nenhum evento de auditoria registrado/);
    expect(qrCalls()).toHaveLength(0);
  });

  it('lista status em pt-BR, erro sanitizado e data; resumo de falhas; consulta pela conexão', async () => {
    h.qr = {
      rows: [
        { id: 'q1', status: 'error', error_message: 'O servidor WhatsApp não respondeu ao gerar o QR Code.', created_at: '2026-12-08T13:05:00Z' },
        { id: 'q2', status: 'connected', error_message: null, created_at: '2026-12-08T12:00:00Z' },
        { id: 'q3', status: 'expired', error_message: null, created_at: '2026-12-07T09:00:00Z' },
        { id: 'q4', status: 'pending', error_message: null, created_at: '2026-12-07T08:59:00Z' },
      ],
      count: 4,
      failed: 2,
      error: null,
    };

    renderDialog();
    abrirAbaQr();

    expect(await screen.findByText('Pareada')).toBeTruthy();
    expect(screen.getByText('Erro')).toBeTruthy();
    expect(screen.getByText('Expirou')).toBeTruthy();
    expect(screen.getByText('Aguardando leitura')).toBeTruthy();
    expect(screen.getByText('O servidor WhatsApp não respondeu ao gerar o QR Code.')).toBeTruthy();
    expect(screen.getByText('2 de 4 tentativas falharam nos últimos 30 dias')).toBeTruthy();
    expect(document.querySelector('time')?.getAttribute('dateTime')).toBe('2026-12-08T13:05:00Z');

    const lista = qrCalls().find((c) => c.range);
    expect(lista?.select).toBe('id, status, error_message, created_at');
    expect(lista?.eq).toEqual(['connection_id', 'conn-1']);
    expect(lista?.order).toEqual(['created_at', { ascending: false }]);
    expect(lista?.range).toEqual([0, 19]);
    const falhas = qrCalls().find((c) => c.in);
    expect(falhas?.in).toEqual(['status', ['expired', 'error']]);
  });

  it('estado vazio honesto quando não há tentativa nos últimos 30 dias', async () => {
    renderDialog();
    abrirAbaQr();

    expect(await screen.findByText(/Nenhuma tentativa de QR registrada nos últimos 30 dias/)).toBeTruthy();
    expect(screen.queryByText(/falharam nos últimos 30 dias/)).toBeNull();
  });

  it('falha de leitura mostra erro, sem lista vazia nem resumo', async () => {
    h.qr = { rows: [], count: 0, failed: 0, error: { message: 'rls' } };

    renderDialog();
    abrirAbaQr();

    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toMatch(/Não foi possível carregar as tentativas de QR/);
    expect(screen.queryByText(/Nenhuma tentativa de QR registrada/)).toBeNull();
  });

  it('paginação: 21 tentativas viram 2 páginas e a 2ª busca o range seguinte', async () => {
    h.qr = {
      rows: Array.from({ length: 20 }, (_, i) => ({
        id: `q${i}`,
        status: 'pending',
        error_message: null,
        created_at: `2026-12-08T10:${String(i).padStart(2, '0')}:00Z`,
      })),
      count: 21,
      failed: 0,
      error: null,
    };

    renderDialog();
    abrirAbaQr();

    expect(await screen.findByText(/21 tentativas — página 1 de 2/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Próxima página das tentativas de QR' }));

    await waitFor(() => {
      const paginas = qrCalls().filter((c) => c.range);
      expect(paginas[1]?.range).toEqual([20, 39]);
    });
  });

  it('sem connectionId a aba não consulta nada e mostra o vazio', async () => {
    render(
      <ConnectionAuditDialog open onOpenChange={() => {}} connectionName="Principal" instanceId="inst-1" />,
    );
    abrirAbaQr();

    expect(await screen.findByText(/Nenhuma tentativa de QR registrada/)).toBeTruthy();
    expect(qrCalls()).toHaveLength(0);
  });
});
