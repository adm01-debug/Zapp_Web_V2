import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

/**
 * `talkx_engine_cron_runs` existia no banco sem nenhum chamador. Este teste trava:
 *  1) a RPC é chamada pelo nome, com o limite da janela;
 *  2) as colunas da RPC viram o formato da tela (inclusive `runid` bigint em texto);
 *  3) a recusa do servidor (42501) sobe CRUA, com o `code` — é o que deixa a tela
 *     distinguir "sem permissão" de "falha de leitura";
 *  4) resposta suja não vira execução fantasma.
 */

const db = vi.hoisted(() => ({
  rpcCalls: [] as { name: string; args: unknown }[],
  result: { data: null as unknown, error: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async (name: string, args?: unknown) => {
      db.rpcCalls.push({ name, args });
      return db.result;
    },
  },
}));

import {
  useTalkXEngineCronRuns,
  mapCronRuns,
  TALKX_CRON_RUNS_LIMIT,
} from '../useTalkXEngineCronRuns';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** Linha real de produção (job 11, `talkx-scheduler-1min`), lida em 06/12/2026. */
const LINHA_PRODUCAO = {
  runid: '681464',
  jobid: 11,
  status: 'succeeded',
  return_message: '1 row',
  start_time: '2026-12-06T08:07:00.080909+00:00',
  end_time: '2026-12-06T08:07:00.127996+00:00',
};

beforeEach(() => {
  db.rpcCalls = [];
  db.result = { data: null, error: null };
});

describe('useTalkXEngineCronRuns', () => {
  it('chama a RPC pelo nome, com o limite da janela', async () => {
    db.result = { data: [LINHA_PRODUCAO], error: null };
    const { result } = renderHook(() => useTalkXEngineCronRuns(), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(db.rpcCalls).toHaveLength(1);
    expect(db.rpcCalls[0].name).toBe('talkx_engine_cron_runs');
    expect(db.rpcCalls[0].args).toEqual({ p_limit: TALKX_CRON_RUNS_LIMIT });
  });

  it('entrega a execução no formato da tela', async () => {
    db.result = { data: [LINHA_PRODUCAO], error: null };
    const { result } = renderHook(() => useTalkXEngineCronRuns(), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());

    expect(result.current.data).toEqual([
      {
        runid: 681464,
        status: 'succeeded',
        returnMessage: '1 row',
        startTime: '2026-12-06T08:07:00.080909+00:00',
        endTime: '2026-12-06T08:07:00.127996+00:00',
      },
    ]);
    expect(result.current.isError).toBe(false);
  });

  it('recusa do servidor sobe com o código, sem virar lista vazia', async () => {
    db.result = { data: null, error: { code: '42501', message: 'talkx_admin_required' } };
    const { result } = renderHook(() => useTalkXEngineCronRuns(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect((result.current.error as unknown as { code?: string })?.code).toBe('42501');
    expect(result.current.data).toBeUndefined();
  });
});

describe('mapCronRuns', () => {
  it('resposta vazia ou não-lista vira lista vazia', () => {
    expect(mapCronRuns(null)).toEqual([]);
    expect(mapCronRuns([])).toEqual([]);
    expect(mapCronRuns({ runid: 1 })).toEqual([]);
  });

  it('linha sem runid numérico é descartada, nunca vira execução zero', () => {
    expect(mapCronRuns([{ status: 'succeeded' }, null, { runid: 'abc' }])).toEqual([]);
  });

  it('status e mensagem ausentes não inventam texto', () => {
    expect(mapCronRuns([{ runid: 9, status: '', return_message: '', start_time: null }])).toEqual([
      { runid: 9, status: 'desconhecido', returnMessage: null, startTime: null, endTime: null },
    ]);
  });
});
