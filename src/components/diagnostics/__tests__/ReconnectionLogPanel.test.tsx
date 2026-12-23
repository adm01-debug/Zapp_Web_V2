import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { montarReligamentos } from '@/hooks/connections/useReconnectionLogs';

/**
 * `reconnection_logs` guardava quedas reais da conexão principal (7 tentativas, três
 * falhas seguidas em 11/12/2026) sem nenhuma tela. O que o teste protege: (1) histórico
 * vazio é "não precisou religar", não erro; (2) recusa de leitura aparece como recusa;
 * (3) tentativa que não religou é destacada, porque é ela que antecipa a próxima queda.
 */

const estado = vi.hoisted(() => ({
  religamentos: [] as unknown[],
  falhas: 0,
  loading: false,
  isError: false,
  erro: null as string | null,
}));

vi.mock('@/hooks/connections/useReconnectionLogs', async (importActual) => {
  const real = await importActual<typeof import('@/hooks/connections/useReconnectionLogs')>();
  return {
    ...real,
    useReconnectionLogs: () => ({ ...estado, refetch: vi.fn(), isRefetching: false }),
  };
});

const { ReconnectionLogPanel } = await import('../ReconnectionLogPanel');

function painel() {
  return document.querySelector('[data-reconnection-log]');
}

beforeEach(() => {
  estado.religamentos = [];
  estado.falhas = 0;
  estado.loading = false;
  estado.isError = false;
  estado.erro = null;
});

describe('ReconnectionLogPanel', () => {
  it('mostra o estado de carregamento', () => {
    estado.loading = true;
    render(<ReconnectionLogPanel />);
    expect(painel()?.getAttribute('data-reconnection-log')).toBe('carregando');
  });

  it('mostra a recusa de leitura sem fingir que nunca caiu', () => {
    estado.isError = true;
    estado.erro = 'Acesso negado. Você não tem permissão para executar esta ação.';
    render(<ReconnectionLogPanel />);
    expect(painel()?.getAttribute('data-reconnection-log')).toBe('falha');
    expect(screen.getByText(/Acesso negado/)).toBeInTheDocument();
  });

  it('sem registro, diz que não precisou religar', () => {
    render(<ReconnectionLogPanel />);
    expect(painel()?.getAttribute('data-reconnection-log')).toBe('vazio');
    expect(screen.getByText(/Nenhuma queda registrada/)).toBeInTheDocument();
  });

  it('destaca a tentativa que não religou e conta as falhas', () => {
    estado.religamentos = [
      {
        id: 'l1',
        conexao: 'Promo Brindes WhatsApp',
        tentativa: 3,
        sucesso: false,
        motivo: 'HTTP 500: {"error":"client disconnected"}',
        quando: '2026-12-11T16:42:03.319Z',
      },
      { id: 'l2', conexao: 'Promo Brindes WhatsApp', tentativa: 1, sucesso: true, motivo: null, quando: null },
    ];
    estado.falhas = 1;
    render(<ReconnectionLogPanel />);

    expect(painel()?.getAttribute('data-reconnection-log')).toBe('dados');
    expect(document.querySelectorAll('[data-religamento="falhou"]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-religamento="ok"]')).toHaveLength(1);
    expect(screen.getByText(/1 tentativa de religar não deu certo/)).toBeInTheDocument();
  });
});

describe('montarReligamentos', () => {
  it('troca o id da conexão pelo nome e conta as falhas', () => {
    const { religamentos, falhas } = montarReligamentos(
      [
        { id: 'l1', connection_id: 'c1', attempt: 1, result: 'failure', reason: 'HTTP 500', created_at: '2026-12-11T16:32:03Z' },
        { id: 'l2', connection_id: 'c1', attempt: 2, result: 'success', reason: null, created_at: '2026-12-14T04:17:11Z' },
      ],
      new Map([['c1', 'Promo Brindes WhatsApp']]),
    );
    expect(religamentos.map((item) => item.conexao)).toEqual([
      'Promo Brindes WhatsApp',
      'Promo Brindes WhatsApp',
    ]);
    expect(falhas).toBe(1);
  });

  it('marca conexão que saiu do cadastro em vez de mostrar id sem dono', () => {
    const { religamentos } = montarReligamentos(
      [{ id: 'l1', connection_id: null, attempt: 1, result: 'success', reason: null, created_at: null }],
      new Map(),
    );
    expect(religamentos[0].conexao).toBe('conexão removida');
  });

  it('trata resultado diferente de success como falha', () => {
    const { falhas } = montarReligamentos(
      [{ id: 'l1', connection_id: 'c1', attempt: 1, result: 'timeout', reason: null, created_at: null }],
      new Map([['c1', 'Principal']]),
    );
    expect(falhas).toBe(1);
  });
});
