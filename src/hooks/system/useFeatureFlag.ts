import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';

export interface FeatureFlag {
  key: string;
  enabled: boolean;
  description: string | null;
  updated_at: string;
}

export const FEATURE_FLAGS_QUERY_KEY = ['feature-flags'] as const;
/** Chaves que o BANCO considera ligadas para ESTE usuário (`evaluate_feature_flags`). */
export const EVALUATED_FEATURE_FLAGS_QUERY_KEY = ['feature-flags-evaluated'] as const;

// Uma unica query compartilhada por todos os consumidores (mesmo padrao de useUserRole):
// N chamadas a useFeatureFlag() custam 1 fetch, revalidado a cada 5 min.
export function useFeatureFlags(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: FEATURE_FLAGS_QUERY_KEY,
    queryFn: async (): Promise<FeatureFlag[]> => {
      const { data, error } = await supabase
        .from('feature_flags')
        .select('key, enabled, description, updated_at')
        .order('key');
      if (error) throw error;
      return (data ?? []) as FeatureFlag[];
    },
    enabled: !!user && enabled,
    staleTime: 5 * 60 * 1000,
    // Sessao longa recebe mudanca de flag sem reload.
    refetchInterval: 5 * 60 * 1000,
  });
}

/** RPC que ainda não está em `types.ts` (a migration é de outra trilha). */
type EvaluateFeatureFlagsRpc = (
  name: string
) => Promise<{ data: unknown; error: { message: string } | null }>;

/**
 * Chaves ligadas PARA O USUÁRIO DA SESSÃO, resolvidas no banco.
 *
 * A leitura da tabela acima não serve sozinha por dois motivos, os dois medidos
 * em produção:
 *
 * 1. `feature_flags` tem RLS com uma única policy de SELECT
 *    (`feature_flags_select_admin_supervisor` = `is_admin_or_supervisor(auth.uid())`).
 *    Para um atendente a consulta volta VAZIA e SEM ERRO — então toda chave caía
 *    no `fallback` e flags ligadas (`inbox.talk-me`, `crm.integration`,
 *    `inbox.status-fsm`) chegavam desligadas a quem mais usa o produto.
 * 2. A tabela tem `allowed_roles`, `allowed_user_ids`, `blocked_user_ids`,
 *    `rollout_percentage` e `expires_at`, e nada disso era lido: `enabled` sozinho
 *    ligava a chave para todos.
 *
 * `evaluate_feature_flags()` (SECURITY DEFINER, EXECUTE para `authenticated`)
 * aplica as cinco regras com a identidade de quem chama e devolve só as chaves
 * ligadas para ele — inclusive o sorteio estável do rollout.
 */
export function useEvaluatedFeatureFlags() {
  const { user } = useAuth();
  return useQuery({
    queryKey: EVALUATED_FEATURE_FLAGS_QUERY_KEY,
    queryFn: async (): Promise<string[]> => {
      const rpc = (supabase as unknown as { rpc: EvaluateFeatureFlagsRpc }).rpc.bind(supabase);
      const { data, error } = await rpc('evaluate_feature_flags');
      if (error) throw new Error(error.message);
      return (data ?? []) as string[];
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
}

// fallback vale enquanto a query carrega ou falha: a flag nunca "pisca" para o
// estado oposto ao que o codigo chamador considera seguro.
export function useFeatureFlag(key: string, fallback = false): boolean {
  const { data: ligadas, isError: erroAvaliacao } = useEvaluatedFeatureFlags();
  // Com a avaliação respondida e padrão desligado, a tabela não muda o resultado: chave fora
  // da lista é `false` com ou sem linha visível. Só consulta quando ela pode decidir algo.
  const { data, isError } = useFeatureFlags(fallback || erroAvaliacao);
  const linha = !isError && data ? data.find((f) => f.key === key) : undefined;

  if (ligadas && !erroAvaliacao) {
    if (ligadas.includes(key)) return true;
    // Chave que o usuário VÊ na tabela e que a avaliação não ligou: desligada de
    // propósito (ou fora do rollout / expirada). Não pode virar `fallback`, senão
    // um desligamento explícito reapareceria ligado em quem usa `fallback = true`.
    if (linha) return false;
    // Sem linha visível (chave que ainda não existe, ou tabela barrada pelo RLS):
    // mesmo contrato de antes — quem chama decide o padrão.
    return fallback;
  }
  // Avaliação indisponível (carregando ou com erro): comportamento anterior, para
  // não derrubar quem já lia a tabela.
  if (isError || !data) return fallback;
  return linha ? linha.enabled : fallback;
}
