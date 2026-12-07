import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

/**
 * Saúde do sistema — edges `status`, `health` e `metrics`, que existiam deployadas e
 * SEM NENHUMA TELA: `grep -rn "invoke('health'\|invoke('status'\|invoke('metrics'" src/`
 * não achava nada, então ninguém dentro do produto conseguia ver se o backend estava
 * de pé nem os contadores das últimas 24 h.
 *
 * As três ficam atrás de `authorizeObservability`
 * (supabase/functions/_shared/observability.ts:182): `x-cron-secret` OU JWT de
 * admin/supervisor. Pela tela vai o JWT do usuário logado; agente comum recebe 403.
 *
 * Contratos reais:
 *  - `status`  → 200 `{status:'ok', service, version, time, requestId}` (não toca banco).
 *  - `health`  → 200 `{status:'healthy', checks:{database:{status:'up',latency_ms}}}`
 *                ou 503 com `unhealthy`/`down`. 503 é DADO (banco fora), não erro de tela.
 *  - `metrics` → texto Prometheus (`text/plain; version=0.0.4`), 200; em falha de leitura
 *                devolve 503 com `zapp_edge_up 0`.
 */
export type EstadoEdge = 'ok' | 'fora' | 'negado' | 'erro';

export interface StatusEdge {
  estado: EstadoEdge;
  servico: string | null;
  versao: string | null;
  horaDoServidor: string | null;
  detalhe: string | null;
}

export interface SaudeEdge {
  estado: EstadoEdge;
  /** 'up' | 'down' conforme a edge; `null` quando não deu para saber. */
  banco: 'up' | 'down' | null;
  latenciaMs: number | null;
  detalhe: string | null;
}

export interface MetricasEdge {
  estado: EstadoEdge;
  /** `zapp_edge_up`: 1 = expositor de pé. */
  expositorDePe: boolean | null;
  webhookRateLimit24h: number | null;
  eventosRateLimit24h: number | null;
  consultasTelemetria24h: number | null;
  detalhe: string | null;
}

/** Texto de recusa por status HTTP; a edge responde 401/403 sem corpo útil. */
export function mensagemDeRecusa(status: number | undefined): string {
  if (status === 403) return 'Só administrador ou supervisor pode ver a saúde do sistema.';
  if (status === 401) return 'Sua sessão expirou. Entre de novo para ver a saúde do sistema.';
  return 'O servidor não respondeu a esta checagem. Tente de novo em instantes.';
}

function statusHttp(causa: unknown): number | undefined {
  const ctx = (causa as { context?: { status?: unknown } } | null)?.context;
  return typeof ctx?.status === 'number' ? ctx.status : undefined;
}

/**
 * Lê o texto no formato de exposição do Prometheus (`nome valor` por linha, `#` é
 * comentário) e devolve o valor da amostra sem rótulo. Linha fora do formato é
 * ignorada; métrica ausente volta `null` (nunca 0 inventado).
 */
export function lerAmostraPrometheus(texto: string, nome: string): number | null {
  if (typeof texto !== 'string') return null;
  for (const linha of texto.split('\n')) {
    const limpa = linha.trim();
    if (limpa === '' || limpa.startsWith('#')) continue;
    const casou = limpa.match(/^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{[^}]*\})?\s+(-?[0-9.eE+]+)$/);
    if (!casou || casou[1] !== nome) continue;
    const valor = Number(casou[2]);
    return Number.isFinite(valor) ? valor : null;
  }
  return null;
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.length > 0 ? valor : null;
}

/** Corpo do erro da edge (503 do `health` traz JSON com o estado real do banco). */
async function corpoDoErro(causa: unknown): Promise<unknown> {
  const resposta = (causa as { context?: unknown } | null)?.context;
  if (!resposta || typeof (resposta as Response).json !== 'function') return null;
  try {
    return await (resposta as Response).clone().json();
  } catch {
    return null;
  }
}

async function buscarStatus(): Promise<StatusEdge> {
  const { data, error } = await supabase.functions.invoke('status');
  if (error) {
    const http = statusHttp(error);
    log.warn('Edge status recusada ou fora', { http });
    return {
      estado: http === 401 || http === 403 ? 'negado' : 'erro',
      servico: null,
      versao: null,
      horaDoServidor: null,
      detalhe: mensagemDeRecusa(http),
    };
  }
  const corpo = (data ?? {}) as Record<string, unknown>;
  if (corpo.status !== 'ok') {
    return { estado: 'erro', servico: null, versao: null, horaDoServidor: null, detalhe: 'A função respondeu fora do formato esperado.' };
  }
  return {
    estado: 'ok',
    servico: texto(corpo.service),
    versao: texto(corpo.version),
    horaDoServidor: texto(corpo.time),
    detalhe: null,
  };
}

async function buscarSaude(): Promise<SaudeEdge> {
  const { data, error } = await supabase.functions.invoke('health');
  if (error) {
    const http = statusHttp(error);
    if (http === 503) {
      // 503 é a resposta prevista para banco indisponível: é informação, não falha da tela.
      const corpo = (await corpoDoErro(error)) as { checks?: { database?: { latency_ms?: unknown } } } | null;
      const latencia = Number(corpo?.checks?.database?.latency_ms);
      return {
        estado: 'fora',
        banco: 'down',
        latenciaMs: Number.isFinite(latencia) ? latencia : null,
        detalhe: 'O banco de dados não respondeu à checagem.',
      };
    }
    log.warn('Edge health recusada ou com erro', { http });
    return {
      estado: http === 401 || http === 403 ? 'negado' : 'erro',
      banco: null,
      latenciaMs: null,
      detalhe: mensagemDeRecusa(http),
    };
  }
  const corpo = (data ?? {}) as { status?: unknown; checks?: { database?: { status?: unknown; latency_ms?: unknown } } };
  if (corpo.status !== 'healthy') {
    return { estado: 'erro', banco: null, latenciaMs: null, detalhe: 'A função respondeu fora do formato esperado.' };
  }
  const latencia = Number(corpo.checks?.database?.latency_ms);
  return {
    estado: 'ok',
    banco: corpo.checks?.database?.status === 'up' ? 'up' : 'down',
    latenciaMs: Number.isFinite(latencia) ? latencia : null,
    detalhe: null,
  };
}

async function buscarMetricas(): Promise<MetricasEdge> {
  const { data, error } = await supabase.functions.invoke('metrics');
  if (error) {
    const http = statusHttp(error);
    if (http === 503) {
      return {
        estado: 'fora',
        expositorDePe: false,
        webhookRateLimit24h: null,
        eventosRateLimit24h: null,
        consultasTelemetria24h: null,
        detalhe: 'O expositor de contadores respondeu que está fora (zapp_edge_up 0).',
      };
    }
    log.warn('Edge metrics recusada ou com erro', { http });
    return {
      estado: http === 401 || http === 403 ? 'negado' : 'erro',
      expositorDePe: null,
      webhookRateLimit24h: null,
      eventosRateLimit24h: null,
      consultasTelemetria24h: null,
      detalhe: mensagemDeRecusa(http),
    };
  }
  // `metrics` devolve text/plain, então o cliente entrega string, não objeto.
  const corpo = typeof data === 'string' ? data : '';
  const dePe = lerAmostraPrometheus(corpo, 'zapp_edge_up');
  if (dePe === null) {
    return {
      estado: 'erro',
      expositorDePe: null,
      webhookRateLimit24h: null,
      eventosRateLimit24h: null,
      consultasTelemetria24h: null,
      detalhe: 'A função respondeu fora do formato de métricas esperado.',
    };
  }
  return {
    estado: dePe === 1 ? 'ok' : 'fora',
    expositorDePe: dePe === 1,
    webhookRateLimit24h: lerAmostraPrometheus(corpo, 'zapp_webhook_rate_limit_rows_24h'),
    eventosRateLimit24h: lerAmostraPrometheus(corpo, 'zapp_rate_limit_events_24h'),
    consultasTelemetria24h: lerAmostraPrometheus(corpo, 'zapp_query_telemetry_events_24h'),
    detalhe: null,
  };
}

/** As três checagens são independentes: uma recusada não apaga as outras. */
export function useSaudeSistema() {
  const status = useQuery({ queryKey: ['saude-sistema', 'status'], queryFn: buscarStatus, staleTime: 15_000, retry: false });
  const saude = useQuery({ queryKey: ['saude-sistema', 'health'], queryFn: buscarSaude, staleTime: 15_000, retry: false });
  const metricas = useQuery({ queryKey: ['saude-sistema', 'metrics'], queryFn: buscarMetricas, staleTime: 15_000, retry: false });

  return {
    status: status.data ?? null,
    saude: saude.data ?? null,
    metricas: metricas.data ?? null,
    carregando: status.isLoading || saude.isLoading || metricas.isLoading,
    atualizando: status.isFetching || saude.isFetching || metricas.isFetching,
    atualizar: () => Promise.all([status.refetch(), saude.refetch(), metricas.refetch()]),
  };
}
