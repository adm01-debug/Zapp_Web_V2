import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  mapServerInsights,
  type TalkXServerInsightsPayload,
} from '@/components/talkx/tracking/talkxServerInsights';

/**
 * Recomendações do Talk X medidas NO SERVIDOR (`talkx_insights`).
 *
 * A RPC existia no banco sem nenhum chamador: a tela calculava recomendação no
 * navegador, com limite de amostra. Aqui o período da tela vai inteiro para o banco,
 * que aplica as quatro regras e devolve a amostra de cada uma.
 */
/**
 * `talkx_insights` existe no banco (EXECUTE para `authenticated`) mas ainda não está no
 * `types.ts` gerado — esse arquivo é artefato de sincronização e tem PR própria. O cast
 * é só do NOME da RPC: o formato da resposta continua conferido por `mapServerInsights`.
 * Mesmo padrão de `useUnconfirmedMessages.ts:123`.
 */
type ChamadaRpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: Error | null }>;

async function fetchServerInsights(from: Date, to: Date): Promise<TalkXServerInsightsPayload> {
  const { data, error } = await (supabase.rpc as unknown as ChamadaRpc)('talkx_insights', {
    p_from: from.toISOString(),
    p_to: to.toISOString(),
  });

  // O erro sobe cru de propósito: quem decide a tela é o `TalkXQueryBoundary`, e ele
  // separa recusa (`42501`, que não se resolve tentando de novo) de falha de leitura
  // pelo `code` do PostgREST. Traduzir aqui apagaria essa distinção.
  if (error) throw error;
  return mapServerInsights(data);
}

export function useTalkXServerInsights(from: Date, to: Date) {
  const desde = from.toISOString();
  const ate = to.toISOString();

  return useQuery<TalkXServerInsightsPayload, Error>({
    queryKey: ['talkx-server-insights', desde, ate],
    queryFn: () => fetchServerInsights(from, to),
    staleTime: 5 * 60 * 1000,
  });
}
