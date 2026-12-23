import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

/** Janelas que a RPC aceita; qualquer outra volta `22023` do banco. */
export type AuthEventWindow = '24h' | '7d';

/** Linha crua de `instance_auth_event_series`: um balde de tempo por instância. */
export interface InstanceAuthEventRow {
  bucket: string;
  instance: string;
  auth_failures: number;
  disconnected: number;
  errors: number;
  total: number;
}

export interface InstanceAuthBucket {
  bucket: string;
  authFailures: number;
  disconnected: number;
  errors: number;
  total: number;
}

export interface InstanceAuthSummary {
  instance: string;
  /** Checks com `status = 'no_credentials'` — a instância perdeu a credencial. */
  authFailures: number;
  /** Checks com `status = 'disconnected'`. */
  disconnected: number;
  /** Checks com `status` em (`error`, `timeout`). */
  errors: number;
  /** TODOS os checks do período, inclusive `healthy` e `degraded`. */
  total: number;
  /**
   * `total` menos os três contadores. É o que sobra de `healthy`/`degraded` — sem
   * este número a tela mostraria "0 falhas" e esconderia que a instância passou o
   * período degradada (a RPC não separa `healthy` de `degraded`).
   */
  outros: number;
  /** Balde mais recente com ao menos uma falha de autenticação; `null` se não houve. */
  lastAuthFailureAt: string | null;
  /** Série na ordem do servidor (mais antigo primeiro). */
  buckets: InstanceAuthBucket[];
}

export const INSTANCE_AUTH_EVENTS_KEY = 'instance-auth-events';

/** RPC que ainda não está em `types.ts` (a migration é de outra trilha). */
type InstanceAuthEventSeriesRpc = (
  name: string,
  args: Record<string, unknown>
) => Promise<{ data: unknown; error: { message: string; code?: string } | null }>;

/** Agrupa os baldes por instância e soma o período. */
export function resumirEventosDeAuth(linhas: InstanceAuthEventRow[]): InstanceAuthSummary[] {
  const porInstancia = new Map<string, InstanceAuthSummary>();

  for (const linha of linhas) {
    const instancia = linha.instance ?? '';
    if (!instancia) continue;
    const authFailures = linha.auth_failures ?? 0;
    const disconnected = linha.disconnected ?? 0;
    const errors = linha.errors ?? 0;
    const total = linha.total ?? 0;

    const atual = porInstancia.get(instancia) ?? {
      instance: instancia,
      authFailures: 0,
      disconnected: 0,
      errors: 0,
      total: 0,
      outros: 0,
      lastAuthFailureAt: null,
      buckets: [],
    };

    atual.authFailures += authFailures;
    atual.disconnected += disconnected;
    atual.errors += errors;
    atual.total += total;
    atual.buckets.push({ bucket: linha.bucket, authFailures, disconnected, errors, total });
    if (authFailures > 0) {
      // O servidor devolve em ordem crescente; o último que entra é o mais recente.
      if (!atual.lastAuthFailureAt || atual.lastAuthFailureAt < linha.bucket) {
        atual.lastAuthFailureAt = linha.bucket;
      }
    }
    porInstancia.set(instancia, atual);
  }

  const resumos = Array.from(porInstancia.values());
  for (const resumo of resumos) {
    resumo.outros = Math.max(0, resumo.total - resumo.authFailures - resumo.disconnected - resumo.errors);
  }
  // Quem está pior primeiro: falha de credencial, depois queda, depois erro.
  return resumos.sort(
    (a, b) =>
      b.authFailures - a.authFailures ||
      b.disconnected - a.disconnected ||
      b.errors - a.errors ||
      a.instance.localeCompare(b.instance),
  );
}

/**
 * Falhas de autenticação, quedas e erros por instância, contados NO BANCO.
 *
 * `instance_auth_event_series(p_window)` (STABLE SECURITY DEFINER, exige
 * admin/supervisor) agrupa `connection_health_logs` em baldes de 1 h (janela de
 * 24 h) ou de 1 dia (7 d) e já separa `no_credentials`, `disconnected` e
 * (`error`|`timeout`). Nenhuma tela chamava: o Monitoramento só baixava log cru
 * limitado (`HEALTH_LOGS_LIMIT`) e contava no navegador, então a janela de 7 dias
 * não existia na tela — e é nela que se vê a instância que cai toda madrugada.
 */
export function useInstanceAuthEvents(janelaInicial: AuthEventWindow = '24h') {
  const [janela, setJanela] = useState<AuthEventWindow>(janelaInicial);

  const { data, isLoading, isFetching, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: [INSTANCE_AUTH_EVENTS_KEY, janela],
    queryFn: async (): Promise<InstanceAuthEventRow[]> => {
      const rpc = (supabase as unknown as { rpc: InstanceAuthEventSeriesRpc }).rpc.bind(supabase);
      const { data: linhas, error: erroRpc } = await rpc('instance_auth_event_series', {
        p_window: janela,
      });
      if (erroRpc) throw erroRpc;
      return (linhas ?? []) as InstanceAuthEventRow[];
    },
    staleTime: 60_000,
  });

  const summaries = useMemo(() => resumirEventosDeAuth(data ?? []), [data]);

  return {
    summaries,
    janela,
    setJanela,
    isLoading,
    isFetching,
    /** Mensagem pronta para a tela; erro de RLS não vaza texto cru do Postgres. */
    errorMessage: error
      ? isAccessDeniedError(error)
        ? describeAccessError(error)
        : 'Não foi possível ler os eventos de autenticação. Tente novamente.'
      : null,
    lastUpdated: dataUpdatedAt ? new Date(dataUpdatedAt) : null,
    refetch,
  };
}
