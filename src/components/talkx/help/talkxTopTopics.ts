/**
 * N-135 — ranking dos artigos de ajuda mais vistos.
 *
 * A RPC `talkx_help_top_topics` soma as visualizacoes de todos (`SECURITY
 * DEFINER` sobre `talkx_help_views`) e devolve so `article_id` e contagens:
 * nunca `user_id`, nunca nome. Uma visualizacao por artigo aberto vem de
 * `recordTalkXHelpView`.
 */
import { supabase } from '@/lib/supabaseHelpers';

export interface TalkXHelpTopTopic {
  article_id: string;
  views: number;
  unique_viewers: number;
}

export async function fetchTalkXTopTopics(days: number): Promise<TalkXHelpTopTopic[]> {
  // N-135 r2: chamar como metodo (supabase.rpc(...)) para preservar o `this`;
  // extrair para `const rpc = supabase.rpc` perde o receptor e quebra em producao.
  type TopTopicsRpc = (
    name: 'talkx_help_top_topics',
    args: { p_days: number },
  ) => Promise<{ data: TalkXHelpTopTopic[] | null; error: { message: string } | null }>;
  const { data, error } = await (supabase as unknown as { rpc: TopTopicsRpc }).rpc(
    'talkx_help_top_topics',
    { p_days: days },
  );
  if (error) throw new Error(error.message);
  return data ?? [];
}

/** Chave unica do ranking: a tela e o bloco de "mais vistos" leem o mesmo cache. */
export function talkXTopTopicsQueryKey(days: number) {
  return ['talkx-help-top-topics', days] as const;
}

/** Janela do ranking da Ajuda (etapa X191). */
export const TALKX_TOP_TOPICS_DAYS = 90;

/**
 * X191 - piso para a grade de tópicos virar ranking: com 30 leituras ou mais
 * nos 90 dias o título passa a "Tópicos mais buscados" e os tópicos se ordenam
 * por leitura; abaixo disso o título é "Tópicos" e a ordem do índice fica
 * intacta (não vale mostrar "ranking" de 3 leituras como se fosse preferência).
 */
export const TALKX_TOP_TOPICS_MIN_VIEWS = 30;

export interface RankedHelpTopics<T> {
  topics: T[];
  ranked: boolean;
  totalViews: number;
}

/**
 * Ordena os tópicos pelas leituras dos seus artigos. `knownArticleIds` descarta
 * `article_id` que não existe mais no índice -- artigo removido não pode
 * inflar a contagem nem segurar o piso de 30.
 */
export function rankHelpTopicsByViews<T extends { slug: string }>(
  topics: T[],
  hits: TalkXHelpTopTopic[],
  knownArticleIds: Set<string>,
): RankedHelpTopics<T> {
  const viewsBySlug = new Map<string, number>();
  for (const hit of hits) {
    if (!knownArticleIds.has(hit.article_id)) continue;
    const slug = hit.article_id.split('/')[0] ?? '';
    if (!slug) continue;
    viewsBySlug.set(slug, (viewsBySlug.get(slug) ?? 0) + hit.views);
  }

  const totalViews = [...viewsBySlug.values()].reduce((sum, views) => sum + views, 0);
  if (totalViews < TALKX_TOP_TOPICS_MIN_VIEWS) {
    return { topics, ranked: false, totalViews };
  }

  return {
    ranked: true,
    totalViews,
    topics: [...topics].sort(
      (left, right) => (viewsBySlug.get(right.slug) ?? 0) - (viewsBySlug.get(left.slug) ?? 0),
    ),
  };
}
