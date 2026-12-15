/**
 * `get_crm_sync_health` existia no banco sem nenhuma tela chamando. Este teste trava:
 *  1) a RPC é chamada pelo nome, sem argumento;
 *  2) as chaves em snake_case do `jsonb` viram o formato da tela;
 *  3) recusa do servidor (42501) vira o texto único de acesso negado — e NUNCA "fila vazia";
 *  4) o veredito "precisa de atenção" cobre falha, carta morta, sucesso sem vínculo e
 *     espera de uma hora ou mais;
 *  5) o bloco `motor` (migration 20261204170000) chega à tela e o diagnóstico aponta a CAUSA:
 *     com a integração ligada e segredo faltando no cofre, a frase é "falta credencial", não
 *     "a fila está parada". Esse é o estado medido em produção em 06/12/2026.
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

import {
  useCrmSyncHealth,
  mapCrmSyncHealth,
  mapCrmSyncMotor,
  crmSyncPrecisaDeAtencao,
  diagnosticoCrmSync,
  motorDesconhecido,
} from '../useCrmSyncHealth';
import type { CrmSyncHealth } from '../useCrmSyncHealth';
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
  never_attempted: 474,
  motor: {
    can_drain: false,
    flag_enabled: true,
    has_url_secret: false,
    has_cron_secret: false,
    cron_job_active: true,
    cron_last_run_at: '2026-12-06T14:25:00.111534+00:00',
    cron_last_status: 'succeeded',
  },
  generated_at: '2026-12-06T07:55:55.854343+00:00',
};

/** Motor saudável: integração ligada, os dois segredos no cofre e a tarefa automática ativa. */
const MOTOR_OK = {
  canDrain: true,
  flagEnabled: true,
  hasUrlSecret: true,
  hasCronSecret: true,
  cronJobActive: true,
  cronLastRunAt: '2026-12-06T14:25:00.111534+00:00',
  cronLastStatus: 'succeeded',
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
      neverAttempted: 474,
      motor: {
        canDrain: false,
        flagEnabled: true,
        hasUrlSecret: false,
        hasCronSecret: false,
        cronJobActive: true,
        cronLastRunAt: '2026-12-06T14:25:00.111534+00:00',
        cronLastStatus: 'succeeded',
      },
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
      neverAttempted: 0,
      motor: {
        canDrain: false,
        flagEnabled: false,
        hasUrlSecret: false,
        hasCronSecret: false,
        cronJobActive: false,
        cronLastRunAt: null,
        cronLastStatus: null,
      },
      generatedAt: null,
    });
    expect(mapCrmSyncHealth({ pending: 'abc', generated_at: 42 })).toMatchObject({
      pending: 0,
      generatedAt: null,
    });
  });
});

describe('crmSyncPrecisaDeAtencao', () => {
  const base: CrmSyncHealth = {
    pending: 0,
    processing: 0,
    failed: 0,
    deadLetter: 0,
    succeeded24h: 0,
    succeededWithoutLink: 0,
    oldestReadyAgeSeconds: 0,
    neverAttempted: 0,
    motor: MOTOR_OK,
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

describe('mapCrmSyncMotor', () => {
  it('só o booleano verdadeiro vira sim; ausente ou lixo vira não', () => {
    expect(mapCrmSyncMotor({ can_drain: 'true', flag_enabled: 1, has_url_secret: true })).toEqual({
      canDrain: false,
      flagEnabled: false,
      hasUrlSecret: true,
      hasCronSecret: false,
      cronJobActive: false,
      cronLastRunAt: null,
      cronLastStatus: null,
    });
  });

  it('data e status vazios não viram texto vazio na tela', () => {
    expect(mapCrmSyncMotor({ cron_last_run_at: '', cron_last_status: '' })).toMatchObject({
      cronLastRunAt: null,
      cronLastStatus: null,
    });
  });
});

describe('motorDesconhecido', () => {
  it('banco antes da 20261204170000 não manda motor', () => {
    expect(motorDesconhecido({ pending: 3 })).toBe(true);
    expect(motorDesconhecido({ pending: 3, motor: null })).toBe(true);
    expect(motorDesconhecido(PRODUCAO)).toBe(false);
  });
});

describe('diagnosticoCrmSync', () => {
  const base: CrmSyncHealth = {
    pending: 0,
    processing: 0,
    failed: 0,
    deadLetter: 0,
    succeeded24h: 0,
    succeededWithoutLink: 0,
    oldestReadyAgeSeconds: 0,
    neverAttempted: 0,
    motor: MOTOR_OK,
    generatedAt: null,
  };

  it('estado REAL de produção: ligada sem os dois segredos = parado, e a frase diz a causa', () => {
    const d = diagnosticoCrmSync(mapCrmSyncHealth(PRODUCAO));
    expect(d.gravidade).toBe('parado');
    expect(d.titulo).toContain('o endereço do CRM e a senha do envio automático');
    expect(d.titulo).toContain('nada sai da fila');
    // O sintoma (70 dias parados) NÃO pode ser a manchete quando a causa é credencial.
    expect(d.titulo).not.toContain('preso');
  });

  it('falta só um segredo: a frase nomeia apenas o que falta', () => {
    const d = diagnosticoCrmSync({
      ...base,
      motor: { ...MOTOR_OK, canDrain: false, hasCronSecret: false },
    });
    expect(d.gravidade).toBe('parado');
    expect(d.titulo).toContain('a senha do envio automático');
    expect(d.titulo).not.toContain('o endereço do CRM');
  });

  it('integração desligada é estado, não defeito — e conta o que ficou guardado', () => {
    const d = diagnosticoCrmSync({
      ...base,
      pending: 12,
      motor: { ...MOTOR_OK, canDrain: false, flagEnabled: false, hasUrlSecret: false, hasCronSecret: false },
    });
    expect(d.gravidade).toBe('desligado');
    expect(d.acao).toContain('12');
  });

  it('tarefa automática desativada aparece como parado', () => {
    const d = diagnosticoCrmSync({
      ...base,
      motor: { ...MOTOR_OK, canDrain: false, cronJobActive: false },
    });
    expect(d.gravidade).toBe('parado');
    expect(d.titulo).toContain('tarefa automática');
  });

  it('motor pronto e fila com falha = atenção; fila limpa = ok', () => {
    expect(diagnosticoCrmSync({ ...base, failed: 2 }).gravidade).toBe('atencao');
    expect(diagnosticoCrmSync(base).gravidade).toBe('ok');
  });
});
