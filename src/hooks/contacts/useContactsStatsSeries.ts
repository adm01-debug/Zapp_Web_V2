import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

/**
 * Séries da base de contatos calculadas no SERVIDOR pela RPC
 * `contacts_stats_series(p_include_legacy)`.
 *
 * A RPC é `STABLE SECURITY DEFINER` e aplica a visibilidade de cada usuário
 * (`get_visible_agent_ids` + `can_edit_contact`), então cada um vê o total da SUA base —
 * não o banco inteiro. Nenhuma tela a chamava: os números de contatos eram todos
 * calculados no navegador sobre a página carregada, e por isso só falavam da página.
 */
export interface ContactsStatsSeries {
  /** Empresas distintas (por nome normalizado) na base visível. */
  empresasDistintas: number;
  /** Novos contatos em 7 blocos de ~4 dias dentro dos últimos 30 dias, do mais antigo ao mais recente. */
  novosPorBloco30d: number[];
  /** Total acumulado de contatos ao fim de cada uma das últimas 12 semanas. */
  totalAcumulado12s: number[];
  /** Empresas distintas acumuladas ao fim de cada uma das últimas 12 semanas. */
  empresasAcumulado12s: number[];
  /** Fornecedores cadastrados em cada uma das últimas 12 semanas (não acumulado). */
  fornecedoresPorSemana12: number[];
}

function inteiro(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

/** `jsonb_agg` devolve `null` quando não há linha: isso é série vazia, nunca `[0]`. */
function serie(valor: unknown): number[] {
  return Array.isArray(valor) ? valor.map(inteiro) : [];
}

export function mapContactsStatsSeries(raw: unknown): ContactsStatsSeries {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    empresasDistintas: inteiro(o.empresas_distinct),
    novosPorBloco30d: serie(o.series_novos_daily_30),
    totalAcumulado12s: serie(o.series_total_cumulative_12w),
    empresasAcumulado12s: serie(o.series_empresas_cumulative_12w),
    fornecedoresPorSemana12: serie(o.series_fornecedores_weekly_12),
  };
}

async function fetchStatsSeries(incluirLegado: boolean): Promise<ContactsStatsSeries> {
  const { data, error } = await supabase.rpc('contacts_stats_series', {
    p_include_legacy: incluirLegado,
  });
  if (error) throw new Error(describeAccessError(error));
  return mapContactsStatsSeries(data);
}

/**
 * Séries da base visível. `incluirLegado` repassa `p_include_legacy`: com `false` a RPC
 * descarta número fora do formato e contato marcado como legado (`is_lid_legacy`), que é
 * o que a tela de contatos mostra por padrão.
 */
export function useContactsStatsSeries(incluirLegado: boolean) {
  const query = useQuery<ContactsStatsSeries, Error>({
    queryKey: ['contacts-stats-series', incluirLegado],
    queryFn: () => fetchStatsSeries(incluirLegado),
    staleTime: 5 * 60 * 1000,
  });

  return {
    series: query.data ?? null,
    loading: query.isLoading,
    isError: query.isError,
    erro: query.error instanceof Error ? query.error.message : null,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
  };
}
