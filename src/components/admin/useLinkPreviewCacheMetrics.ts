import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabaseHelpers';

/**
 * Uma execução do cron que limpa `link_preview_cache` (ver
 * `link_preview_cache_metrics_pkey`). `remaining_count` crescendo sem nunca
 * cair é o sinal de vazamento: o job está rodando, mas não está limpando.
 */
export interface LinkPreviewCacheMetric {
  id: string;
  ran_at: string;
  deleted_count: number;
  remaining_count: number;
  table_size_bytes: number;
  duration_ms: number;
}

export const CHAVE_LINK_PREVIEW_CACHE_METRICS = ['admin-link-preview-cache-metrics'] as const;

// Janela de 7 execuções diárias: suficiente para ver uma tendência sem
// carregar o histórico inteiro de 168 linhas a cada abertura da aba.
const JANELA_EXECUCOES = 7;

const MENSAGEM_ERRO = 'Não foi possível consultar as métricas do cache de preview de link. Tente novamente.';

export function useLinkPreviewCacheMetrics() {
  const { data, error, isLoading } = useQuery({
    queryKey: CHAVE_LINK_PREVIEW_CACHE_METRICS,
    queryFn: async (): Promise<LinkPreviewCacheMetric[]> => {
      const { data: linhas, error: erroConsulta } = await supabase
        .from('link_preview_cache_metrics')
        .select('id, ran_at, deleted_count, remaining_count, table_size_bytes, duration_ms')
        .order('ran_at', { ascending: false })
        .limit(JANELA_EXECUCOES);
      if (erroConsulta) throw erroConsulta;
      return (linhas ?? []) as LinkPreviewCacheMetric[];
    },
    staleTime: 30_000,
  });

  const historico = data ?? [];
  // Crescimento constante (sem nenhuma queda) ao longo da janela, com o cache
  // nunca zerado: sinal de vazamento, não de pico pontual de uso.
  const vazamento =
    historico.length === JANELA_EXECUCOES &&
    historico.every((linha) => linha.remaining_count > 0) &&
    historico.every((linha, i) => i === 0 || linha.remaining_count <= historico[i - 1].remaining_count);

  return {
    ultima: historico[0] ?? null,
    historico,
    vazamento,
    carregando: isLoading,
    erro: error ? MENSAGEM_ERRO : null,
  };
}
