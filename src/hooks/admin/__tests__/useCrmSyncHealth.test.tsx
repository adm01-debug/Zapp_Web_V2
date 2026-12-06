/**
 * `get_crm_sync_health` existia no banco sem nenhuma tela chamando. Este teste trava:
 *  1) a RPC é chamada pelo nome, sem argumento;
 *  2) as chaves em snake_case do `jsonb` viram o formato da tela;
 *  3) recusa do servidor (42501) vira o texto único de acesso negado — e NUNCA "fila vazia";
 *  4) o veredito "precisa de atenção" cobre falha, carta morta, sucesso sem vínculo e
 *     espera de uma hora ou mais.
 */
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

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

import { useCrmSyncHealth, mapCrmSyncHealth, crmSyncPrecisaDeAtencao } from '../useCrmSyncHealth';
import { ACCESS_DENIED_MESSAGE } from '@/lib/rlsError';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** Medida real de produção em 06/12/2026 (consulta somente leitura). */
const PRODUCAO = {
  pending: 474,
  processing: 0,
  failed: 6,
  dead_letter: 1,
  succeeded_24h: 0,
  succeeded_without_link: 0,
  oldest_ready_age_seconds: 6101544,
  generated_at: '2026-12-06T07:55:55.854343+00:00',
};

beforeEach(() => {
  vi.clearAllMocks();
  db.rpcCalls = [];
  db.result = { data: null, error: null };
});

describe('useCrmSyncHealth', () => {
  it('chama a RPC get_crm_sync_health sem argumento', async () => {
    db.result = { data: PRODUCAO, error: null };
    const { result } = renderHook(() => useCrmSyncHealth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(db.rpcCalls).toHaveLength(1);
    expect(db.rpcCalls[0].name).toBe('get_crm_sync_health');
    expect(db.rpcCalls[0].args).toBeUndefined();
  });

  it('entrega as contagens da fila no formato da tela', async () => {
    db.result = { data: PRODUCAO, error: null };
    const { result } = renderHook(() => useCrmSyncHealth(), { wrapper });
    await waitFor(() => expect(result.current.saude).not.toBeNull());

    expect(result.current.saude).toEqual({
      pending: 474,
      processing: 0,
      failed: 6,
      deadLetter: 1,
      succeeded24h: 0,
      succeededWithoutLink: 0,
      oldestReadyAgeSeconds: 6101544,
      generatedAt: '2026-12-06T07:55:55.854343+00:00',
    });
    expect(result.current.isError).toBe(false);
    expect(result.current.erro).toBeNull();
  });

  it('recusa do servidor vira acesso negado, sem resumo nenhum', async () => {
    db.result = { data: null, error: { code: '42501', message: 'insufficient_privilege' } };
    const { result } = renderHook(() => useCrmSyncHealth(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.erro).toBe(ACCESS_DENIED_MESSAGE);
    expect(result.current.saude).toBeNull();
  });
});

describe('mapCrmSyncHealth', () => {
  it('contagem em texto vira número', () => {
    expect(mapCrmSyncHealth({ pending: '12', failed: '3', oldest_ready_age_seconds: '900' })).toMatchObject({
      pending: 12,
      failed: 3,
      oldestReadyAgeSeconds: 900,
    });
  });

  it('resposta vazia ou suja não inventa número nem data', () => {
    expect(mapCrmSyncHealth(null)).toEqual({
      pending: 0,
      processing: 0,
      failed: 0,
      deadLetter: 0,
      succeeded24h: 0,
      succeededWithoutLink: 0,
      oldestReadyAgeSeconds: 0,
      generatedAt: null,
    });
    expect(mapCrmSyncHealth({ pending: 'abc', generated_at: 42 })).toMatchObject({
      pending: 0,
      generatedAt: null,
    });
  });
});

describe('crmSyncPrecisaDeAtencao', () => {
  const base = {
    pending: 0,
    processing: 0,
    failed: 0,
    deadLetter: 0,
    succeeded24h: 0,
    succeededWithoutLink: 0,
    oldestReadyAgeSeconds: 0,
    generatedAt: null,
  };

  it('fila limpa não exige atenção', () => {
    expect(crmSyncPrecisaDeAtencao({ ...base, pending: 3, oldestReadyAgeSeconds: 120 })).toBe(false);
  });

  it('falha, carta morta, sucesso sem vínculo ou espera de 1h exigem atenção', () => {
    expect(crmSyncPrecisaDeAtencao({ ...base, failed: 1 })).toBe(true);
    expect(crmSyncPrecisaDeAtencao({ ...base, deadLetter: 1 })).toBe(true);
    expect(crmSyncPrecisaDeAtencao({ ...base, succeededWithoutLink: 1 })).toBe(true);
    expect(crmSyncPrecisaDeAtencao({ ...base, oldestReadyAgeSeconds: 3600 })).toBe(true);
  });
});
