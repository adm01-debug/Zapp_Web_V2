import { useCallback, useEffect, useRef, useState } from 'react';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/integrations/supabase/client';
import { getLogger } from '@/lib/logger';
import { useNetworkStatus } from './useNetworkStatus';

const log = getLogger('SupabaseConnectivity');

/**
 * Sonda periódica de disponibilidade do backend Supabase.
 *
 * Complementa o `useNetworkStatus` (que só enxerga `navigator.onLine`): cobre o
 * caso em que a internet do usuário funciona mas o backend Supabase está
 * inacessível. A sonda é leve — um GET `no-cors`, sem cabeçalhos próprios e sem
 * preflight de CORS, no endpoint de saúde do PRÓPRIO projeto (`auth/v1/health`)
 * — e NÃO passa por Edge Function nem consulta tabela: a Edge `health` da V2
 * consulta `whatsapp_connections` a cada chamada (carga e falso negativo) e o
 * `connection-health-check` é job de cron/admin que chama a Evolution API e
 * grava no banco, os dois incompatíveis com uma sonda de navegador a cada 60 s.
 * `auth.getSession()` também não serve de sonda: lê a sessão local e fica cego
 * com o backend fora.
 *
 * Estados da sonda (o `checking` é só o instante antes da primeira resposta):
 *  - `checking`  → primeira sonda ainda não respondeu;
 *  - `online`    → conectado: backend respondeu (latência dentro do limite);
 *  - `degraded`  → instável: backend respondeu devagar OU falhou uma/duas vezes;
 *  - `offline`   → sem conexão: navegador offline (sem sondar) OU backend
 *                  inacessível após `CONNECTIVITY_FAILURES_BEFORE_OFFLINE`
 *                  falhas seguidas.
 *
 * O ciclo é um heartbeat de `CONNECTIVITY_BASE_INTERVAL_MS` (60 s) que pausa com
 * a aba oculta (`visibilitychange`) e com o navegador offline, e retoma ao
 * voltar; cada tentativa falha agenda a próxima com recuo exponencial (dobra o
 * intervalo, respeitando o teto de `CONNECTIVITY_MAX_INTERVAL_MS`). Qualquer
 * resposta HTTP — inclusive opaca, 4xx ou 5xx — prova que a infraestrutura
 * respondeu; só falha de rede/DNS/timeout marca o backend como inacessível.
 *
 * Uso:
 * ```tsx
 * const { status, isDegraded, isOffline, retryNow } = useSupabaseConnectivity();
 * ```
 */

export type SupabaseConnectivityStatus = 'checking' | 'online' | 'degraded' | 'offline';

export interface UseSupabaseConnectivityResult {
  status: SupabaseConnectivityStatus;
  /** true quando o backend respondeu normalmente. */
  isOnline: boolean;
  /** true quando o backend respondeu devagar ou falhou (ainda não offline). */
  isDegraded: boolean;
  /** true quando o navegador está offline ou o backend está inacessível. */
  isOffline: boolean;
  /** true enquanto a primeira sonda do ciclo não respondeu. */
  isChecking: boolean;
  /** Timestamp da última sonda concluída (ms), ou null antes da primeira. */
  lastCheckedAt: number | null;
  /** Latência da última sonda (ms), ou null antes da primeira. */
  latencyMs: number | null;
  /** Falhas consecutivas desde o último sucesso. */
  consecutiveFailures: number;
  /** Força uma sonda imediata (botão "Tentar agora"). */
  retryNow: () => void;
}

interface ConnectivityState {
  status: SupabaseConnectivityStatus;
  lastCheckedAt: number | null;
  latencyMs: number | null;
  consecutiveFailures: number;
}

/** Heartbeat entre sondas com o backend saudável (60 s — paridade do V3). */
export const CONNECTIVITY_BASE_INTERVAL_MS = 60_000;
/** Teto do recuo exponencial entre tentativas após falha. */
export const CONNECTIVITY_MAX_INTERVAL_MS = 300_000;
/** Timeout de cada sonda: sem resposta nesse prazo = backend inacessível. */
export const CONNECTIVITY_PROBE_TIMEOUT_MS = 6_000;
/** Latência acima disso marca `degraded` mesmo com resposta. */
export const CONNECTIVITY_DEGRADED_LATENCY_MS = 2_000;
/** Falhas consecutivas antes de declarar `offline` (backend inacessível). */
export const CONNECTIVITY_FAILURES_BEFORE_OFFLINE = 3;
/**
 * Caminho de saúde do projeto (GoTrue). Não é Edge Function nem tabela: o Kong
 * responde por ele mesmo com o backend fora de pé.
 */
export const CONNECTIVITY_HEALTH_PATH = '/auth/v1/health';

/**
 * URL sondada: o endpoint de saúde do próprio projeto Supabase, com a chave
 * pública (`anon`) na QUERY STRING.
 *
 * Sem a chave, o gateway (Kong) do Supabase Cloud responde 401 a
 * `/auth/v1/health` — a sonda "funcionava" (401 também prova que o backend
 * respondeu), mas cada batida virava um `Failed to load resource: 401` no
 * console de produção. A chave vai na query (o Kong aceita `?apikey=`) e NÃO
 * em cabeçalho: um cabeçalho próprio tiraria o GET do grupo "simples" e
 * obrigaria um preflight de CORS a cada sonda. A `anon` é pública por design
 * (já vai no bundle, ver `@/integrations/supabase/client`).
 */
export function connectivityProbeUrl(
  baseUrl: string = SUPABASE_URL,
  anonKey: string | undefined = SUPABASE_ANON_KEY,
): string {
  const url = `${baseUrl.replace(/\/+$/, '')}${CONNECTIVITY_HEALTH_PATH}`;
  return anonKey ? `${url}?apikey=${encodeURIComponent(anonKey)}` : url;
}

/** Delay da próxima tentativa: dobra por falha, limitado ao teto. */
export function nextBackoffDelay(failures: number): number {
  const safe = Math.max(1, Math.trunc(failures));
  return Math.min(CONNECTIVITY_BASE_INTERVAL_MS * 2 ** safe, CONNECTIVITY_MAX_INTERVAL_MS);
}

/**
 * Uma sonda no backend. Devolve `reachable` = o servidor respondeu algo.
 *
 * `mode: 'no-cors'`: GET simples, sem cabeçalhos próprios (e sem preflight), de
 * propósito — a resposta é opaca e não dá para ler status nem corpo, o que não
 * importa aqui: o que se mede é a PROMESSA do fetch. Se resolveu, rede, DNS e
 * Kong responderam, inclusive 4xx/5xx. Só a REJEIÇÃO (falha de rede, DNS,
 * conexão recusada ou o `AbortError` do timeout) significa "nada respondeu".
 */
async function probeBackend(): Promise<{ reachable: boolean; latencyMs: number }> {
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CONNECTIVITY_PROBE_TIMEOUT_MS);
  try {
    await fetch(connectivityProbeUrl(), {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    return { reachable: true, latencyMs: Date.now() - started };
  } catch {
    return { reachable: false, latencyMs: Date.now() - started };
  } finally {
    clearTimeout(timeout);
  }
}

export function useSupabaseConnectivity(): UseSupabaseConnectivityResult {
  const { isOnline: browserOnline } = useNetworkStatus();

  const [state, setState] = useState<ConnectivityState>({
    status: 'checking',
    lastCheckedAt: null,
    latencyMs: null,
    consecutiveFailures: 0,
  });

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const browserOnlineRef = useRef(browserOnline);
  /** Geração da sonda em curso; incrementar invalida respostas obsoletas. */
  const inFlightRef = useRef<number | null>(null);
  const generationRef = useRef(0);
  const failuresRef = useRef(0);
  /** Fim da última sonda: a volta da aba só sonda de novo se o heartbeat já venceu. */
  const lastProbeAtRef = useRef<number | null>(null);
  const runProbeRef = useRef<() => void>(() => {});

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const commit = useCallback((next: Partial<ConnectivityState>) => {
    if (!mountedRef.current) return;
    setState((prev) => ({ ...prev, ...next }));
  }, []);

  /** Agenda a próxima sonda (nada em background com a aba oculta). */
  const schedule = useCallback(
    (delay: number) => {
      clearTimer();
      if (!mountedRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      timerRef.current = setTimeout(() => {
        runProbeRef.current();
      }, delay);
    },
    [clearTimer],
  );

  const runProbe = useCallback(async () => {
    if (!mountedRef.current) return;
    if (inFlightRef.current !== null) return;
    // Aba oculta: o ciclo fica parado até o usuário voltar.
    if (typeof document !== 'undefined' && document.hidden) return;
    // Navegador offline: não sonda; aguarda o evento `online`.
    if (!browserOnlineRef.current) {
      failuresRef.current = 0;
      commit({ status: 'offline', consecutiveFailures: 0 });
      return;
    }

    const generation = ++generationRef.current;
    inFlightRef.current = generation;

    let reachable = false;
    let latencyMs = 0;
    try {
      const result = await probeBackend();
      reachable = result.reachable;
      latencyMs = result.latencyMs;
    } finally {
      if (inFlightRef.current === generation) inFlightRef.current = null;
    }

    // Resposta obsoleta (desmontou, aba oculta, offline ou retry no meio): descarta.
    if (!mountedRef.current || generation !== generationRef.current) return;

    const checkedAt = Date.now();
    lastProbeAtRef.current = checkedAt;
    if (reachable) {
      failuresRef.current = 0;
      const status: SupabaseConnectivityStatus =
        latencyMs > CONNECTIVITY_DEGRADED_LATENCY_MS ? 'degraded' : 'online';
      log.info(`Backend Supabase alcançável em ${latencyMs}ms (${status})`);
      commit({ status, latencyMs, lastCheckedAt: checkedAt, consecutiveFailures: 0 });
      schedule(CONNECTIVITY_BASE_INTERVAL_MS);
      return;
    }

    failuresRef.current += 1;
    const failures = failuresRef.current;
    const status: SupabaseConnectivityStatus =
      failures >= CONNECTIVITY_FAILURES_BEFORE_OFFLINE ? 'offline' : 'degraded';
    log.warn(`Backend Supabase inacessível (falha ${failures}, ${status})`);
    commit({ status, latencyMs, lastCheckedAt: checkedAt, consecutiveFailures: failures });
    schedule(nextBackoffDelay(failures));
  }, [commit, schedule]);

  // Mantém a referência da sonda viva para os agendamentos.
  useEffect(() => {
    runProbeRef.current = () => {
      void runProbe();
    };
  }, [runProbe]);

  // Navegador online/offline: reage sem esperar a próxima sonda agendada.
  useEffect(() => {
    browserOnlineRef.current = browserOnline;
    if (!browserOnline) {
      generationRef.current += 1; // invalida sonda em voo
      failuresRef.current = 0;
      clearTimer();
      commit({ status: 'offline', consecutiveFailures: 0 });
      return;
    }
    failuresRef.current = 0;
    runProbeRef.current();
  }, [browserOnline, clearTimer, commit]);

  // Aba oculta pausa o ciclo; ao voltar, sonda na hora se o heartbeat venceu (ou se a última
  // sonda falhou) e, senão, só retoma o que falta dele.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      if (document.hidden) {
        clearTimer();
        return;
      }
      const falta = lastProbeAtRef.current === null
        ? 0
        : lastProbeAtRef.current + CONNECTIVITY_BASE_INTERVAL_MS - Date.now();
      if (falta > 0 && failuresRef.current === 0) schedule(falta);
      else runProbeRef.current();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [clearTimer, schedule]);

  // Limpeza ao desmontar: para o timer e descarta respostas em voo.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      inFlightRef.current = null;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const retryNow = useCallback(() => {
    generationRef.current += 1; // invalida sonda em voo
    inFlightRef.current = null; // libera a nova sonda
    failuresRef.current = 0;
    clearTimer();
    runProbeRef.current();
  }, [clearTimer]);

  return {
    status: state.status,
    isOnline: state.status === 'online',
    isDegraded: state.status === 'degraded',
    isOffline: state.status === 'offline',
    isChecking: state.status === 'checking',
    lastCheckedAt: state.lastCheckedAt,
    latencyMs: state.latencyMs,
    consecutiveFailures: state.consecutiveFailures,
    retryNow,
  };
}
