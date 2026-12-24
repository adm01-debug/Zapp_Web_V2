/**
 * FILA-PER: a dispensa do alerta de fila passa a ser registro no banco.
 *
 * Prova do defeito (vermelho antes desta entrega): `dismissedAlerts` era `useState<Set<string>>` em
 * `QueuesView` — recarregar a tela devolvia o alerta e ninguém sabia quem dispensou nem quando.
 * Aqui se prova a regra de persistência: a dispensa é gravada, tem histórico e só continua
 * escondendo o alerta enquanto ele não piorar.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const insertSpy = vi.hoisted(() => vi.fn());
const selectSpy = vi.hoisted(() => vi.fn());

const registros = vi.hoisted(() => [
  // ordem desc por created_at: o primeiro de cada chave é o mais recente
  { id: 'd3', queue_id: 'q1', alert_type: 'waiting_contacts', kind: 'dismiss', severity: 'warning', metric_value: 15, created_at: '2026-12-12T10:00:00Z' },
  { id: 'd2', queue_id: 'q2', alert_type: 'wait_time', kind: 'restore', severity: 'critical', metric_value: 40, created_at: '2026-12-12T09:00:00Z' },
  { id: 'd1', queue_id: 'q1', alert_type: 'waiting_contacts', kind: 'restore', severity: 'warning', metric_value: 12, created_at: '2026-12-12T08:00:00Z' },
]);

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'u1' } } }) },
    from: vi.fn().mockImplementation((table: string) => {
      if (table !== 'queue_alert_dismissals') return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
      return {
        select: selectSpy.mockImplementation(() => ({
          order: vi.fn(() => ({ limit: vi.fn().mockResolvedValue({ data: registros, error: null }) })),
        })),
        insert: insertSpy.mockResolvedValue({ error: null }),
      };
    }),
  },
}));

vi.mock('@/lib/logger', () => ({
  log: { error: vi.fn(), debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import {
  useQueueAlertDismissals,
  alertaDispensado,
  chaveDoAlerta,
} from '@/hooks/queues/useQueueAlertDismissals';

describe('alertaDispensado — regra de persistência da dispensa', () => {
  it('sem registro, o alerta aparece', () => {
    expect(alertaDispensado(undefined, 'warning')).toBe(false);
  });

  it('dispensa de mesmo porte esconde; alerta que piorou reaparece sozinho', () => {
    const dispensado = { kind: 'dismiss' as const, severity: 'warning' as const, createdAt: '2026-12-12T10:00:00Z' };
    expect(alertaDispensado(dispensado, 'warning')).toBe(true);
    // era "atenção", virou "crítico": não pode ficar escondido para sempre
    expect(alertaDispensado(dispensado, 'critical')).toBe(false);
    // dispensa de "crítico" também cobre o "atenção"
    expect(alertaDispensado({ ...dispensado, severity: 'critical' }, 'warning')).toBe(true);
  });

  it('reexibição vence a dispensa anterior', () => {
    const restaurado = { kind: 'restore' as const, severity: 'critical' as const, createdAt: '2026-12-12T11:00:00Z' };
    expect(alertaDispensado(restaurado, 'warning')).toBe(false);
  });

  it('a chave é a mesma da lista de alertas', () => {
    expect(chaveDoAlerta('q1', 'waiting_contacts')).toBe('q1-waiting_contacts');
  });
});

describe('useQueueAlertDismissals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('guarda só o registro mais recente de cada fila/tipo', async () => {
    const { result } = renderHook(() => useQueueAlertDismissals());

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.maisRecente.get('q1-waiting_contacts')).toMatchObject({ kind: 'dismiss', severity: 'warning' });
    expect(result.current.maisRecente.get('q2-wait_time')).toMatchObject({ kind: 'restore' });
    expect(result.current.maisRecente.size).toBe(2);
  });

  it('dispensar grava a linha com o valor medido e a severidade do momento', async () => {
    const { result } = renderHook(() => useQueueAlertDismissals());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.dismiss({
        type: 'waiting_contacts',
        queueId: 'q1',
        queueName: 'Suporte',
        queueColor: '#fff',
        message: '15 contatos aguardando atendimento',
        severity: 'critical',
        currentValue: 15,
        threshold: 10,
      });
    });

    expect(insertSpy).toHaveBeenCalledWith(expect.objectContaining({
      queue_id: 'q1',
      alert_type: 'waiting_contacts',
      kind: 'dismiss',
      severity: 'critical',
      metric_value: 15,
      threshold_value: 10,
      profile_id: 'u1',
    }));
  });

  it('reexibir grava a linha de reexibição, sem apagar o histórico', async () => {
    const { result } = renderHook(() => useQueueAlertDismissals());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.restore({
        type: 'waiting_contacts',
        queueId: 'q1',
        queueName: 'Suporte',
        queueColor: '#fff',
        message: '15 contatos aguardando atendimento',
        severity: 'warning',
        currentValue: 15,
        threshold: 10,
      });
    });

    expect(insertSpy).toHaveBeenCalledWith(expect.objectContaining({ kind: 'restore' }));
    // nenhuma chamada de delete: o histórico é append-only
    expect(insertSpy).toHaveBeenCalledTimes(1);
  });
});