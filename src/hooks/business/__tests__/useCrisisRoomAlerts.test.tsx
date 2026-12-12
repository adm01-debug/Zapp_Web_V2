/**
 * `crisis_room_alerts` existia no banco sem nenhum consumidor. Este teste trava o contrato do
 * registro: 1 alerta ativo por métrica; escalada fecha e reabre; "ok" resolve; "unknown" (não
 * medido) nunca escreve; 23505 (outro supervisor abriu antes) é engolido; reconhecer grava o
 * `profiles.id` do usuário (não o `auth.uid()`).
 */
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const db = vi.hoisted(() => ({
  inserts: [] as Record<string, unknown>[],
  updates: [] as { patch: Record<string, unknown>; filtros: unknown[][] }[],
  insertError: null as { code: string; message: string } | null,
  ativos: [] as Record<string, unknown>[],
  historico: [] as Record<string, unknown>[],
  perfil: { id: 'perfil-1' } as { id: string } | null,
  aoAtualizar: null as ((patch: Record<string, unknown>) => void) | null,
}));

vi.mock('@/hooks/auth/useAuth', () => ({
  useAuth: () => ({ user: { id: 'auth-user-1' } }),
}));

vi.mock('@/integrations/supabase/client', () => {
  const resultado = (data: unknown) => ({ data, error: null });
  return {
    supabase: {
      from: (tabela: string) => {
        if (tabela === 'profiles') {
          return {
            select: () => ({
              eq: () => ({ maybeSingle: async () => resultado(db.perfil) }),
              in: async () => resultado([{ id: 'perfil-1', name: 'Ana Supervisora' }]),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({ order: async () => resultado(db.ativos) }),
            not: () => ({ order: () => ({ limit: async () => resultado(db.historico) }) }),
          }),
          insert: async (linha: Record<string, unknown>) => {
            db.inserts.push(linha);
            return { error: db.insertError };
          },
          update: (patch: Record<string, unknown>) => {
            const registro = { patch, filtros: [] as unknown[][] };
            db.updates.push(registro);
            db.aoAtualizar?.(patch);
            const cadeia = {
              in: (...args: unknown[]) => {
                registro.filtros.push(['in', ...args]);
                return cadeia;
              },
              eq: (...args: unknown[]) => {
                registro.filtros.push(['eq', ...args]);
                return cadeia;
              },
              select: async () => resultado([{ id: 'x' }]),
              then: (ok: (v: unknown) => unknown) => ok({ error: null }),
            };
            return cadeia;
          },
        };
      },
    },
  };
});

import {
  planCrisisAlertSync,
  useCrisisAlertSync,
  useCrisisRoomAlerts,
  crisisAlertMessage,
  type CrisisAlertSignal,
  type CrisisAlertRow,
} from '../useCrisisRoomAlerts';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const sinal = (over: Partial<CrisisAlertSignal> = {}): CrisisAlertSignal => ({
  metricName: 'sla_breached',
  label: 'SLA estourados',
  unit: 'conversas',
  value: 7,
  threshold: 5,
  severity: 'warning',
  ...over,
});

const ativo = (over: Partial<CrisisAlertRow> = {}): CrisisAlertRow => ({
  id: 'a1',
  severity: 'warning',
  metric_name: 'sla_breached',
  metric_value: 7,
  threshold: 5,
  message: 'm',
  is_active: true,
  acknowledged_by: null,
  acknowledged_at: null,
  created_at: '2026-12-09T10:00:00Z',
  ...over,
});

beforeEach(() => {
  db.inserts = [];
  db.updates = [];
  db.insertError = null;
  db.ativos = [];
  db.historico = [];
  db.perfil = { id: 'perfil-1' };
  db.aoAtualizar = null;
});

const reconhecido = (over: Partial<CrisisAlertRow> = {}): CrisisAlertRow =>
  ativo({ id: 'h1', is_active: false, acknowledged_by: 'perfil-1', acknowledged_at: '2026-12-09T10:05:00Z', ...over });

describe('planCrisisAlertSync', () => {
  it('abre alerta quando a métrica cruza o limiar e não há ativo', () => {
    const plano = planCrisisAlertSync([sinal()], []);
    expect(plano.open).toHaveLength(1);
    expect(plano.close).toEqual([]);
  });

  it('não duplica: já há ativo da mesma métrica e severidade', () => {
    expect(planCrisisAlertSync([sinal()], [ativo()])).toEqual({ close: [], open: [] });
  });

  it('escalada warning -> critical fecha o ativo e abre outro', () => {
    const plano = planCrisisAlertSync([sinal({ severity: 'critical', value: 12, threshold: 10 })], [ativo()]);
    expect(plano.close).toEqual(['a1']);
    expect(plano.open).toHaveLength(1);
  });

  it('queda critical -> warning mantém o alerta ativo', () => {
    expect(planCrisisAlertSync([sinal()], [ativo({ severity: 'critical' })])).toEqual({ close: [], open: [] });
  });

  it('métrica volta a ok: resolve os ativos dela e só os dela', () => {
    const plano = planCrisisAlertSync(
      [sinal({ severity: 'ok', value: 1 })],
      [ativo(), ativo({ id: 'a2', metric_name: 'queue_ratio' })],
    );
    expect(plano.close).toEqual(['a1']);
    expect(plano.open).toEqual([]);
  });

  it('unknown (não medido) nunca abre nem resolve (PF-02)', () => {
    expect(planCrisisAlertSync([sinal({ severity: 'unknown', value: null })], [ativo()])).toEqual({
      close: [],
      open: [],
    });
    expect(planCrisisAlertSync([sinal({ severity: 'unknown', value: null })], [])).toEqual({ close: [], open: [] });
  });

  it('reconhecido e ainda ruim: não reabre o alerta', () => {
    expect(planCrisisAlertSync([sinal()], [], [reconhecido()])).toEqual({ close: [], open: [] });
  });

  it('reconhecido como critical e a métrica cai para warning: não reabre', () => {
    expect(planCrisisAlertSync([sinal()], [], [reconhecido({ severity: 'critical' })])).toEqual({
      close: [],
      open: [],
    });
  });

  it('reconhecido como warning e a métrica escala para critical: abre o crítico', () => {
    const plano = planCrisisAlertSync(
      [sinal({ severity: 'critical', value: 12, threshold: 10 })],
      [],
      [reconhecido()],
    );
    expect(plano.open).toHaveLength(1);
  });

  it('reconhecido, mas a métrica passou por ok desde então: abre de novo', () => {
    expect(planCrisisAlertSync([sinal()], [], [reconhecido()], new Set(['sla_breached'])).open).toHaveLength(1);
  });

  it('alerta mais recente fechado sem reconhecimento (resolvido/escalado) não suprime', () => {
    const plano = planCrisisAlertSync([sinal()], [], [reconhecido({ id: 'h2', acknowledged_by: null })]);
    expect(plano.open).toHaveLength(1);
  });

  it('o reconhecimento de OUTRA métrica não suprime', () => {
    expect(planCrisisAlertSync([sinal()], [], [reconhecido({ metric_name: 'queue_ratio' })]).open).toHaveLength(1);
  });

  it('mensagem em PT-BR traz valor e limite do nível cruzado', () => {
    expect(crisisAlertMessage(sinal({ severity: 'critical', value: 12, threshold: 10 }))).toBe(
      'SLA estourados: 12 conversas (limite de crítico: 10)',
    );
  });
});

describe('useCrisisAlertSync', () => {
  it('insere o alerta quando a métrica está em warning e não há ativo', async () => {
    renderHook(() => useCrisisAlertSync([sinal()], [], { enabled: true }), { wrapper });
    await waitFor(() => expect(db.inserts).toHaveLength(1));
    expect(db.inserts[0]).toMatchObject({
      severity: 'warning',
      metric_name: 'sla_breached',
      metric_value: 7,
      threshold: 5,
    });
  });

  it('desligado (não supervisor) não escreve nada', async () => {
    renderHook(() => useCrisisAlertSync([sinal()], [], { enabled: false }), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(db.inserts).toHaveLength(0);
    expect(db.updates).toHaveLength(0);
  });

  it('sem sinais (sem medição) não escreve nada', async () => {
    renderHook(() => useCrisisAlertSync(undefined, [ativo()], { enabled: true }), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(db.inserts).toHaveLength(0);
    expect(db.updates).toHaveLength(0);
  });

  it('com ativo da mesma métrica não insere de novo', async () => {
    renderHook(() => useCrisisAlertSync([sinal()], [ativo()], { enabled: true }), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(db.inserts).toHaveLength(0);
  });

  it('escalada fecha o ativo (sem acknowledged_by) e abre o crítico', async () => {
    renderHook(
      () => useCrisisAlertSync([sinal({ severity: 'critical', value: 12, threshold: 10 })], [ativo()], { enabled: true }),
      { wrapper },
    );
    await waitFor(() => expect(db.inserts).toHaveLength(1));
    expect(db.updates[0].patch).toEqual({ is_active: false });
    expect(db.updates[0].filtros).toContainEqual(['in', 'id', ['a1']]);
    expect(db.inserts[0]).toMatchObject({ severity: 'critical', threshold: 10 });
  });

  it('métrica em ok resolve o ativo sem inserir', async () => {
    renderHook(() => useCrisisAlertSync([sinal({ severity: 'ok', value: 1 })], [ativo()], { enabled: true }), {
      wrapper,
    });
    await waitFor(() => expect(db.updates).toHaveLength(1));
    expect(db.updates[0].patch).toEqual({ is_active: false });
    expect(db.inserts).toHaveLength(0);
  });

  it('unknown com ativo existente não fecha nada', async () => {
    renderHook(
      () => useCrisisAlertSync([sinal({ severity: 'unknown', value: null })], [ativo()], { enabled: true }),
      { wrapper },
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(db.updates).toHaveLength(0);
    expect(db.inserts).toHaveLength(0);
  });

  it('23505 (outro supervisor abriu antes) é engolido: sem laço de repetição', async () => {
    db.insertError = { code: '23505', message: 'duplicate key' };
    renderHook(() => useCrisisAlertSync([sinal()], [], { enabled: true }), { wrapper });
    await waitFor(() => expect(db.inserts).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(db.inserts).toHaveLength(1);
  });
});

describe('ciclo reconhecer -> sync', () => {
  const useCiclo = (signals: CrisisAlertSignal[]) => {
    const alerts = useCrisisRoomAlerts();
    useCrisisAlertSync(signals, alerts.active, { enabled: alerts.isReady, history: alerts.history });
    return alerts;
  };

  it('reconhecer com a métrica ainda ruim NÃO insere um alerta novo', async () => {
    db.ativos = [ativo()];
    db.aoAtualizar = (patch) => {
      db.ativos = [];
      db.historico = [reconhecido({ acknowledged_at: String(patch.acknowledged_at) })];
    };
    const { result } = renderHook(() => useCiclo([sinal()]), { wrapper });
    await waitFor(() => expect(result.current.isReady).toBe(true));
    await act(async () => {
      await result.current.acknowledge('a1');
    });
    await waitFor(() => expect(result.current.active).toHaveLength(0));
    expect(result.current.history.map((a) => a.id)).toEqual(['h1']);
    await new Promise((r) => setTimeout(r, 50));
    expect(db.inserts).toHaveLength(0);
  });

  it('depois de reconhecido, passar por ok e piorar de novo abre um alerta novo', async () => {
    db.historico = [reconhecido()];
    let severidade: CrisisAlertSignal['severity'] = 'ok';
    const { result, rerender } = renderHook(() => useCiclo([sinal({ severity: severidade })]), { wrapper });
    await waitFor(() => expect(result.current.isReady).toBe(true));
    await new Promise((r) => setTimeout(r, 20));
    expect(db.inserts).toHaveLength(0);
    severidade = 'warning';
    rerender();
    await waitFor(() => expect(db.inserts).toHaveLength(1));
    expect(db.inserts[0]).toMatchObject({ metric_name: 'sla_breached', severity: 'warning' });
  });
});

describe('useCrisisRoomAlerts', () => {
  it('separa ativos e histórico e resolve o nome de quem reconheceu', async () => {
    db.ativos = [ativo()];
    db.historico = [ativo({ id: 'h1', is_active: false, acknowledged_by: 'perfil-1' })];
    const { result } = renderHook(() => useCrisisRoomAlerts(), { wrapper });
    await waitFor(() => expect(result.current.isReady).toBe(true));
    expect(result.current.active.map((a) => a.id)).toEqual(['a1']);
    expect(result.current.history.map((a) => a.id)).toEqual(['h1']);
    expect(result.current.names['perfil-1']).toBe('Ana Supervisora');
  });

  it('reconhecer grava acknowledged_by do PERFIL (profiles.id), não o auth.uid()', async () => {
    db.ativos = [ativo()];
    const { result } = renderHook(() => useCrisisRoomAlerts(), { wrapper });
    await waitFor(() => expect(result.current.isReady).toBe(true));
    let gravou: boolean | undefined;
    await act(async () => {
      gravou = await result.current.acknowledge('a1');
    });
    expect(gravou).toBe(true);
    const up = db.updates[0];
    expect(up.patch).toMatchObject({ is_active: false, acknowledged_by: 'perfil-1' });
    expect(typeof up.patch.acknowledged_at).toBe('string');
    expect(up.filtros).toContainEqual(['eq', 'id', 'a1']);
    expect(up.filtros).toContainEqual(['eq', 'is_active', true]);
  });

  it('sem perfil do usuário, reconhecer falha e não grava', async () => {
    db.perfil = null;
    const { result } = renderHook(() => useCrisisRoomAlerts(), { wrapper });
    await waitFor(() => expect(result.current.isReady).toBe(true));
    await act(async () => {
      await expect(result.current.acknowledge('a1')).rejects.toThrow('Perfil do usuário não encontrado');
    });
    expect(db.updates).toHaveLength(0);
  });
});
