import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

/**
 * Resumo de sentimento agregado NO BANCO pela RPC `ai_sentiment_summary`
 * (SECURITY DEFINER, guard `is_admin_or_supervisor` interno).
 *
 * A tela de Alertas de Sentimento já lia `conversation_analyses` linha por
 * linha no navegador (`useSentimentData`), mas o que a RPC calcula e ninguém
 * mostrava: o total do período comparado com o PERÍODO ANTERIOR de mesmo
 * tamanho e a contagem de transcrições. É isso que este hook traz, sem tocar
 * na leitura existente.
 *
 * Diferença de contagem que a tela precisa declarar: a RPC soma `critico`
 * junto de `negativo` em `negativos`; o painel antigo conta só `negativo`.
 */

/** Janela aceita pela RPC: ela normaliza para 1..366 dias. */
export const SENTIMENT_SUMMARY_MIN_DAYS = 1;
export const SENTIMENT_SUMMARY_MAX_DAYS = 366;

export interface SentimentSummaryBucket {
  total: number;
  positivos: number;
  neutros: number;
  negativos: number;
  /** Média 0-100; `null` quando nenhuma análise do bloco tem nota. */
  media: number | null;
}

export interface SentimentSummary extends SentimentSummaryBucket {
  periodoDias: number;
  inicio: string | null;
  fim: string | null;
  transcricoes: number;
  /** Bloco anterior de mesmo tamanho; `null` quando não houve análise nele. */
  anterior: (SentimentSummaryBucket & { transcricoes: number }) | null;
}

function inteiro(bruto: unknown): number {
  const n = typeof bruto === 'string' ? Number(bruto) : bruto;
  return typeof n === 'number' && Number.isFinite(n) ? Math.trunc(n) : 0;
}

/** Nota ausente continua ausente: nunca vira 0 nem 50. */
function nota(bruto: unknown): number | null {
  const n = typeof bruto === 'string' ? Number(bruto) : bruto;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function texto(bruto: unknown): string | null {
  return typeof bruto === 'string' && bruto !== '' ? bruto : null;
}

function bloco(bruto: Record<string, unknown>): SentimentSummaryBucket {
  return {
    total: inteiro(bruto.total),
    positivos: inteiro(bruto.positivos),
    neutros: inteiro(bruto.neutros),
    negativos: inteiro(bruto.negativos),
    media: nota(bruto.media),
  };
}

/**
 * Leitura defensiva do jsonb: campo que faltar não derruba a tela, e
 * `anterior` ausente/nulo fica `null` (a RPC devolve `null` quando o bloco
 * anterior não teve análise) em vez de um objeto zerado que mentiria "caiu
 * 100%".
 */
export function mapSentimentSummary(bruto: unknown, diasPedidos: number): SentimentSummary | null {
  if (bruto === null || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const raiz = bruto as Record<string, unknown>;
  const ant = raiz.anterior;
  const anterior =
    ant !== null && typeof ant === 'object' && !Array.isArray(ant)
      ? { ...bloco(ant as Record<string, unknown>), transcricoes: inteiro((ant as Record<string, unknown>).transcricoes) }
      : null;

  return {
    ...bloco(raiz),
    periodoDias: inteiro(raiz.periodo_dias) || diasPedidos,
    inicio: texto(raiz.inicio),
    fim: texto(raiz.fim),
    transcricoes: inteiro(raiz.transcricoes),
    anterior,
  };
}

export function useSentimentSummary(days: number) {
  const dias = Math.min(
    Math.max(Number.isFinite(days) ? Math.trunc(days) : 30, SENTIMENT_SUMMARY_MIN_DAYS),
    SENTIMENT_SUMMARY_MAX_DAYS,
  );
  const [data, setData] = useState<SentimentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: bruto, error: erro } = await supabase.rpc('ai_sentiment_summary', { p_days: dias });
      if (erro) throw erro;
      setData(mapSentimentSummary(bruto, dias));
    } catch (e) {
      log.error('Erro ao ler o resumo de sentimento:', e);
      // Falha vira estado: a tela distingue "não deu para ler" de "sem dados".
      setError(e instanceof Error ? e : new Error('Falha ao carregar o resumo de sentimento'));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [dias]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount/period-change, mesmo padrão do painel de sentimento.
    void fetchSummary();
  }, [fetchSummary]);

  return { data, loading, error, isError: error !== null, dias, refetch: fetchSummary };
}
