import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

/**
 * Saúde de envio agregada NO BANCO pela RPC `get_send_metrics`
 * (SECURITY DEFINER, guard `is_admin_or_supervisor`, janela máxima de 30 dias
 * — fora dela a RPC RECUSA com `22023`, não trunca).
 *
 * A RPC existe em produção e nenhuma tela lia: quantas mensagens saíram, quantas
 * falharam, a taxa de falha, a média de tentativas, a latência p95, os códigos
 * de erro do provedor e a quebra por conexão. Sem isso, "o WhatsApp está
 * falhando" só era visível conversa por conversa.
 */

export const JANELAS_ENVIO = { '24h': 24, '7d': 168, '30d': 720 } as const;
export type JanelaEnvio = keyof typeof JANELAS_ENVIO;

/**
 * Folga de 10 min: `p_since` é comparado com `now() - 30 dias` DENTRO da RPC,
 * então pedir exatamente 720 h pode cair do lado de fora pelo tempo de ida.
 */
const MARGEM_JANELA_MS = 10 * 60 * 1000;

/** Acima disso a tela destaca a taxa de falha como problema (5%). */
export const LIMIAR_TAXA_FALHA = 0.05;

export interface TotaisEnvio {
  sending: number;
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  total: number;
}

export interface ErroProvedor {
  error_code: string;
  count: number;
}

export interface EnvioPorConexao {
  connection_id: string | null;
  connection_name: string | null;
  total: number;
  failed: number;
}

export interface SendMetrics {
  since: string | null;
  until: string | null;
  totals: TotaisEnvio;
  /** 0..1; `failure_rate` da RPC. */
  failureRate: number;
  avgAttempts: number;
  /** p95 em ms; `null` quando nenhuma mensagem do período tem carimbo. */
  latencyP95Ms: number | null;
  topErrors: ErroProvedor[];
  byConnection: EnvioPorConexao[];
}

function inteiro(bruto: unknown): number {
  const n = typeof bruto === 'string' ? Number(bruto) : bruto;
  return typeof n === 'number' && Number.isFinite(n) ? Math.trunc(n) : 0;
}

function decimal(bruto: unknown): number {
  const n = typeof bruto === 'string' ? Number(bruto) : bruto;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
}

/** Latência ausente continua ausente: `null`, nunca 0 (que leria como instantâneo). */
function decimalOuNulo(bruto: unknown): number | null {
  const n = typeof bruto === 'string' ? Number(bruto) : bruto;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function texto(bruto: unknown): string | null {
  return typeof bruto === 'string' && bruto !== '' ? bruto : null;
}

/** Leitura defensiva do jsonb: campo que faltar não derruba o painel. */
export function mapSendMetrics(bruto: unknown): SendMetrics | null {
  if (bruto === null || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const raiz = bruto as Record<string, unknown>;
  const t = (raiz.totals && typeof raiz.totals === 'object' && !Array.isArray(raiz.totals)
    ? raiz.totals
    : {}) as Record<string, unknown>;

  const erros = Array.isArray(raiz.top_errors) ? raiz.top_errors : [];
  const conexoes = Array.isArray(raiz.by_connection) ? raiz.by_connection : [];

  return {
    since: texto(raiz.since),
    until: texto(raiz.until),
    totals: {
      sending: inteiro(t.sending),
      sent: inteiro(t.sent),
      delivered: inteiro(t.delivered),
      read: inteiro(t.read),
      failed: inteiro(t.failed),
      total: inteiro(t.total),
    },
    failureRate: decimal(raiz.failure_rate),
    avgAttempts: decimal(raiz.avg_attempts),
    latencyP95Ms: decimalOuNulo(raiz.latency_p95_ms),
    topErrors: erros
      .filter((e): e is Record<string, unknown> => e !== null && typeof e === 'object')
      .map(e => ({ error_code: texto(e.error_code) ?? 'desconhecido', count: inteiro(e.count) })),
    byConnection: conexoes
      .filter((c): c is Record<string, unknown> => c !== null && typeof c === 'object')
      .map(c => ({
        connection_id: texto(c.connection_id),
        connection_name: texto(c.connection_name),
        total: inteiro(c.total),
        failed: inteiro(c.failed),
      })),
  };
}

export function inicioDaJanela(janela: JanelaEnvio, agora: number): string {
  const horas = JANELAS_ENVIO[janela] ?? JANELAS_ENVIO['24h'];
  return new Date(agora - horas * 60 * 60 * 1000 + MARGEM_JANELA_MS).toISOString();
}

export function useSendMetrics(janela: JanelaEnvio, enabled = true) {
  const [data, setData] = useState<SendMetrics | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<Error | null>(null);

  const fetchMetrics = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      const { data: bruto, error: erro } = await supabase.rpc('get_send_metrics', {
        p_since: inicioDaJanela(janela, Date.now()),
      });
      if (erro) throw erro;
      setData(mapSendMetrics(bruto));
    } catch (e) {
      log.error('Erro ao ler as métricas de envio:', e);
      // Falha vira estado: a tela diz que não deu para ler, não finge zero envio.
      setError(e instanceof Error ? e : new Error('Falha ao carregar as métricas de envio'));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [janela, enabled]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount/janela, mesmo padrão dos painéis de admin.
    void fetchMetrics();
  }, [fetchMetrics]);

  return { data, loading, error, isError: error !== null, refetch: fetchMetrics };
}
