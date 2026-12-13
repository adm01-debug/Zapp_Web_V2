/**
 * FILA-PER — a dispensa do alerta de fila existia só em `useState<Set>` na tela:
 * sumia no reload e não deixava histórico. A tabela `queue_alert_dismissals` (já
 * em produção, sem consumidor) guarda cada dispensa com a medição do momento.
 * Contrato travado aqui:
 *  1) o registro MAIS RECENTE de (fila, tipo) do usuário é o que vale;
 *  2) `restore` devolve o alerta sem apagar histórico;
 *  3) a inserção leva a medição (valor e limite) e NÃO manda `profile_id` (vem do default);
 *  4) a chave `fila-tipo` não é reversível (o id da fila também tem hífen): o par
 *     original vem da linha, não de um `split('-')`.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Row { queue_id: string; alert_type: string; kind: string; created_at: string }
interface Insert { queue_id: string; alert_type: string; kind: string; severity?: string; metric_value?: number; threshold_value?: number }

const db = vi.hoisted(() => ({
  rows: [] as Row[],
  readError: null as unknown,
  inserts: [] as Insert[],
  insertError: null as unknown,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const chain = {
        select: () => chain,
        order: () => chain,
        limit: async () => ({ data: db.rows, error: db.readError }),
        insert: async (payload: Insert | Insert[]) => {
          if (Array.isArray(payload)) db.inserts.push(...payload);
          else db.inserts.push(payload);
          return { error: db.insertError };
        },
      };
      return chain;
    },
  },
}));

vi.mock('@/lib/logger', () => ({
  log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  getLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  createLogger: vi.fn(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() })),
}));

import type { QueueAlert } from '@/hooks/business/useQueueGoals';
import { useQueueAlertDismissals, mapDismissals, alertDismissKey } from '../useQueueAlertDismissals';

const FILA = '0f8f9e0a-1111-4c2b-9d3e-abcdef123456';

const alerta: QueueAlert = {
  type: 'waiting_contacts',
  queueId: FILA,
  queueName: 'Comercial',
  queueColor: '#fff',
  message: '12 contatos em espera',
  severity: 'warning',
  currentValue: 12,
  threshold: 10,
};

beforeEach(() => {
  vi.clearAllMocks();
  db.rows = [];
  db.readError = null;
  db.inserts = [];
  db.insertError = null;
});

describe('mapDismissals', () => {
  it('vale a linha mais recente de cada par fila+tipo', () => {
    const mapa = mapDismissals([
      { queue_id: FILA, alert_type: 'waiting_contacts', kind: 'restore', created_at: '2026-12-13T12:00:00Z' },
      { queue_id: FILA, alert_type: 'waiting_contacts', kind: 'dismiss', created_at: '2026-12-13T10:00:00Z' },
    ]);
    expect(mapa.dispensados.has(alertDismissKey(FILA, 'waiting_contacts'))).toBe(false);
  });

  it('dispensa mais recente que o restore mantém o alerta escondido', () => {
    const mapa = mapDismissals([
      { queue_id: FILA, alert_type: 'waiting_contacts', kind: 'dismiss', created_at: '2026-12-13T12:00:00Z' },
      { queue_id: FILA, alert_type: 'waiting_contacts', kind: 'restore', created_at: '2026-12-13T10:00:00Z' },
    ]);
    expect(mapa.dispensados.has(alertDismissKey(FILA, 'waiting_contacts'))).toBe(true);
  });

  it('separa tipos diferentes da mesma fila e guarda o par original', () => {
    const mapa = mapDismissals([
      { queue_id: FILA, alert_type: 'waiting_contacts', kind: 'dismiss', created_at: '2026-12-13T12:00:00Z' },
    ]);
    expect(mapa.dispensados.size).toBe(1);
    expect(mapa.porChave[alertDismissKey(FILA, 'waiting_contacts')]).toEqual({
      queueId: FILA,
      alertType: 'waiting_contacts',
    });
  });

  it('sem linhas não dispensa nada', () => {
    expect(mapDismissals(null).dispensados.size).toBe(0);
  });
});

describe('useQueueAlertDismissals', () => {
  it('expõe como dispensado só o que a leitura diz', async () => {
    db.rows = [
      { queue_id: FILA, alert_type: 'waiting_contacts', kind: 'dismiss', created_at: '2026-12-13T12:00:00Z' },
      { queue_id: FILA, alert_type: 'messages_pending', kind: 'restore', created_at: '2026-12-13T12:00:00Z' },
    ];
    const { result } = renderHook(() => useQueueAlertDismissals());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.dismissedKeys.has(alertDismissKey(FILA, 'waiting_contacts'))).toBe(true);
    expect(result.current.dismissedKeys.has(alertDismissKey(FILA, 'messages_pending'))).toBe(false);
    expect(result.current.erro).toBeNull();
  });

  it('dispensar grava a medição do momento e esconde o alerta na hora', async () => {
    const { result } = renderHook(() => useQueueAlertDismissals());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => { await result.current.dismiss(alerta); });

    expect(db.inserts).toHaveLength(1);
    expect(db.inserts[0]).toEqual({
      queue_id: FILA,
      alert_type: 'waiting_contacts',
      kind: 'dismiss',
      severity: 'warning',
      metric_value: 12,
      threshold_value: 10,
    });
    expect(db.inserts[0]).not.toHaveProperty('profile_id');
    expect(result.current.dismissedKeys.has(alertDismissKey(FILA, 'waiting_contacts'))).toBe(true);
    expect(result.current.dispensados).toBe(1);
  });

  it('falha ao gravar devolve o alerta em vez de fingir que sumiu', async () => {
    db.insertError = { code: '42501', message: 'permission denied' };
    const { result } = renderHook(() => useQueueAlertDismissals());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => { await result.current.dismiss(alerta); });

    expect(result.current.dismissedKeys.has(alertDismissKey(FILA, 'waiting_contacts'))).toBe(false);
    expect(result.current.erro).toBeTruthy();
  });

  it('restaurar grava `restore` com o par original (id de fila tem hífen)', async () => {
    db.rows = [
      { queue_id: FILA, alert_type: 'waiting_contacts', kind: 'dismiss', created_at: '2026-12-13T12:00:00Z' },
    ];
    const { result } = renderHook(() => useQueueAlertDismissals());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => { await result.current.restoreAll(); });

    expect(db.inserts).toEqual([
      { queue_id: FILA, alert_type: 'waiting_contacts', kind: 'restore' },
    ]);
    expect(result.current.dismissedKeys.size).toBe(0);
  });
});
