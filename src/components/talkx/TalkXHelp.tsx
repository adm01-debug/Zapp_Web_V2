/**
 * N-135 — Ajuda do Talk X: "tópicos mais vistos".
 *
 * Os mais vistos vêm da RPC `talkx_help_top_topics` (só `article_id` e contagens,
 * nunca o usuário). Cada artigo aberto grava uma linha em `talkx_help_views` por
 * `recordTalkXHelpView`.
 */
import { useQuery } from '@tanstack/react-query';

import { findHelpDoc, loadTalkXHelpDocs } from './help/talkxHelpIndex';
import { fetchTalkXTopTopics, talkXTopTopicsQueryKey, type TalkXHelpTopTopic } from './help/talkxTopTopics';
import { recordTalkXHelpView } from './help/recordTalkXHelpView';

export type { TalkXHelpTopTopic };

export interface TalkXHelpProps {
  days?: number;
  onOpenArticle?: (articleId: string) => void;
}

export function TalkXHelp({ days = 30, onOpenArticle }: TalkXHelpProps) {
  const top = useQuery({ queryKey: talkXTopTopicsQueryKey(days), queryFn: () => fetchTalkXTopTopics(days) });
  const docs = useQuery({ queryKey: ['talkx-help-docs'], queryFn: loadTalkXHelpDocs });

  const titleOf = (id: string) => (docs.data ? findHelpDoc(docs.data, id)?.title : undefined) ?? id;

  return (
    <section aria-label="Ajuda do Talk X" className="space-y-2">
      <h2 className="text-sm font-semibold text-foreground">Mais vistos</h2>
      {top.isLoading ? <p className="text-xs text-muted-foreground">Carregando…</p> : null}
      {top.isError ? <p role="alert" className="text-xs text-destructive">Não foi possível carregar os mais vistos.</p> : null}
      {top.data && top.data.length === 0 ? (
        <p className="text-xs text-muted-foreground">Ainda não há visualizações.</p>
      ) : null}
      {top.data && top.data.length > 0 ? (
        <ol className="space-y-2">
          {top.data.map((t) => (
            <li key={t.article_id} className="list-none">
              <button
                type="button"
                onClick={() => {
                  void recordTalkXHelpView(t.article_id);
                  onOpenArticle?.(t.article_id);
                }}
                className="flex w-full items-center gap-3 rounded-lg border border-border/60 bg-input/40 px-3 py-2.5 text-left transition-colors hover:border-border hover:bg-muted/40"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{titleOf(t.article_id)}</span>
                <span className="shrink-0 text-2xs text-muted-foreground">
                  {t.views} {t.views === 1 ? 'visualização' : 'visualizações'}
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

export default TalkXHelp;
